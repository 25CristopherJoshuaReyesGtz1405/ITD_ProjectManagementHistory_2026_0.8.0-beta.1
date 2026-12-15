import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { Response } from 'express';

import { TelemetriaHttpService } from './ModuloMonitoreo/TelemetriaHttpService.js';
import type { RequestConTrazabilidad } from './Middleware/CorrelationIdMiddleware.js';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);
  private readonly umbralLentoMs: number;

  constructor(private readonly telemetria: TelemetriaHttpService) {
    const envUmbral = Number(process.env.HTTP_SLOW_THRESHOLD_MS || 800);
    this.umbralLentoMs = Number.isFinite(envUmbral) && envUmbral > 50 ? envUmbral : 800;
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      throw exception;
    }

    const ctx = host.switchToHttp();
    const req = ctx.getRequest<RequestConTrazabilidad>();
    const res = ctx.getResponse<Response>();

    const correlationId =
      req.correlationId ||
      String(res.getHeader('X-Correlation-ID') || 'SIGAH-SIN-CID');
    const timestamp = new Date().toISOString();
    const rutaSegura = this.telemetria.normalizarRutaSinPii(req.originalUrl || req.url);

    const inicioNs: bigint | undefined = (req as any).__inicioHrNs;
    const duracionMs = inicioNs
      ? Number(process.hrtime.bigint() - inicioNs) / 1_000_000
      : 0;

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let payloadRespuesta: Record<string, any> = {
      statusCode,
      error: 'Internal Server Error',
      message:
        'Ocurrió un incidente interno al procesar la solicitud. Comparte el código de rastreo con Soporte Técnico.',
      codigo: 'ERROR_INTERNO_SERVIDOR',
    };
    let detalleLogInterno = 'Error no controlado';

    // 1. Excepciones HTTP conocidas de NestJS (conserva contratos de Fe Pública, FSM, RolesGuard, DTOs)
    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const bodyOriginal = exception.getResponse();

      if (typeof bodyOriginal === 'string') {
        payloadRespuesta = {
          statusCode,
          message: bodyOriginal,
        };
        detalleLogInterno = bodyOriginal;
      } else if (bodyOriginal && typeof bodyOriginal === 'object') {
        payloadRespuesta = {
          statusCode,
          ...(bodyOriginal as Record<string, any>),
        };
        detalleLogInterno = String(
          (bodyOriginal as any).message ||
            (bodyOriginal as any).mensaje ||
            exception.message,
        );
      }
    }
    // 2. Errores de PostgreSQL (TypeORM QueryFailedError) -> Mapeo seguro sin filtrar SQL ni nombres de tabla
    else if (exception instanceof QueryFailedError) {
      const driverErr = (exception as any).driverError || {};
      const pgCode = String(driverErr.code || '');
      detalleLogInterno = `PG_${pgCode || 'ERR'}: ${driverErr.message || exception.message}`;

      if (pgCode === '23505') {
        statusCode = HttpStatus.CONFLICT;
        payloadRespuesta = {
          statusCode,
          error: 'Conflict',
          codigo: 'REGISTRO_DUPLICADO',
          message: 'Ya existe un registro con ese identificador único en el sistema.',
        };
      } else if (pgCode === '23503') {
        statusCode = HttpStatus.BAD_REQUEST;
        payloadRespuesta = {
          statusCode,
          error: 'Bad Request',
          codigo: 'REFERENCIA_RELACIONAL_INVALIDA',
          message: 'La operación referencia un registro relacionado que no existe o fue dado de baja.',
        };
      } else if (pgCode === '22P02') {
        statusCode = HttpStatus.BAD_REQUEST;
        payloadRespuesta = {
          statusCode,
          error: 'Bad Request',
          codigo: 'FORMATO_IDENTIFICADOR_INVALIDO',
          message: 'Uno de los parámetros enviados no tiene un formato válido.',
        };
      } else {
        statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
        payloadRespuesta = {
          statusCode,
          error: 'Internal Server Error',
          codigo: 'ERROR_PERSISTENCIA_BD',
          message:
            'No fue posible completar la transacción en base de datos. Intenta nuevamente o reporta el código de rastreo.',
        };
      }
    }
    // 3. Cualquier otro Error JS inesperado
    else if (exception instanceof Error) {
      detalleLogInterno = `${exception.name}: ${exception.message}`;
    }

    // Registra el fallo en TelemetriaHttpService para diagnóstico en vivo del Administrador
    const evento = this.telemetria.registrarPeticion({
      correlationId,
      metodo: req.method,
      urlOriginal: req.originalUrl || req.url,
      statusCode,
      duracionMs,
      umbralLentoMs: this.umbralLentoMs,
      mensajeError: detalleLogInterno,
    });

    // Log estructurado JSON en servidor (stack trace solo en log interno para 5xx, jamás en respuesta HTTP)
    const registroLog = {
      evento: statusCode >= 500 ? 'EXCEPCION_CRITICA_5XX' : 'EXCEPCION_HTTP',
      correlationId,
      dominio: evento.dominio,
      metodo: req.method,
      ruta: rutaSegura,
      statusCode,
      duracionMs: evento.duracionMs,
      detalle: detalleLogInterno,
    };

    if (statusCode >= 500) {
      this.logger.error(
        JSON.stringify(registroLog),
        exception instanceof Error ? exception.stack : undefined,
      );
    } else if (statusCode === 403 || statusCode === 429) {
      this.logger.warn(JSON.stringify(registroLog));
    }

    res.setHeader('X-Correlation-ID', correlationId);
    res.status(statusCode).json({
      ...payloadRespuesta,
      correlationId,
      timestamp,
      path: rutaSegura,
    });
  }
}