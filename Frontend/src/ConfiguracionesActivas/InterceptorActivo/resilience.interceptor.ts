import {
  HttpErrorResponse,
  HttpEventType,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { throwError, timer } from 'rxjs';
import { catchError, retry, tap, timeout } from 'rxjs/operators';

import {
  ConectividadService,
  IDEMPOTENCY_KEY,
  OMITIR_RESILIENCIA,
} from '../../ServiciosActivos/conectividad.service';

const METODOS_SEGUROS_RETRY = new Set(['GET', 'HEAD']);
const METODOS_MUTACION = new Set(['POST', 'PATCH', 'PUT']);
const STATUS_TRANSITORIOS = new Set([0, 502, 503, 504]);

/**
 * Hash rápido FNV-1a (64 bits simulados en 16 hex) para generar llaves de idempotencia
 * síncronas sin sobrecarga criptográfica.
 */
function hashDeterministaHex(texto: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

function construirLlaveIdempotencia(req: HttpRequest<unknown>): string | null {
  if (!METODOS_MUTACION.has(req.method.toUpperCase())) return null;
  if (req.headers.has('X-Idempotency-Key')) return null;

  // Permite llave explícita desde cualquier servicio mediante HttpContext
  const explicita = req.context.get(IDEMPOTENCY_KEY);
  if (explicita && /^[A-Za-z0-9_-]{8,128}$/.test(explicita)) {
    return explicita;
  }

  // Omite cargas binarias pesadas (FormData / Blob)
  if (req.body instanceof FormData || req.body instanceof Blob) {
    return null;
  }

  let cuerpoSerializado = '';
  try {
    cuerpoSerializado = req.body ? JSON.stringify(req.body) : '';
  } catch {
    return null;
  }

  // Ventana de 4s para absorber doble clic accidental sin bloquear envíos legítimos posteriores
  const ventana4s = Math.floor(Date.now() / 4_000);
  const huella = hashDeterministaHex(`${req.method}|${req.urlWithParams}|${cuerpoSerializado}`);
  return `idem-${ventana4s}-${huella}`;
}

export const resilienceInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(OMITIR_RESILIENCIA)) {
    return next(req);
  }

  const conectividad = inject(ConectividadService);

  // 1. Inyectar X-Idempotency-Key en escrituras JSON
  const llaveIdem = construirLlaveIdempotencia(req);
  const peticion = llaveIdem
    ? req.clone({ setHeaders: { 'X-Idempotency-Key': llaveIdem } })
    : req;

  const esGetSeguro = METODOS_SEGUROS_RETRY.has(peticion.method.toUpperCase());
  const esOperacionPesada =
    peticion.url.includes('/digitalizacion') ||
    peticion.url.includes('/ocr') ||
    peticion.url.includes('/imprimir') ||
    peticion.responseType === 'blob';

  const limiteMs = esOperacionPesada ? 90_000 : 25_000;

  return next(peticion).pipe(
    timeout(limiteMs),
    // 2. Reintento inteligente únicamente para lecturas idempotentes (GET / HEAD)
    retry({
      count: esGetSeguro ? 2 : 0,
      delay: (error: unknown, intento: number) => {
        if (error instanceof HttpErrorResponse && STATUS_TRANSITORIOS.has(error.status)) {
          return timer(intento === 1 ? 600 : 1_400);
        }
        return throwError(() => error);
      },
    }),
    // Solo marcar conectividad exitosa cuando llegue la respuesta real del backend (no en HttpEventType.Sent)
    tap((evento) => {
      if (evento.type === HttpEventType.Response) {
        conectividad.registrarRespuestaExitosa();
      }
    }),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        // Detecta caída de red o backend no disponible
        if (err.status === 0 || err.status === 503) {
          conectividad.registrarFalloConectividad();
        }

        // Captura X-Correlation-ID ante incidentes del servidor para soporte asistido
        if (err.status >= 500) {
          const cid =
            err.error?.correlationId ||
            err.headers?.get('X-Correlation-ID') ||
            'SIN-CID';

          const rutaLimpia = peticion.url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];

          conectividad.registrarIncidenteServidor({
            correlationId: cid,
            statusCode: err.status,
            metodo: peticion.method,
            ruta: rutaLimpia,
            mensaje:
              err.error?.message ||
              'El servidor encontró un error inesperado al procesar la operación.',
            timestamp: new Date().toISOString(),
          });
        }
      }

      return throwError(() => err);
    })
  );
};