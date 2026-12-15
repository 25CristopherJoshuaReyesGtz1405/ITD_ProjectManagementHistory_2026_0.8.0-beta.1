import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Req,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';

import { SoporteService } from './SoporteService.js';
import { UsuarioEntity } from '../IdentidadActiva/Entities/UsuarioEntity.js';
import { Public } from '../AutenticacionActiva/DecoradoresActivos/PublicDecorador.js';
import {
  CrearTicketSoporteDTO,
  EnviarMensajeSoporteDTO,
  CambiarEstadoTicketSoporteDTO,
} from './DTOs/SoporteDTOs.js';

@ApiTags('Soporte Técnico y Telemetría en Tiempo Real')
@ApiBearerAuth()
@Controller('api/v3/soporte')
export class SoporteController {
  constructor(
    private readonly soporteService: SoporteService,
    @InjectRepository(UsuarioEntity)
    private readonly usuarioRepo: Repository<UsuarioEntity>,
  ) {}

  private async obtenerUsuarioAutenticado(req: any): Promise<UsuarioEntity> {
    const idUsuario = req.user?.idUsuario;
    const emailFirebase = req.user?.email;

    if (!idUsuario && !emailFirebase) {
      throw new UnauthorizedException('Firma criptográfica inválida.');
    }

    const usuario = await this.usuarioRepo.findOne({
      where: idUsuario ? { idUsuario } : { email: emailFirebase },
      relations: { rol: true },
    });

    if (!usuario) {
      throw new UnauthorizedException(
        'Usuario no registrado en el padrón de operadores.',
      );
    }
    return usuario;
  }

  private exigirRolAdmin(usuario: UsuarioEntity): void {
    const rol = String((usuario as any).rol?.nombre || '').toUpperCase();
    if (!rol.includes('ADMIN') && !rol.includes('JEFATURA')) {
      throw new ForbiddenException(
        `Acceso denegado: tu rol (${rol || 'SIN_ROL'}) no puede consultar la bandeja global de soporte.`,
      );
    }
  }

  @Get('mis-tickets')
  @ApiOperation({ summary: 'Operador: Obtener todos los tickets del usuario actual' })
  async listarMisTickets(@Req() req: any) {
    const usuario = await this.obtenerUsuarioAutenticado(req);
    const data = await this.soporteService.obtenerTicketsPorUsuario(usuario.idUsuario);
    return { status: 'success', mensaje: 'Tickets recuperados exitosamente.', data };
  }

  @Get('admin/tickets')
  @ApiOperation({ summary: 'Admin: Obtener todos los tickets de soporte de todas las estaciones' })
  async listarTodosAdmin(@Req() req: any) {
    const usuario = await this.obtenerUsuarioAutenticado(req);
    this.exigirRolAdmin(usuario);
    const data = await this.soporteService.obtenerTodosLosTicketsAdmin();
    return { status: 'success', mensaje: 'Bandeja global de soporte recuperada.', data };
  }

  @Get('tickets/:idTicket')
  @ApiOperation({ summary: 'Detalle de un ticket con su hilo ordenado cronológicamente' })
  async obtenerDetalleTicket(@Param('idTicket') idTicket: string, @Req() req: any) {
    const usuario = await this.obtenerUsuarioAutenticado(req);
    const data = await this.soporteService.obtenerDetalleTicketPorId(idTicket, usuario);
    return { status: 'success', data };
  }

  @Post('tickets')
  @ApiOperation({ summary: 'Operador: Crear un nuevo ticket de soporte' })
  async crearTicket(@Body() dto: CrearTicketSoporteDTO, @Req() req: any) {
    const usuario = await this.obtenerUsuarioAutenticado(req);
    const data = await this.soporteService.crearTicket(dto, usuario);
    return {
      status: 'success',
      mensaje: 'Ticket registrado y notificado al Administrador en tiempo real.',
      data,
    };
  }

  @Post('tickets/:idTicket/mensajes')
  @ApiOperation({ summary: 'Operador/Admin: Enviar un mensaje en tiempo real dentro de un ticket' })
  async enviarMensaje(
    @Param('idTicket') idTicket: string,
    @Body() dto: EnviarMensajeSoporteDTO,
    @Req() req: any,
  ) {
    const usuario = await this.obtenerUsuarioAutenticado(req);
    const data = await this.soporteService.agregarMensajeAlTicket(
      idTicket,
      dto.texto,
      usuario,
    );
    return { status: 'success', mensaje: 'Mensaje enviado por WebSocket.', data };
  }

  @Patch('tickets/:idTicket/estado')
  @ApiOperation({ summary: 'Operador/Admin: Cambiar el estado de un ticket (ABIERTO / EN_ATENCION / RESUELTO)' })
  async cambiarEstado(
    @Param('idTicket') idTicket: string,
    @Body() dto: CambiarEstadoTicketSoporteDTO,
    @Req() req: any,
  ) {
    const usuario = await this.obtenerUsuarioAutenticado(req);
    const data = await this.soporteService.actualizarEstadoTicket(
      idTicket,
      dto.estado,
      usuario,
    );
    return { status: 'success', mensaje: 'Estado del ticket actualizado.', data };
  }

  @Public()
  @Get('salud-nodos')
  @ApiOperation({ summary: 'Autodiagnóstico en tiempo real de PostgreSQL, BullMQ y Bóveda' })
  async verificarSalud() {
    const data = await this.soporteService.diagnosticarSaludNodos();
    return { status: 'success', mensaje: 'Diagnóstico completado.', data };
  }
}