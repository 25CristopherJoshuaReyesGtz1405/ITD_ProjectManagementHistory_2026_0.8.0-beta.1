import {
  HttpInterceptorFn,
  HttpErrorResponse,
  HttpContextToken,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError, from } from 'rxjs';
import { getAuth, getIdToken } from 'firebase/auth';

import { AuthService } from '../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../ServiciosActivos/notificaciones.service';

export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);
const YA_REINTENTADO_401 = new HttpContextToken<boolean>(() => false);

// Evita lanzar múltiples refresh concurrentes si expira el JWT con varias peticiones en paralelo
let promesaRenovacionActiva: Promise<string> | null = null;

function renovarTokenFirebaseUnico(): Promise<string> {
  const currentUser = getAuth().currentUser;
  if (!currentUser) {
    return Promise.reject(new Error('No existe sesión activa en Firebase.'));
  }

  if (!promesaRenovacionActiva) {
    promesaRenovacionActiva = getIdToken(currentUser, true)
      .then((nuevoToken) => {
        localStorage.setItem('authToken', nuevoToken);
        return nuevoToken;
      })
      .finally(() => {
        promesaRenovacionActiva = null;
      });
  }
  return promesaRenovacionActiva;
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const notificaciones = inject(NotificacionesService);
  const omitirToastError = req.context.get(SKIP_ERROR_TOAST);

  if (
    req.url.includes('/api/v3/publico/') ||
    req.url.includes('firebase') ||
    req.url.includes('googleapis')
  ) {
    return next(req);
  }

  const token = authService.obtenerTokenActual();
  const authReq = token
    ? req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) })
    : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse | any) => {
      // 1. Renovación silenciosa única ante 401 (evita perder formularios largos tras 60 min)
      if (error instanceof HttpErrorResponse && error.status === 401) {
        const yaReintentado = req.context.get(YA_REINTENTADO_401);
        const currentUser = getAuth().currentUser;

        if (!yaReintentado && currentUser) {
          return from(renovarTokenFirebaseUnico()).pipe(
            switchMap((nuevoToken) => {
              const reqRenovada = req.clone({
                headers: req.headers.set('Authorization', `Bearer ${nuevoToken}`),
                context: req.context.set(YA_REINTENTADO_401, true),
              });
              return next(reqRenovada);
            }),
            catchError((refreshErr) => {
              authService.cerrarSesion('Tu sesión expiró. Inicia sesión nuevamente.');
              return throwError(() => refreshErr);
            }),
          );
        }
      }

      if (omitirToastError || error?.status === 0 || error?.status === 401) {
        return throwError(() => error);
      }

      if (error?.name === 'TimeoutError') {
        notificaciones.mostrar(
          'error',
          'Latencia Crítica',
          'El servidor excedió el tiempo de respuesta esperado.',
        );
        return throwError(() => error);
      }

      let mensajeAmigable = 'Ocurrió un error inesperado en la operación.';
      const backendMsg = error?.error?.message;
      if (Array.isArray(backendMsg)) {
        mensajeAmigable = backendMsg.join(' • ');
      } else if (typeof backendMsg === 'string') {
        mensajeAmigable = backendMsg;
      } else if (error?.status === 403) {
        mensajeAmigable = 'Privilegios insuficientes para ejecutar esta acción.';
      } else if (error?.status === 404) {
        mensajeAmigable = 'El registro solicitado no existe en la base de datos.';
      }

      notificaciones.mostrar('error', 'Alerta del Servidor', mensajeAmigable);
      return throwError(() => error);
    }),
  );
};