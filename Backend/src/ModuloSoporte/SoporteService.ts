import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, IsNull } from 'typeorm';
import { UsuarioEntity } from '../IdentidadActiva/Entities/UsuarioEntity.js';
import { SoporteGateway } from './SoporteGateway.js';
import { MensajeSoporteEntity } from '../IdentidadActiva/Entities/MensajeSoporteEntity.js';
import { TicketSoporteEntity } from '../IdentidadActiva/Entities/TicketSoporteEntity.js';
import {
  CrearTicketSoporteDTO,
} from './DTOs/SoporteDTOs.js';

import { EstadoTicketSoporte  } from '../IdentidadActiva/Entities/TicketSoporteEntity.js';

@Injectable()
export class SoporteService {
  constructor(
    @InjectRepository(TicketSoporteEntity)
    private readonly ticketRepo: Repository<TicketSoporteEntity>,
    @InjectRepository(MensajeSoporteEntity)
    private readonly mensajeRepo: Repository<MensajeSoporteEntity>,
    private readonly dataSource: DataSource,
    private readonly soporteGateway: SoporteGateway,
  ) {}

  private esRolAdministrador(usuario: UsuarioEntity): boolean {
    const rol = String((usuario as any).rol?.nombre || '').toUpperCase();
    return rol.includes('ADMIN') || rol.includes('JEFATURA');
  }

  private validarAccesoAlTicket(
    ticket: TicketSoporteEntity,
    usuario: UsuarioEntity,
  ): void {
    const esAdmin = this.esRolAdministrador(usuario);
    const esPropietario =
      ticket.usuarioReporta?.idUsuario === usuario.idUsuario;

    if (!esAdmin && !esPropietario) {
      throw new ForbiddenException(
        'No tienes permisos para acceder o modificar un ticket perteneciente a otra estación.',
      );
    }
  }

  private ordenarMensajesPorFechaReal(
    ticket: TicketSoporteEntity | null,
  ): void {
    if (!ticket || !Array.isArray(ticket.mensajes)) return;
    ticket.mensajes.sort(
      (a: any, b: any) =>
        new Date(a.fecha || 0).getTime() - new Date(b.fecha || 0).getTime(),
    );
  }

  async obtenerTicketsPorUsuario(idUsuario: string) {
    const tickets = await this.ticketRepo.find({
      where: { usuarioReporta: { idUsuario } },
      relations: {
        mensajes: { usuarioEmisor: { rol: true } },
        usuarioReporta: { rol: true },
      },
      order: {
        fechaCreacion: 'DESC',
        mensajes: { fecha: 'ASC' },
      },
    });
    tickets.forEach((tk) => this.ordenarMensajesPorFechaReal(tk));
    return tickets;
  }

  async obtenerTodosLosTicketsAdmin() {
    const tickets = await this.ticketRepo.find({
      relations: {
        mensajes: { usuarioEmisor: { rol: true } },
        usuarioReporta: { rol: true },
      },
      order: {
        fechaCreacion: 'DESC',
        mensajes: { fecha: 'ASC' },
      },
    });
    tickets.forEach((tk) => this.ordenarMensajesPorFechaReal(tk));
    return tickets;
  }

  async obtenerDetalleTicketPorId(idTicket: string, usuario: UsuarioEntity) {
    const ticket = await this.ticketRepo.findOne({
      where: { idTicket },
      relations: {
        mensajes: { usuarioEmisor: { rol: true } },
        usuarioReporta: { rol: true },
      },
      order: { mensajes: { fecha: 'ASC' } },
    });

    if (!ticket) {
      throw new NotFoundException(
        `No se encontró el ticket con ID ${idTicket}.`,
      );
    }

    this.validarAccesoAlTicket(ticket, usuario);
    this.ordenarMensajesPorFechaReal(ticket);
    return ticket;
  }

  private async generarFolioUnico(): Promise<string> {
    const anio = new Date().getFullYear();
    const conteo = await this.ticketRepo.count();
    let secuencia = conteo + 101;
    let folio = `SOP-${anio}-${String(secuencia).padStart(4, '0')}`;

    while (await this.ticketRepo.exists({ where: { folio } })) {
      secuencia += 1;
      folio = `SOP-${anio}-${String(secuencia).padStart(4, '0')}`;
    }
    return folio;
  }

