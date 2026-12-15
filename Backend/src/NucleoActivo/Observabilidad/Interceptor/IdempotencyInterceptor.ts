import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Observable, of, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import type { Request, Response } from 'express';

interface RegistroIdempotencia {
  estado: 'EN_PROGRESO' | 'COMPLETADO';
  statusCode?: number;
  body?: any;
  expiraEn: number;
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly TTL_MS = 5 * 60 * 1000; // 5 minutos
  private readonly MAX_ENTRADAS = 1000;
  private readonly registros = new Map<string, RegistroIdempotencia>();

  private purgarExpirados(): void {
    const ahora = Date.now();
    for (const [k, v] of this.registros.entries()) {
      if (v.expiraEn <= ahora) {
        this.registros.delete(k);
      }
    }
    // Control estricto de memoria si excede el tope
    while (this.registros.size > this.MAX_ENTRADAS) {
      const primeraLlave = this.registros.keys().next().value;
      if (!primeraLlave) break;
      this.registros.delete(primeraLlave);
    }
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const httpCtx = context.switchToHttp();
    const req = httpCtx.getRequest<Request & { user?: any }>();
    const res = httpCtx.getResponse<Response>();

    // Solo aplica a operaciones de escritura que envíen X-Idempotency-Key
    const metodo = (req.method || '').toUpperCase();
    if (!['POST', 'PATCH', 'PUT'].includes(metodo)) {
      return next.handle();
    }

    const rawKey = req.headers['x-idempotency-key'];
    const llaveCliente = (Array.isArray(rawKey) ? rawKey[0] : rawKey || '').trim();
    if (!llaveCliente) {
      return next.handle();
    }

    if (!/^[A-Za-z0-9_-]{8,128}$/.test(llaveCliente)) {
      throw new BadRequestException(
        'La cabecera X-Idempotency-Key debe tener entre 8 y 128 caracteres alfanuméricos, guiones o guion bajo.',
      );
    }

    this.purgarExpirados();

    const actor =
      req.user?.idUsuario || req.user?.uid || req.user?.email || req.ip || 'anon';
    const ruta = (req.originalUrl || req.url || '').split('?')[0];
    const llaveCompuesta = `${actor}::${metodo}::${ruta}::${llaveCliente}`;

    const existente = this.registros.get(llaveCompuesta);
    if (existente && existente.expiraEn > Date.now()) {
      if (existente.estado === 'EN_PROGRESO') {
        throw new ConflictException({
          codigo: 'OPERACION_EN_PROGRESO',
          message:
            'Esta operación ya se está procesando. Espera unos segundos para evitar registros duplicados.',
        });
      }

      // Respuesta ya procesada: se devuelve exactamente el mismo resultado sin duplicar en BD
      res.setHeader('X-Idempotent-Replayed', 'true');
      if (existente.statusCode) {
        res.status(existente.statusCode);
      }
      return of(existente.body);
    }

    this.registros.set(llaveCompuesta, {
      estado: 'EN_PROGRESO',
      expiraEn: Date.now() + this.TTL_MS,
    });

    return next.handle().pipe(
      tap(data => {
        this.registros.set(llaveCompuesta, {
          estado: 'COMPLETADO',
          statusCode: res.statusCode || 200,
          body: data,
          expiraEn: Date.now() + this.TTL_MS,
        });
      }),
      catchError(err => {
        // Si falló, libera la llave para permitir reintentar tras corregir el problema
        this.registros.delete(llaveCompuesta);
        return throwError(() => err);
      }),
    );
  }
}