import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { TelemetriaHttpService } from '../ModuloMonitoreo/TelemetriaHttpService.js';
import { SaludInfraestructuraService } from './../ModuloMonitoreo/SaludInfraestructuraService.js';
import { JwtAuthGuard } from '../../../AutenticacionActiva/GuardisActivos/JwtAuth.guard.js';
import { RolesGuard } from '../../../AutenticacionActiva/GuardisActivos/Roles.guard.js';
import {
  Roles,
} from '../../../AutenticacionActiva/DecoradoresActivos/RolesDecorador.js';
import { CircuitBreakerService } from '../../Resiliencia/CircuitBreakerService.js';
import { InteligenciaDmaicService } from '../ModuloMonitoreo/InteligenciaDmaicService.js';

@ApiTags('Observabilidad y Diagnóstico Operativo (Admin)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v3/admin/observabilidad')
export class ObservabilidadController {
  constructor(
    private readonly telemetria: TelemetriaHttpService,
    private readonly saludInfra: SaludInfraestructuraService,
    private readonly dmaicService: InteligenciaDmaicService,
    private readonly circuitBreaker: CircuitBreakerService
  ) {}

  @Get('diagnostico-http')
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary:
      'Diagnóstico en vivo de latencias (promedio/p95), tasa de éxito y errores por módulo funcional',
  })
  obtenerDiagnosticoHttp() {
    const umbralMs = Number(process.env.HTTP_SLOW_THRESHOLD_MS || 800);
    const data = this.telemetria.obtenerDiagnosticoGlobal(umbralMs);
    return { status: 'success', data };
  }

  @Get('salud-completa')
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary:
      'Panel integral de infraestructura: Node/V8, Event Loop, Pool PostgreSQL, Bloqueos, Disco, Redis/BullMQ y Alertas Preventivas',
  })
  async obtenerSaludCompleta(@Query('refrescar') refrescar?: string) {
    const forzar = String(refrescar || '').toLowerCase() === 'true';
    const data = await this.saludInfra.obtenerSaludCompletaAdmin(forzar);
    return { status: 'success', data };
  }

  @Get('colas/:nombreCola/fallidos')
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary: 'Lista los trabajos en Dead-Letter Queue (DLQ) de una cola BullMQ',
  })
  async listarFallidosDlq(
    @Param('nombreCola') nombreCola: string,
    @Query('limite') limite?: string,
  ) {
    try {
      const tope = limite ? Number(limite) : 25;
      const data = await this.saludInfra.listarJobsFallidosDlq(nombreCola, tope);
      return { status: 'success', total: data.length, data };
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Cola no válida.');
    }
  }

  @Post('colas/:nombreCola/reencolar-fallidos')
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary: 'Reencola trabajos fallidos (DLQ) de correos u OCR en un clic',
  })
  async reencolarFallidosDlq(
    @Param('nombreCola') nombreCola: string,
    @Body() body?: { idJob?: string },
  ) {
    try {
      const data = await this.saludInfra.reencolarJobsFallidosDlq(
        nombreCola,
        body?.idJob,
      );
      return {
        status: 'success',
        mensaje: `Se reencolaron ${data.reencolados} trabajo(s) en la cola "${data.cola}".`,
        data,
      };
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'No se pudieron reencolar los trabajos.');
    }
  }
  @Get('dmaic')
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary: 'Tablero Lean Six Sigma (DMAIC), Data Quality Score, Reconciliación Bóveda y Circuit Breakers',
  })
  async obtenerTableroDmaic(@Query('dias') dias?: string) {
    const ventana = dias ? Number(dias) : 30;
    const data = await this.dmaicService.obtenerTableroDmaic(ventana);
    return { status: 'success', data };
  }

  @Post('reconciliacion-boveda')
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary: 'Ejecuta verificación forense física SHA-256 entre Bóveda Local y PostgreSQL',
  })
  async ejecutarReconciliacionBoveda(@Body() body?: { limiteMuestra?: number }) {
    const data = await this.dmaicService.ejecutarReconciliacionBoveda(
      body?.limiteMuestra ?? 150,
    );
    return { status: 'success', data };
  }

  @Post('circuit-breakers/:canal/reset')
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary: 'Restablece manualmente a estado CLOSED un Circuit Breaker externo',
  })
  reiniciarCircuitBreaker(@Param('canal') canal: string) {
    const normalizado = String(canal || '').trim().toUpperCase();
    if (normalizado !== 'VERIFICAMEX_RENAPO' && normalizado !== 'SMTP_CORREO') {
      throw new BadRequestException('Canal externo no reconocido.');
    }
    const data = this.circuitBreaker.reiniciarCircuito(normalizado);
    return {
      status: 'success',
      mensaje: `Circuit Breaker ${normalizado} restablecido a CLOSED.`,
      data,
    };
  }
}