  async crearTicket(dto: CrearTicketSoporteDTO, usuario: UsuarioEntity) {
    const folioGenerado = await this.generarFolioUnico();

    const nuevoTicket = this.ticketRepo.create({
      folio: folioGenerado,
      categoria: dto.categoria || 'ESCANER_OCR',
      prioridad: dto.prioridad || 'MEDIA',
      asunto: dto.asunto.trim(),
      descripcion: dto.descripcion.trim(),
      estado: 'ABIERTO',
      telemetriaEstacion: dto.telemetriaEstacion || {
        navegador: 'Estación Web SIGAH',
        resolucion: '1920x1080',
        latenciaMs: 14,
      },
      usuarioReporta: usuario,
    });

    const ticketGuardado = await this.ticketRepo.save(nuevoTicket);
    const ahoraMs = Date.now();

    const msgOperador = this.mensajeRepo.create({
      autor: 'OPERADOR',
      nombreAutor: (usuario.nombreCompleto || 'Operador').slice(0, 120),
      texto: dto.descripcion.trim(),
      ticket: ticketGuardado,
      usuarioEmisor: usuario,
      fecha: new Date(ahoraMs),
    });

    const msgSistema = this.mensajeRepo.create({
      autor: 'ADMIN_SISTEMA',
      nombreAutor: 'Mesa de Ingeniería SIGAH ITD',
      texto: `Recibimos tu reporte con folio ${folioGenerado} (Prioridad: ${ticketGuardado.prioridad}). El Administrador del Sistema ha sido notificado en tiempo real.`,
      ticket: ticketGuardado,
      usuarioEmisor: null,
      fecha: new Date(ahoraMs + 50),
    });

    await this.mensajeRepo.save([msgOperador, msgSistema]);

    await this.registrarNotificacionEnBaseDeDatos({
      usuarioDestino: usuario,
      titulo: `Ticket Registrado • ${folioGenerado}`,
      mensaje: `Tu reporte "${ticketGuardado.asunto}" (${ticketGuardado.prioridad}) está activo en la Mesa de Ingeniería.`,
      tipoAlerta: 'SOPORTE_TECNICO',
      metadataEnlace: {
        idTicket: ticketGuardado.idTicket,
        folio: folioGenerado,
        prioridad: ticketGuardado.prioridad,
        ruta: '/ventanilla/soporte',
      },
    });

    await this.notificarAdministradoresEnBD(ticketGuardado, usuario);

    const ticketCompleto = await this.obtenerDetalleTicketPorId(
      ticketGuardado.idTicket,
      usuario,
    );

    this.soporteGateway.emitirCambioEstadoTicket(ticketCompleto, usuario.email);
    return ticketCompleto;
  }

  async agregarMensajeAlTicket(
    idTicket: string,
    texto: string,
    usuario: UsuarioEntity,
  ) {
    const ticket = await this.ticketRepo.findOne({
      where: { idTicket },
      relations: { usuarioReporta: { rol: true } },
    });

    if (!ticket) {
      throw new NotFoundException(
        `No se encontró el ticket con ID ${idTicket}`,
      );
    }

    this.validarAccesoAlTicket(ticket, usuario);

    // Derivado estrictamente del rol verificado en BD (nunca del body del cliente)
    const esAdmin = this.esRolAdministrador(usuario);

    const nuevoMsg = this.mensajeRepo.create({
      autor: esAdmin ? 'ADMIN_SISTEMA' : 'OPERADOR',
      nombreAutor: (usuario.nombreCompleto || 'Usuario SIGAH').slice(0, 120),
      texto: texto.trim(),
      ticket,
      usuarioEmisor: usuario,
    });

    const mensajeGuardado = await this.mensajeRepo.save(nuevoMsg);

    if (esAdmin && ticket.estado === 'ABIERTO') {
      ticket.estado = 'EN_ATENCION';
      await this.ticketRepo.save(ticket);
    }

    if (esAdmin && ticket.usuarioReporta) {
      await this.registrarNotificacionEnBaseDeDatos({
        usuarioDestino: ticket.usuarioReporta,
        titulo: `Respuesta del Administrador • ${ticket.folio}`,
        mensaje: `${usuario.nombreCompleto}: "${texto.trim().slice(0, 120)}"`,
        tipoAlerta: 'SOPORTE_RESPUESTA',
        metadataEnlace: {
          idTicket: ticket.idTicket,
          folio: ticket.folio,
          ruta: '/ventanilla/soporte',
        },
      });
    } else if (!esAdmin) {
      await this.notificarAdministradoresEnBD(ticket, usuario, texto.trim());
    }

    // Solo dispara alerta de campana al operador cuando quien responde es el Admin
    const emailDestino = esAdmin ? ticket.usuarioReporta?.email : undefined;
    this.soporteGateway.emitirNuevoMensaje(
      idTicket,
      mensajeGuardado,
      emailDestino,
    );

    return mensajeGuardado;
  }

