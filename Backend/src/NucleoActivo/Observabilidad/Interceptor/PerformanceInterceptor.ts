import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { Response } from 'express';

import { TelemetriaHttpService } from '../ModuloMonitoreo/TelemetriaHttpService.js';
import type { RequestConTrazabilidad } from '../Middleware/CorrelationIdMiddleware.js';

@Injectable()
export class PerformanceInterceptor implements NestInterceptor {
  private readonly logger = new Logger(PerformanceInterceptor.name);
  private readonly umbralLentoMs: number;

  constructor(private readonly telemetria: TelemetriaHttpService) {
    const envUmbral = Number(process.env.HTTP_SLOW_THRESHOLD_MS || 800);
    this.umbralLentoMs = Number.isFinite(envUmbral) && envUmbral > 50 ? envUmbral : 800;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {

    if (context.getType() !== 'http') {
      return next.handle();
    }

    const inicioNs = process.hrtime.bigint();
    const httpCtx = context.switchToHttp();
    const req = httpCtx.getRequest<RequestConTrazabilidad>();
    const res = httpCtx.getResponse<Response>();

    const urlActual = (req.originalUrl || req.url || '').toLowerCase();
    if (
      urlActual.includes('/api/v3/health') ||
      urlActual.includes('/api/v3/admin/observabilidad')
    ) {
      return next.handle();
    }

    // Guarda el instante de inicio en `req` para que GlobalExceptionFilter mida también las fallidas
    (req as any).__inicioHrNs = inicioNs;

    return next.handle().pipe(
      tap(() => {
        const duracionMs = Number(process.hrtime.bigint() - inicioNs) / 1_000_000;
        const correlationId = req.correlationId || 'SIN-CID';

        const evento = this.telemetria.registrarPeticion({
          correlationId,
          metodo: req.method,
          urlOriginal: req.originalUrl || req.url,
          statusCode: res.statusCode || 200,
          duracionMs,
          umbralLentoMs: this.umbralLentoMs,
        });

        if (evento.esLenta) {
          this.logger.warn(
            JSON.stringify({
              evento: 'LATENCIA_ALTA_DETECTADA',
              correlationId,
              dominio: evento.dominio,
              metodo: evento.metodo,
              ruta: evento.rutaNormalizada,
              statusCode: evento.statusCode,
              duracionMs: evento.duracionMs,
              umbralMs: this.umbralLentoMs,
            }),
          );
        }
      }),
    );
  }
}