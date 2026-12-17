import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';

import { Public } from '../../AutenticacionActiva/DecoradoresActivos/PublicDecorador.js';
import { SaludInfraestructuraService } from './ModuloMonitoreo/SaludInfraestructuraService.js';

@ApiTags('Salud y Disponibilidad del Servicio')
@SkipThrottle()
@Controller('api/v3/health')
export class HealthController {
  constructor(private readonly saludService: SaludInfraestructuraService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Sonda oficial de disponibilidad (Docker HEALTHCHECK y monitor de red Angular)',
  })
  async verificarSalud(@Res() res: Response) {
    const resultado = await this.saludService.obtenerSaludPublica();
    const statusCode = resultado.saludable
      ? HttpStatus.OK
      : HttpStatus.SERVICE_UNAVAILABLE;

    return res.status(statusCode).json(resultado);
  }
}