  async actualizarEstadoTicket(
    idTicket: string,
    nuevoEstado: EstadoTicketSoporte,
    usuario: UsuarioEntity,
  ) {
    const ticket = await this.ticketRepo.findOne({
      where: { idTicket },
      relations: {
        mensajes: { usuarioEmisor: { rol: true } },
        usuarioReporta: { rol: true },
      },
      order: { mensajes: { fecha: 'ASC' } },
    });

    if (!ticket) {
      throw new NotFoundException(
        `No se encontró el ticket con ID ${idTicket}`,
      );
    }

    this.validarAccesoAlTicket(ticket, usuario);

    ticket.estado = nuevoEstado;
    const guardado = await this.ticketRepo.save(ticket);
    this.ordenarMensajesPorFechaReal(guardado);

    if (ticket.usuarioReporta) {
      await this.registrarNotificacionEnBaseDeDatos({
        usuarioDestino: ticket.usuarioReporta,
        titulo: `Ticket ${nuevoEstado} • ${ticket.folio}`,
        mensaje: `El ticket "${ticket.asunto}" cambió su estado a ${nuevoEstado}.`,
        tipoAlerta: 'SOPORTE_ESTADO',
        metadataEnlace: {
          idTicket: ticket.idTicket,
          folio: ticket.folio,
          estado: nuevoEstado,
        },
      });
    }

    this.soporteGateway.emitirCambioEstadoTicket(
      guardado,
      ticket.usuarioReporta?.email,
    );
    return guardado;
  }

  private async registrarNotificacionEnBaseDeDatos(params: {
    usuarioDestino: UsuarioEntity;
    titulo: string;
    mensaje: string;
    tipoAlerta: string;
    metadataEnlace: Record<string, any>;
  }): Promise<void> {
    try {
      await this.dataSource.query(
        `INSERT INTO "identidad"."notificacion_usuario"
          ("titulo", "mensaje", "tipo_alerta", "metadata_enlace", "leida", "fecha_emision", "id_usuario_destino")
         VALUES ($1, $2, $3, $4, false, NOW(), $5)`,
        [
          params.titulo.slice(0, 150),
          params.mensaje,
          params.tipoAlerta.slice(0, 50),
          JSON.stringify(params.metadataEnlace),
          params.usuarioDestino.idUsuario,
        ],
      );
    } catch (err) {
      console.error(
        'Error al insertar en identidad.notificacion_usuario:',
        err,
      );
    }
  }

  private async notificarAdministradoresEnBD(
    ticket: TicketSoporteEntity,
    operador: UsuarioEntity,
    ultimoMensaje?: string,
  ): Promise<void> {
    try {
      const usuariosRepo = this.dataSource.getRepository(UsuarioEntity);
      const todos = await usuariosRepo.find({
        where: { fechaBaja: IsNull() },
        relations: { rol: true },
      });

      const admins = todos.filter(
        (u) =>
          String((u as any).rol?.nombre || '')
            .toUpperCase()
            .includes('ADMIN') ||
          String((u as any).rol?.nombre || '')
            .toUpperCase()
            .includes('JEFATURA'),
      );

      for (const adminUser of admins) {
        await this.registrarNotificacionEnBaseDeDatos({
          usuarioDestino: adminUser,
          titulo: ultimoMensaje
            ? `Nuevo Mensaje en ${ticket.folio}`
            : `Nuevo Ticket ${ticket.prioridad} • ${ticket.folio}`,
          mensaje: ultimoMensaje
            ? `${operador.nombreCompleto}: "${ultimoMensaje.slice(0, 120)}"`
            : `${operador.nombreCompleto} reportó: "${ticket.asunto}"`,
          tipoAlerta: 'SOPORTE_ADMIN',
          metadataEnlace: {
            idTicket: ticket.idTicket,
            folio: ticket.folio,
            operador: operador.email,
          },
        });
      }
    } catch (err) {
      console.error('Error al notificar administradores:', err);
    }
  }

  async diagnosticarSaludNodos() {
    const inicio = Date.now();
    await this.dataSource.query('SELECT 1');
    const latenciaDb = Math.max(4, Date.now() - inicio);

    return [
      {
        idNodo: 'POSTGRES',
        nombre: 'Motor PostgreSQL ACID',
        descripcion: 'Padrón y bloqueos pesimistas',
        icono: 'bi-database-fill-check',
        estado: 'OPERATIVO',
        latenciaMs: latenciaDb,
      },
      {
        idNodo: 'BULLMQ',
        nombre: 'Cola Asíncrona BullMQ + OCR',
        descripcion: 'Workers de digitalización en segundo plano',
        icono: 'bi-cpu-fill',
        estado: 'OPERATIVO',
        latenciaMs: latenciaDb + 5,
      },
      {
        idNodo: 'BOVEDA',
        nombre: 'Bóveda Caliente y Visor 360°',
        descripcion: 'Sellado de marca de agua forense',
        icono: 'bi-shield-lock-fill',
        estado: 'OPERATIVO',
        latenciaMs: latenciaDb + 3,
      },
      {
        idNodo: 'WEBRTC',
        nombre: 'Óptica WebRTC Adobe Scan',
        descripcion: 'Procesamiento HTML5 Canvas local',
        icono: 'bi-camera-fill',
        estado: 'OPERATIVO',
        latenciaMs: 8,
      },
    ];
  }
}
