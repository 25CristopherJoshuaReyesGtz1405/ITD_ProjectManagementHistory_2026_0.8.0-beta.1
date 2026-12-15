import {
  Injectable,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import * as otpGenerator from 'otp-generator';
import * as bcrypt from 'bcrypt';

import { ExpedienteEntity } from '../../Academico/Entities/ExpedienteEntity.js';
import { TramiteTitulacionEntity } from '../../Academico/Entities/TramiteTitulacionEntity.js';
import { ExpedienteAuditoriaEntity } from '../../Academico/Entities/ExpedienteAuditoriaEntity.js';
import { UsuarioEntity } from '../../IdentidadActiva/Entities/UsuarioEntity.js';
import { NotificacionService } from '../../IdentidadActiva/ModuloNotificacion/NotificacionService.js';
import { SolicitarPrestamoDTO } from '../DTOs/SolicitarPrestamoDTO.js';
import { PrestamoEntity } from '../Entities/PrestamoEntity.js';
import { EntregarExpedienteDTO } from '../DTOs/EntregarExpedienteDTO.js';
import { DevolverExpedienteDTO } from '../DTOs/DevolverExpedienteDTO.js';
import { CesionUrgenteTitulacionDTO } from '../DTOs/CesionUrgenteTitulacionDTO.js';

@Injectable()
export class PrestamoService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notificacionService: NotificacionService,
  ) {}

  private extraerFolioTitulacionDesdeObservaciones(obs?: string | null): string | null {
    const match = String(obs || '').match(/\[CESION_TITULACION:\s*([^\]]+)\]/i);
    return match ? match[1].trim() : null;
  }

  private formatearNombreAlumno(expediente?: ExpedienteEntity | null): string {
    const p = expediente?.persona;
    if (!p) return expediente?.numControl || 'Expediente Físico';
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map((v) => (v || '').trim())
        .filter((v) => v && v.toUpperCase() !== 'N/A')
        .join(' ') || expediente?.numControl || 'Expediente Físico'
    );
  }

  /**
   * Auto-limpieza ACID: si un expediente tiene un préstamo en estatus 1 (SOLICITADO)
   * cuyo OTP ya caducó, lo pasa a estatus 3 (VENCIDO) y cierra su alerta vieja.
   */
  private async expirarOtpsCaducadosDelExpediente(
    manager: EntityManager,
    idExpediente: string,
  ): Promise<void> {
    const pendientes = await manager
      .createQueryBuilder(PrestamoEntity, 'prestamo')
      .innerJoinAndSelect('prestamo.estatusPrestamo', 'estatus')
      .leftJoinAndSelect('prestamo.usuarioSolicitante', 'solicitante')
      .where('prestamo.expediente.idExpediente = :idExpediente', { idExpediente })
      .andWhere('estatus.idEstatusPrestamo = 1')
      .andWhere('prestamo.fechaBaja IS NULL')
      .getMany();

    const ahora = new Date();
    for (const p of pendientes) {
      if (p.otpExpiracion && ahora > new Date(p.otpExpiracion)) {
        p.estatusPrestamo = { idEstatusPrestamo: 3 } as any; // 3 = VENCIDO
        p.otpHashed = null;
        p.otpExpiracion = null;
        await manager.save(p);

        if (p.usuarioSolicitante?.idUsuario) {
          await this.notificacionService.cerrarAlertaPrestamoCompletado(
            p.folio,
            p.usuarioSolicitante.idUsuario,
            manager,
          );
        }
      }
    }
  }

  // ===========================================================================
  // 1. LISTAR OPERADORES ACTIVOS DE VENTANILLA (PARA CESIÓN URGENTE)
  // ===========================================================================
  async listarOperadoresVentanillaDestino(usuarioEmisor: UsuarioEntity) {
    const rolEmisor = String(usuarioEmisor?.rol?.nombre || '').trim().toUpperCase();
    const autorizado =
      rolEmisor.includes('TITULAC') ||
      rolEmisor.includes('ADMIN') ||
      rolEmisor.includes('JEFATURA');

    if (!autorizado) {
      throw new ForbiddenException(
        'Solo personal de Titulación o Administración puede consultar operadores para cesión temporal.',
      );
    }

    const operadores = await this.dataSource
      .getRepository(UsuarioEntity)
      .createQueryBuilder('u')
      .innerJoinAndSelect('u.rol', 'rol')
      .where('u.fechaBaja IS NULL')
      .andWhere('u.idUsuario <> :idEmisor', { idEmisor: usuarioEmisor.idUsuario })
      .andWhere(
        "(UPPER(rol.nombre) LIKE '%VENTANILLA%' OR UPPER(rol.nombre) LIKE '%SERVICIO_SOCIAL%')",
      )
      .orderBy('u.nombreCompleto', 'ASC')
      .getMany();

    return operadores.map((op) => ({
      idUsuario: op.idUsuario,
      nombreCompleto: op.nombreCompleto,
      email: op.email,
      departamento: op.departamento || 'Ventanilla ITD',
    }));
  }

  // ===========================================================================
  // 2. CESIÓN TEMPORAL POR URGENCIA (TITULACIÓN -> VENTANILLA CON NO REPUDIO)
  // ===========================================================================
  async cederExpedienteUrgenteAVentanilla(
    dto: CesionUrgenteTitulacionDTO,
    usuarioEmisor: UsuarioEntity,
    ipOrigen: string,
  ) {
    const rolEmisor = String(usuarioEmisor?.rol?.nombre || '').trim().toUpperCase();
    const autorizado =
      rolEmisor.includes('TITULAC') ||
      rolEmisor.includes('ADMIN') ||
      rolEmisor.includes('JEFATURA');

    if (!autorizado) {
      throw new ForbiddenException(
        'Acceso denegado: solo Titulación o Administración puede emitir cesiones urgentes.',
      );
    }

    if (dto.idUsuarioVentanillaDestino === usuarioEmisor.idUsuario) {
      throw new BadRequestException(
        'No puedes emitir una cesión temporal hacia tu propia cuenta. Selecciona un operador de Ventanilla.',
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const matriculaLimpia = dto.numControl.trim().toUpperCase();
      const folioTitLimpio = dto.folioTramiteTitulacion.trim();

      // 1. Fase de bloqueo pesimista sin LEFT JOIN
      const expedienteLock = await queryRunner.manager.findOne(ExpedienteEntity, {
        select: { idExpediente: true },
        where: { numControl: matriculaLimpia },
        lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });

      if (!expedienteLock) {
        throw new NotFoundException(`No existe el expediente con matrícula ${matriculaLimpia}.`);
      }

      // 2. Extracción completa con persona
      const expediente = await queryRunner.manager.findOne(ExpedienteEntity, {
        where: { idExpediente: expedienteLock.idExpediente },
        relations: { persona: true },
      });

      if (!expediente) {
        throw new NotFoundException(`No existe el expediente con matrícula ${matriculaLimpia}.`);
      }

      // 3. Verificar que el trámite de Titulación exista y esté activo
      const tramiteTitulacion = await queryRunner.manager.findOne(TramiteTitulacionEntity, {
        where: {
          folio: folioTitLimpio,
          expediente: { idExpediente: expediente.idExpediente },
        },
      });

      if (
        !tramiteTitulacion ||
        tramiteTitulacion.estatusActual === 'FINALIZADO_ENTREGADO' ||
        tramiteTitulacion.estatusActual === '9_TITULO_ENTREGADO'
      ) {
        throw new ConflictException(
          `El trámite de Titulación ${folioTitLimpio} no se encuentra activo para el expediente ${matriculaLimpia}.`,
        );
      }

      // 4. Validar operador destino activo y con rol Ventanilla / Servicio Social
      const operadorDestino = await queryRunner.manager.findOne(UsuarioEntity, {
        where: { idUsuario: dto.idUsuarioVentanillaDestino, fechaBaja: IsNull() },
        relations: { rol: true },
      });

      if (!operadorDestino) {
        throw new NotFoundException(
          'El operador de Ventanilla seleccionado está inactivo o no existe.',
        );
      }

      const rolDestino = String(operadorDestino.rol?.nombre || '').toUpperCase();
      if (!rolDestino.includes('VENTANILLA') && !rolDestino.includes('SERVICIO_SOCIAL')) {
        throw new BadRequestException(
          'El destinatario seleccionado no corresponde a un operador de Ventanilla.',
        );
      }

      // 5. Auto-expirar OTPs vencidos y verificar que no exista otro préstamo vigente
      await this.expirarOtpsCaducadosDelExpediente(queryRunner.manager, expediente.idExpediente);

      const prestamoActivo = await queryRunner.manager.findOne(PrestamoEntity, {
        where: [
          {
            expediente: { idExpediente: expediente.idExpediente },
            estatusPrestamo: { idEstatusPrestamo: 1 },
            fechaBaja: IsNull(),
          },
          {
            expediente: { idExpediente: expediente.idExpediente },
            estatusPrestamo: { idEstatusPrestamo: 4 },
            fechaBaja: IsNull(),
          },
        ],
        relations: { usuarioSolicitante: true },
      });

      if (prestamoActivo) {
        const custodio = prestamoActivo.usuarioSolicitante?.nombreCompleto || 'otro operador';
        throw new ConflictException(
          `La carpeta ${matriculaLimpia} ya cuenta con el préstamo temporal ${prestamoActivo.folio} asignado a ${custodio}.`,
        );
      }

      // 6. Generación Zero-Trust del OTP (6 dígitos + bcrypt) y Folio PR-YYYY-XXXX
      const otpPlano = otpGenerator.generate(6, {
        upperCaseAlphabets: false,
        specialChars: false,
        lowerCaseAlphabets: false,
      });
      const salt = await bcrypt.genSalt(10);
      const otpHashed = await bcrypt.hash(otpPlano, salt);

      const fechaExpiracionOtp = new Date();
      fechaExpiracionOtp.setHours(fechaExpiracionOtp.getHours() + 24);

      const folioPrestamoTemporal = `PR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const esEscaneo = dto.motivoUrgencia.toLowerCase().includes('escan') ||
        dto.motivoUrgencia.toLowerCase().includes('digitaliz');

      const trazaSalida =
        `[CESION_TITULACION: ${folioTitLimpio}] Motivo: ${dto.motivoUrgencia.trim()}` +
        (dto.observaciones?.trim() ? ` | Notas: ${dto.observaciones.trim()}` : '');

      const nuevoPrestamo = queryRunner.manager.create(PrestamoEntity, {
        folio: folioPrestamoTemporal,
        expediente: { idExpediente: expediente.idExpediente },
        usuarioSolicitante: { idUsuario: operadorDestino.idUsuario },
        usuarioAutoriza: { idUsuario: usuarioEmisor.idUsuario },
        motivo: { idMotivo: esEscaneo ? 4 : 1 },
        estatusPrestamo: { idEstatusPrestamo: 1 }, // 1 = SOLICITADO (No Repudio pendiente)
        observacionesSalida: trazaSalida,
        otpHashed,
        otpExpiracion: fechaExpiracionOtp,
      });

      await queryRunner.manager.save(nuevoPrestamo);

      // 7. Registro inmutable en Caja Negra Forense
      await queryRunner.manager.save(
        ExpedienteAuditoriaEntity,
        queryRunner.manager.create(ExpedienteAuditoriaEntity, {
          expediente: { idExpediente: expediente.idExpediente },
          usuarioAccion: { idUsuario: usuarioEmisor.idUsuario },
          tipoAccion: 'CESION_URGENTE_TITULACION_VENTANILLA',
          detallesCambio: {
            folioPrestamoTemporal,
            folioTramiteTitulacion: folioTitLimpio,
            operadorDestino: operadorDestino.email,
            motivoUrgencia: dto.motivoUrgencia,
            observaciones: dto.observaciones || null,
          },
          ipOrigen,
        }),
      );

      // 8. Notificación atómica a la campana de Ventanilla dentro de la misma transacción
      await this.notificacionService.emitirAlertaCesionUrgenteTitulacion(
        {
          idUsuarioVentanillaDestino: operadorDestino.idUsuario,
          nombreTitulacionEmisor: usuarioEmisor.nombreCompleto,
          folioTramiteTitulacion: folioTitLimpio,
          numControl: expediente.numControl,
          nombreAlumno: this.formatearNombreAlumno(expediente),
          folioPrestamo: folioPrestamoTemporal,
          codigoOtp: otpPlano,
          motivoUrgencia: dto.motivoUrgencia,
        },
        queryRunner.manager,
      );

      await queryRunner.commitTransaction();

      return {
        folioPrestamoTemporal,
        numControl: expediente.numControl,
        operadorDestino: operadorDestino.nombreCompleto,
        otpGenerado: otpPlano,
        expira: fechaExpiracionOtp,
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      if (
        err instanceof ConflictException ||
        err instanceof NotFoundException ||
        err instanceof ForbiddenException ||
        err instanceof BadRequestException
      ) {
        throw err;
      }
      console.error('🔥 ERROR EN CESIÓN URGENTE TITULACIÓN -> VENTANILLA:', err);
      throw new InternalServerErrorException(
        'Fallo crítico al emitir la cesión temporal con No Repudio OTP.',
      );
    } finally {
      await queryRunner.release();
    }
  }

  // ===========================================================================
  // 3. SOLICITAR AUTO-PRÉSTAMO (CON AUTO-EXPIRACIÓN Y ALERTA EN CAMPANA)
  // ===========================================================================
  async solicitarPrestamo(dto: SolicitarPrestamoDTO, idUsuarioSolicitante: string, rolUsuario?: string) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 1. Bloqueo pesimista seguro sin LEFT JOIN
      const expedienteLock = await queryRunner.manager.findOne(ExpedienteEntity, {
        select: { idExpediente: true },
        where: { idExpediente: dto.idExpediente },
        lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });

      if (!expedienteLock) {
        throw new NotFoundException('El expediente físico no existe en el acervo.');
      }

      const expediente = await queryRunner.manager.findOne(ExpedienteEntity, {
        where: { idExpediente: expedienteLock.idExpediente },
        relations: { persona: true },
      });

      // Candado inverso Zero-Trust: Ventanilla/Servicio Social no puede extraer expedientes en protocolo activo de Titulación
      const rolUpper = String(rolUsuario || '').toUpperCase();
      const esVentanilla = rolUpper.includes('VENTANILLA') || rolUpper.includes('SERVICIO_SOCIAL');
      if (esVentanilla) {
        const tramiteActivo = await queryRunner.manager
          .createQueryBuilder(TramiteTitulacionEntity, 'tramite')
          .where('tramite.expediente.idExpediente = :idExpediente', {
            idExpediente: expedienteLock.idExpediente,
          })
          .andWhere('tramite.estatusActual NOT IN (:...finalizados)', {
            finalizados: ['FINALIZADO_ENTREGADO', '9_TITULO_ENTREGADO'],
          })
          .getOne();

        if (tramiteActivo) {
          throw new ConflictException(
            `Operación denegada. El expediente cuenta con el trámite activo de Titulación ${tramiteActivo.folio}; solicita una cesión temporal al área de Titulación.`,
          );
        }
      }

      // 2. Auto-expirar solicitudes caducadas y verificar disponibilidad
      await this.expirarOtpsCaducadosDelExpediente(queryRunner.manager, expedienteLock.idExpediente);

      const prestamoActivo = await queryRunner.manager.findOne(PrestamoEntity, {
        where: [
          {
            expediente: { idExpediente: dto.idExpediente },
            estatusPrestamo: { idEstatusPrestamo: 1 },
            fechaBaja: IsNull(),
          },
          {
            expediente: { idExpediente: dto.idExpediente },
            estatusPrestamo: { idEstatusPrestamo: 4 },
            fechaBaja: IsNull(),
          },
        ],
      });

      if (prestamoActivo) {
        throw new ConflictException(
          'Operación denegada. El expediente ya se encuentra solicitado o en custodia física.',
        );
      }

      const otpPlano = otpGenerator.generate(6, {
        upperCaseAlphabets: false,
        specialChars: false,
        lowerCaseAlphabets: false,
      });
      const salt = await bcrypt.genSalt(10);
      const otpHashed = await bcrypt.hash(otpPlano, salt);

      const fechaExpiracionOtp = new Date();
      fechaExpiracionOtp.setHours(fechaExpiracionOtp.getHours() + 24);

      const folioPrestamo = `PR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const nuevoPrestamo = queryRunner.manager.create(PrestamoEntity, {
        folio: folioPrestamo,
        expediente: { idExpediente: dto.idExpediente },
        usuarioSolicitante: { idUsuario: idUsuarioSolicitante },
        motivo: { idMotivo: dto.idMotivo },
        estatusPrestamo: { idEstatusPrestamo: 1 },
        observacionesSalida: dto.observacionesSalida,
        otpHashed,
        otpExpiracion: fechaExpiracionOtp,
      });

      await queryRunner.manager.save(nuevoPrestamo);

      // Respaldo de alerta incompleta en PostgreSQL dentro de la misma transacción
      await this.notificacionService.emitirAlertaSolicitudPrestamoIncompleta(
        {
          idUsuarioSolicita: idUsuarioSolicitante,
          numControl: expediente?.numControl || 'S/N',
          nombreAlumno: this.formatearNombreAlumno(expediente),
          folioPrestamo,
          codigoOtp: otpPlano,
        },
        queryRunner.manager,
      );

      await queryRunner.commitTransaction();

      return {
        folio: folioPrestamo,
        mensaje: 'Solicitud aprobada preliminarmente.',
        otp: otpPlano,
        expira: fechaExpiracionOtp,
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      if (err instanceof ConflictException || err instanceof NotFoundException) throw err;
      console.error('🔥 ERROR AL PROCESAR SOLICITUD DE PRÉSTAMO:', err);
      throw new InternalServerErrorException('Fallo catastrófico al procesar el préstamo físico.');
    } finally {
      await queryRunner.release();
    }
  }

  // ===========================================================================
  // 4. VALIDAR OTP Y ACTIVAR CUSTODIA (NO REPUDIO + CIERRE DE ALERTA)
  // ===========================================================================
  async entregarExpedienteFisico(
    dto: EntregarExpedienteDTO,
    usuarioEjecutor: UsuarioEntity,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const prestamoLock = await queryRunner.manager
        .createQueryBuilder(PrestamoEntity, 'prestamo')
        .select('prestamo.idPrestamo')
        .where('prestamo.folio = :folio', { folio: dto.folio.trim() })
        .setLock('pessimistic_write')
        .getOne();

      if (!prestamoLock) {
        throw new NotFoundException(`El folio ${dto.folio} no existe en el registro histórico.`);
      }

      const prestamo = await queryRunner.manager.findOne(PrestamoEntity, {
        where: { idPrestamo: prestamoLock.idPrestamo },
        relations: {
          estatusPrestamo: true,
          usuarioSolicitante: true,
          usuarioAutoriza: true,
        },
      });
      if (!prestamo) {
        throw new NotFoundException(`El folio ${dto.folio} no existe en el registro histórico.`);
      }

      if (!prestamo) {
        throw new NotFoundException(`El folio ${dto.folio} no existe en el registro histórico.`);
      }

      if (prestamo.estatusPrestamo.idEstatusPrestamo !== 1) {
        throw new ConflictException(
          'Operación denegada. El expediente no se encuentra en estado SOLICITADO.',
        );
      }

      // Candado No Repudio: si es cesión de Titulación, solo el destinatario asignado (o Admin) puede canjear el OTP
      const esCesionTitulacion = Boolean(
        this.extraerFolioTitulacionDesdeObservaciones(prestamo.observacionesSalida),
      );
      const rolEjecutor = String(usuarioEjecutor.rol?.nombre || '').toUpperCase();
      const esAdmin = rolEjecutor.includes('ADMIN') || rolEjecutor.includes('JEFATURA');

      if (
        esCesionTitulacion &&
        prestamo.usuarioSolicitante.idUsuario !== usuarioEjecutor.idUsuario &&
        !esAdmin
      ) {
        throw new ForbiddenException(
          'Firma de No Repudio bloqueada: únicamente el operador de Ventanilla designado puede aceptar esta cesión.',
        );
      }

      if (prestamo.otpExpiracion && new Date() > new Date(prestamo.otpExpiracion)) {
        throw new UnauthorizedException(
          'El código OTP ha expirado. Regenera el código o emite una nueva solicitud.',
        );
      }

      const otpValido = await bcrypt.compare(dto.otp, prestamo.otpHashed as string);
      if (!otpValido) {
        throw new UnauthorizedException(
          'Firma criptográfica inválida. El código OTP dictado es incorrecto.',
        );
      }

      prestamo.estatusPrestamo = { idEstatusPrestamo: 4 } as any;
      // En cesión preservamos usuarioAutoriza (quien cedió en Titulación); en auto-préstamo firmamos con quien entrega
      if (!esCesionTitulacion) {
        prestamo.usuarioAutoriza = { idUsuario: usuarioEjecutor.idUsuario } as any;
      }
      prestamo.fechaSalida = new Date();
      prestamo.otpHashed = null;
      prestamo.otpExpiracion = null;

      await queryRunner.manager.save(prestamo);

      // Cerrar y sanitizar la alerta en campana del destinatario (purga OTP del JSONB)
      await this.notificacionService.cerrarAlertaPrestamoCompletado(
        prestamo.folio,
        prestamo.usuarioSolicitante.idUsuario,
        queryRunner.manager,
      );

      await queryRunner.commitTransaction();

      return {
        mensaje: 'Validación exitosa. El expediente ha sido liberado físicamente.',
        folio: prestamo.folio,
        fechaSalida: prestamo.fechaSalida,
        estadoActual: 'EN CUSTODIA',
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      console.error('🔥 ERROR REAL EN BASE DE DATOS (ENTREGA):', err);
      if (
        err instanceof ConflictException ||
        err instanceof NotFoundException ||
        err instanceof UnauthorizedException ||
        err instanceof ForbiddenException
      ) {
        throw err;
      }
      throw new InternalServerErrorException(
        'Fallo crítico al validar la entrega del expediente físico.',
      );
    } finally {
      await queryRunner.release();
    }
  }

  // ===========================================================================
  // 5. REGENERAR OTP (PERMITIDO AL DESTINATARIO O AL EMISOR DE CESIÓN)
  // ===========================================================================
  async regenerarOtp(folio: string, idUsuarioPeticion: string) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 2) En regenerarOtp():
      const prestamoLock = await queryRunner.manager
        .createQueryBuilder(PrestamoEntity, 'prestamo')
        .select('prestamo.idPrestamo')
        .where('prestamo.folio = :folio', { folio: folio.trim() })
        .setLock('pessimistic_write')
        .getOne();

      if (!prestamoLock) {
        throw new NotFoundException(
          `No se encontró un préstamo activo con el folio ${folio} asociado a tu cuenta.`,
        );
      }

      const prestamo = await queryRunner.manager.findOne(PrestamoEntity, {
        where: { idPrestamo: prestamoLock.idPrestamo },
        relations: {
          estatusPrestamo: true,
          usuarioSolicitante: true,
          usuarioAutoriza: true,
          expediente: { persona: true },
        },
      });

      const esPropietarioOEmisor =
        prestamo &&
        (prestamo.usuarioSolicitante?.idUsuario === idUsuarioPeticion ||
          prestamo.usuarioAutoriza?.idUsuario === idUsuarioPeticion);

      if (!prestamo || !esPropietarioOEmisor) {
        throw new NotFoundException(
          `No se encontró un préstamo activo con el folio ${folio} asociado a tu cuenta.`,
        );
      }

      if (prestamo.estatusPrestamo.idEstatusPrestamo !== 1) {
        throw new ConflictException(
          'Operación denegada. Solo se puede regenerar el OTP de expedientes pendientes de entrega.',
        );
      }

      const nuevoOtpPlano = otpGenerator.generate(6, {
        upperCaseAlphabets: false,
        specialChars: false,
        lowerCaseAlphabets: false,
      });
      const salt = await bcrypt.genSalt(10);
      const nuevoOtpHashed = await bcrypt.hash(nuevoOtpPlano, salt);

      const nuevaExpiracion = new Date();
      nuevaExpiracion.setHours(nuevaExpiracion.getHours() + 24);

      prestamo.otpHashed = nuevoOtpHashed;
      prestamo.otpExpiracion = nuevaExpiracion;

      await queryRunner.manager.save(prestamo);

      // Cerrar alerta vieja (código expirado/anterior) y emitir nueva con el OTP vigente
      await this.notificacionService.cerrarAlertaPrestamoCompletado(
        prestamo.folio,
        prestamo.usuarioSolicitante.idUsuario,
        queryRunner.manager,
      );

      const folioTit = this.extraerFolioTitulacionDesdeObservaciones(prestamo.observacionesSalida);
      if (folioTit) {
        await this.notificacionService.emitirAlertaCesionUrgenteTitulacion(
          {
            idUsuarioVentanillaDestino: prestamo.usuarioSolicitante.idUsuario,
            nombreTitulacionEmisor: prestamo.usuarioAutoriza?.nombreCompleto || 'Titulación ITD',
            folioTramiteTitulacion: folioTit,
            numControl: prestamo.expediente?.numControl || 'S/N',
            nombreAlumno: this.formatearNombreAlumno(prestamo.expediente),
            folioPrestamo: prestamo.folio,
            codigoOtp: nuevoOtpPlano,
            motivoUrgencia: 'OTP Regenerado',
          },
          queryRunner.manager,
        );
      } else {
        await this.notificacionService.emitirAlertaSolicitudPrestamoIncompleta(
          {
            idUsuarioSolicita: prestamo.usuarioSolicitante.idUsuario,
            numControl: prestamo.expediente?.numControl || 'S/N',
            nombreAlumno: prestamo.expediente?.numControl || 'Expediente Físico',
            folioPrestamo: prestamo.folio,
            codigoOtp: nuevoOtpPlano,
          },
          queryRunner.manager,
        );
      }

      await queryRunner.commitTransaction();

      return {
        mensaje: 'Clave OTP regenerada exitosamente.',
        folio: prestamo.folio,
        nuevoOtp: nuevoOtpPlano,
        expira: nuevaExpiracion,
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      console.error('🔥 ERROR REAL EN BASE DE DATOS (REGENERAR OTP):', err);
      if (err instanceof ConflictException || err instanceof NotFoundException) throw err;
      throw new InternalServerErrorException(
        'Fallo catastrófico al regenerar la firma criptográfica.',
      );
    } finally {
      await queryRunner.release();
    }
  }

  // ===========================================================================
  // 6. CHECK-IN FORENSE DE DEVOLUCIÓN (BLINDAJE TI_ + AVISO A TITULACIÓN)
  // ===========================================================================
  async devolverExpedienteFisico(
    dto: DevolverExpedienteDTO,
    usuarioRecibe: UsuarioEntity,
    ipOrigen: string,
  ) {
    const folioLimpio = dto.folio.trim();

    // Candado Poka-Yoke: jamás permitir devolución directa sobre folios de Titulación TI_ / TIT_
    if (/^TI(T)?_/i.test(folioLimpio)) {
      throw new ConflictException(
        `Operación bloqueada: el folio ${folioLimpio} corresponde a una custodia obligatoria de Titulación y solo se libera al concluir el trámite.`,
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 3) En devolverExpedienteFisico():
      const prestamoLock = await queryRunner.manager
        .createQueryBuilder(PrestamoEntity, 'prestamo')
        .select('prestamo.idPrestamo')
        .where('prestamo.folio = :folio', { folio: folioLimpio })
        .setLock('pessimistic_write')
        .getOne();

      if (!prestamoLock) {
        throw new NotFoundException(`El folio ${folioLimpio} no existe en el sistema.`);
      }

      const prestamo = await queryRunner.manager.findOne(PrestamoEntity, {
        where: { idPrestamo: prestamoLock.idPrestamo },
        relations: {
          estatusPrestamo: true,
          expediente: { persona: true },
          usuarioAutoriza: true,
        },
      });
      if (!prestamo) {
        throw new NotFoundException(`El folio ${folioLimpio} no existe en el sistema.`);
      }

      if (prestamo.estatusPrestamo.idEstatusPrestamo !== 4) {
        throw new ConflictException(
          'Operación inconsistente. El expediente no se encuentra actualmente EN CUSTODIA.',
        );
      }

      prestamo.estatusPrestamo = { idEstatusPrestamo: 5 } as any;
      prestamo.estadoConservacionRetorno = { idEstado: dto.idEstadoConservacionRetorno } as any;

      if (dto.observacionesRetorno) {
        prestamo.observacionesRetorno = dto.observacionesRetorno;
      }

      prestamo.fechaRetorno = new Date();
      await queryRunner.manager.save(prestamo);

      const folioTitulacion = this.extraerFolioTitulacionDesdeObservaciones(
        prestamo.observacionesSalida,
      );

      // Si era una cesión urgente desde Titulación, notificamos el retorno (y escalamos si hay deterioro)
      if (folioTitulacion && prestamo.usuarioAutoriza?.idUsuario) {
        await this.notificacionService.emitirAlertaRetornoCesionTitulacion(
          {
            idUsuarioTitulacionDestino: prestamo.usuarioAutoriza.idUsuario,
            folioTramiteTitulacion: folioTitulacion,
            folioPrestamo: prestamo.folio,
            numControl: prestamo.expediente?.numControl || 'S/N',
            nombreAlumno: this.formatearNombreAlumno(prestamo.expediente),
            nombreOperadorDevuelve: usuarioRecibe.nombreCompleto,
            idEstadoConservacionRetorno: dto.idEstadoConservacionRetorno,
            observacionesRetorno: dto.observacionesRetorno,
          },
          queryRunner.manager,
        );
      }

      await queryRunner.manager.save(
        ExpedienteAuditoriaEntity,
        queryRunner.manager.create(ExpedienteAuditoriaEntity, {
          expediente: { idExpediente: prestamo.expediente.idExpediente },
          usuarioAccion: { idUsuario: usuarioRecibe.idUsuario },
          tipoAccion: folioTitulacion
            ? 'RETORNO_CESION_TITULACION'
            : 'DEVOLUCION_EXPEDIENTE_FISICO',
          detallesCambio: {
            folioPrestamo: prestamo.folio,
            folioTramiteTitulacion: folioTitulacion || null,
            idEstadoConservacionRetorno: dto.idEstadoConservacionRetorno,
            observacionesRetorno: dto.observacionesRetorno || null,
          },
          ipOrigen,
        }),
      );

      await queryRunner.commitTransaction();

      return {
        mensaje: folioTitulacion
          ? `Check-in exitoso. El expediente regresó a la custodia de Titulación (${folioTitulacion}).`
          : 'Check-in exitoso. El expediente ha regresado a la bóveda del Archivo Histórico.',
        folio: prestamo.folio,
        fechaRetorno: prestamo.fechaRetorno,
        estadoActual: 'DEVUELTO',
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      console.error('🔥 ERROR REAL EN BASE DE DATOS (DEVOLUCIÓN):', err);
      if (err instanceof ConflictException || err instanceof NotFoundException) throw err;
      throw new InternalServerErrorException(
        'Fallo crítico al procesar el reingreso del expediente físico.',
      );
    } finally {
      await queryRunner.release();
    }
  }

  // ===========================================================================
  // 7. CONSULTAR MIS PRÉSTAMOS ACTIVOS Y DOCUMENTOS
  // ===========================================================================
  async obtenerMisPrestamosActivos(idUsuarioSolicitante: string) {
    return await this.dataSource
      .getRepository(PrestamoEntity)
      .createQueryBuilder('prestamo')
      .innerJoinAndSelect('prestamo.expediente', 'expediente')
      .leftJoinAndSelect('expediente.persona', 'persona')
      .leftJoinAndSelect('expediente.carrera', 'carrera')
      .innerJoinAndSelect('prestamo.estatusPrestamo', 'estatus')
      .leftJoinAndSelect('prestamo.motivo', 'motivo')
      .where('prestamo.usuarioSolicitante.idUsuario = :idUsuario', {
        idUsuario: idUsuarioSolicitante,
      })
      .andWhere('estatus.idEstatusPrestamo IN (:...estados)', { estados: [1, 4] })
      .andWhere('prestamo.fechaBaja IS NULL')
      .orderBy('prestamo.fechaCreacion', 'DESC')
      .getMany();
  }

  async obtenerDocumentosPorControl_Op(numeroControl: string) {
    const expedienteRaiz = await this.dataSource.getRepository(ExpedienteEntity).findOne({
      where: { numControl: numeroControl },
      select: { idExpediente: true, numControl: true },
    });

    if (!expedienteRaiz) return null;

    const expedienteConDocumentos = await this.dataSource
      .getRepository(ExpedienteEntity)
      .createQueryBuilder('exp')
      .leftJoinAndSelect('exp.archivosDigitales', 'archivos')
      .leftJoinAndSelect('archivos.tipoArchivo', 'tipoArchivo')
      .leftJoinAndSelect('archivos.usuarioSubio', 'admin')
      .where('exp.idExpediente = :idExpediente', { idExpediente: expedienteRaiz.idExpediente })
      .select([
        'exp.idExpediente',
        'exp.numControl',
        'archivos.idArchivo',
        'archivos.nombreOriginal',
        'archivos.rutaLocal',
        'archivos.pesoBytes',
        'archivos.fechaCreacion',
        'tipoArchivo.nombre',
        'admin.email',
      ])
      .getOne();

    const archivosCrudos = expedienteConDocumentos?.archivosDigitales || [];
    const listaDocumentos = archivosCrudos.map((archivo) => ({
      ...archivo,
      urlVisor: `/api/v3/archivo-fisico/visor/${expedienteRaiz.idExpediente}/${archivo.nombreOriginal}`,
    }));

    return {
      expediente: {
        idInterno: expedienteRaiz.idExpediente,
        numeroControl: expedienteRaiz.numControl,
      },
      totalDocumentos: listaDocumentos.length,
      documentos: listaDocumentos,
    };
  }
}