import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Server } from 'socket.io';

import { validarOrigenCors } from '../NucleoActivo/Seguridad/CorsPolitica.js';
import {
  WsJwtGuard,
  type SocketAutenticado,
} from '../AutenticacionActiva/GuardisActivos/WsJwt.guard.js';
import { TicketSoporteEntity } from '../IdentidadActiva/Entities/TicketSoporteEntity.js';
import { UsuarioEntity } from '../IdentidadActiva/Entities/UsuarioEntity.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@WebSocketGateway({
  namespace: '/ws-soporte',
  cors: {
    origin: validarOrigenCors,
    credentials: true,
  },
})
export class SoporteGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(SoporteGateway.name);

  constructor(
    private readonly wsJwtGuard: WsJwtGuard,
    @InjectRepository(TicketSoporteEntity)
    private readonly ticketRepo: Repository<TicketSoporteEntity>,
  ) {}

  private esRolAdministrador(usuario: UsuarioEntity): boolean {
    const rol = String((usuario as any).rol?.nombre || '').toUpperCase();
    return rol.includes('ADMIN') || rol.includes('JEFATURA');
  }

  /**
   * Handshake Zero-Trust:
   * - Valida el JWT antes de permitir pertenencia a cualquier sala.
   * - Ignora cualquier `email` o `rol` inyectado por query string.
   */
  async handleConnection(client: SocketAutenticado): Promise<void> {
    try {
      const usuario = await this.wsJwtGuard.autenticarSocket(client);
      const emailSeguro = usuario.email.trim().toLowerCase();
      const esAdmin = this.esRolAdministrador(usuario);

      client.join(`usuario_${emailSeguro}`);

      if (esAdmin) {
        client.join('sala_administradores');
      }

      this.logger.log(
        `[WS_CONECTADO] ${client.id} | ${emailSeguro} | Rol verificado: ${(usuario as any).rol?.nombre || 'OPERADOR'}`,
      );
    } catch (err: any) {
      const motivo = err?.message || 'Autenticación WebSocket requerida.';
      client.emit('error_autenticacion', {
        codigo: 'WS_UNAUTHORIZED',
        mensaje: motivo,
      });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: SocketAutenticado): void {
    const email = client.data?.usuario?.email || 'No autenticado';
    this.logger.log(`[WS_DESCONECTADO] ${client.id} (${email})`);
  }

  /**
   * Suscripción a sala de ticket protegida contra IDOR:
   * Solo el operador creador (`usuarioReporta`) o ADMIN/JEFATURA pueden unirse.
   */
  @UseGuards(WsJwtGuard)
  @SubscribeMessage('unirse_sala_ticket')
  async handleJoinTicketRoom(
    @MessageBody() data: { idTicket?: string },
    @ConnectedSocket() client: SocketAutenticado,
  ) {
    const idTicket = String(data?.idTicket || '').trim();
    if (!UUID_REGEX.test(idTicket)) {
      return { status: 'invalid', mensaje: 'Identificador de ticket inválido.' };
    }

    const usuario = client.data?.usuario;
    if (!usuario) {
      return { status: 'unauthorized', mensaje: 'Sesión WebSocket no verificada.' };
    }

    const esAdmin = this.esRolAdministrador(usuario);

    if (!esAdmin) {
      const ticket = await this.ticketRepo.findOne({
        where: { idTicket },
        relations: { usuarioReporta: true },
      });

      if (!ticket) {
        return { status: 'not_found', mensaje: 'El ticket solicitado no existe.' };
      }

      if (ticket.usuarioReporta?.idUsuario !== usuario.idUsuario) {
        this.logger.warn(
          `[WS_ANTI_IDOR] Operador ${usuario.email} intentó unirse a sala del ticket ajeno ${idTicket}`,
        );
        return {
          status: 'forbidden',
          mensaje: 'No tienes permisos para suscribirte a este ticket.',
        };
      }
    }

    const room = `ticket_${idTicket}`;
    client.join(room);
    return { status: 'joined', room };
  }

  emitirNuevoMensaje(
    idTicket: string,
    mensajePayload: any,
    emailDestinatario?: string,
  ): void {
    if (!this.server) return;

    this.server.to(`ticket_${idTicket}`).emit('nuevo_mensaje_ticket', {
      idTicket,
      mensaje: mensajePayload,
    });

    if (emailDestinatario) {
      const emailNorm = emailDestinatario.trim().toLowerCase();
      this.server.to(`usuario_${emailNorm}`).emit('alerta_campana_soporte', {
        idTicket,
        titulo: 'Respuesta de Soporte Técnico',
        mensaje: `${mensajePayload.nombreAutor}: ${mensajePayload.texto}`,
        fecha: new Date(),
      });
    }

    this.server.to('sala_administradores').emit('actualizacion_bandeja_admin', {
      idTicket,
      mensaje: mensajePayload,
    });
  }

  emitirCambioEstadoTicket(ticketActualizado: any, emailOperador?: string): void {
    if (!this.server || !ticketActualizado?.idTicket) return;

    this.server
      .to(`ticket_${ticketActualizado.idTicket}`)
      .emit('estado_ticket_actualizado', ticketActualizado);

    this.server
      .to('sala_administradores')
      .emit('ticket_actualizado_admin', ticketActualizado);

    if (emailOperador) {
      const emailNorm = emailOperador.trim().toLowerCase();
      this.server
        .to(`usuario_${emailNorm}`)
        .emit('estado_ticket_actualizado', ticketActualizado);
    }
  }
}