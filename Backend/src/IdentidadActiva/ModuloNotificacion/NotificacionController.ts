import { Controller, Get, Patch, Param, Req, UseGuards, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../AutenticacionActiva/GuardisActivos/JwtAuth.guard.js';
import { NotificacionService } from './NotificacionService.js';
import {
  ConsultarNotificacionesQueryDTO,
  ParamNotificacionIdDTO,
} from './DTOs/NotificacionDTOs.js';

@ApiTags('Notificaciones y Campana Zero-Trust')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v3/identidad/notificaciones')
export class NotificacionController {
  constructor(private readonly notificacionService: NotificacionService) {}

  @Get('mis-alertas')
  @ApiOperation({ summary: 'Obtener bandeja de alertas activas de la campana' })
  async obtenerMisAlertas(
    @Req() req: Request & { user?: any },
    @Query() query: ConsultarNotificacionesQueryDTO,
  ) {
    const uidAutorizadorFirebase = req.user.uid;
    return await this.notificacionService.obtenerAlertasNoLeidas(
      uidAutorizadorFirebase,
      query,
    );
  }

  @Patch(':idNotificacion/marcar-leida')
  @ApiOperation({ summary: 'Marcar una alerta específica como leída' })
  async marcarComoLeida(
    @Param() params: ParamNotificacionIdDTO,
    @Req() req: any,
  ) {
    const identificadorUsuario =
      req.user?.uid || req.user?.uidFirebase || req.user?.idUsuario;

    const data = await this.notificacionService.marcarComoLeida(
      params.idNotificacion,
      identificadorUsuario,
    );
    return { status: 'success', data };
  }
}