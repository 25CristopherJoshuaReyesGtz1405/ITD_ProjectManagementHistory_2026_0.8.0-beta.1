import { Injectable, NestMiddleware } from '@nestjs/common';
import * as crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

export const HEADER_CORRELATION_ID = 'x-correlation-id';

export interface RequestConTrazabilidad extends Request {
  correlationId?: string;
}

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: RequestConTrazabilidad, res: Response, next: NextFunction): void {
    const entrante = req.headers[HEADER_CORRELATION_ID];
    const candidato = Array.isArray(entrante) ? entrante[0] : entrante;

    // Acepta solo IDs seguros alfanuméricos enviados por el cliente; si no, genera uno oficial SIGAH
    const limpio =
      typeof candidato === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(candidato.trim())
        ? candidato.trim()
        : `SIGAH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    req.correlationId = limpio;
    res.setHeader('X-Correlation-ID', limpio);
    next();
  }
}