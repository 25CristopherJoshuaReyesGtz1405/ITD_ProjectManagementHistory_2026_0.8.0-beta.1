import { DestroyRef, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../ServiciosActivos/notificaciones.service';

export interface ComponenteConCambiosPendientes {
  tieneCambiosSinGuardar: () => boolean;
  obtenerMensajeCambiosPendientes?: () => string;
}

/**
 * Conecta `window:beforeunload` (F5 / cerrar pestaña) con limpieza automática vía DestroyRef.
 * Llamar dentro del constructor del componente.
 */
export function protegerRecargaVentana(tieneCambios: () => boolean): void {
  const destroyRef = inject(DestroyRef);

  const onBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (tieneCambios()) {
      event.preventDefault();
      event.returnValue = '';
    }
  };

  window.addEventListener('beforeunload', onBeforeUnload);
  destroyRef.onDestroy(() => {
    window.removeEventListener('beforeunload', onBeforeUnload);
  });
}

export const cambiosSinGuardarGuard: CanDeactivateFn<ComponenteConCambiosPendientes> = (
  componente,
  _currentRoute,
  _currentState,
  nextState,
): boolean | Observable<boolean> => {
  const authService = inject(AuthService);

  // 1. Nunca bloquear cierre de sesión manual o por inactividad Zero-Trust
  if (!authService.estaAutenticado() || nextState?.url?.startsWith('/login')) {
    return true;
  }

  // 2. Paso transparente si el componente aún no expone el contrato o está limpio
  if (
    !componente ||
    typeof componente.tieneCambiosSinGuardar !== 'function' ||
    !componente.tieneCambiosSinGuardar()
  ) {
    return true;
  }

  const notificaciones = inject(NotificacionesService);
  const mensajeContextual =
    typeof componente.obtenerMensajeCambiosPendientes === 'function'
      ? componente.obtenerMensajeCambiosPendientes()
      : 'Tienes trabajo en curso que aún no se ha guardado en PostgreSQL. Si sales ahora, los cambios no confirmados se perderán.';

  return new Observable<boolean>((observer) => {
    let resuelto = false;

    const sub = notificaciones.modalState$.subscribe((estado) => {
      if (estado === null && !resuelto) {
        resuelto = true;
        observer.next(false);
        observer.complete();
      }
    });

    notificaciones.confirmar(
      'Cambios pendientes en tu estación',
      mensajeContextual,
      () => {
        if (!resuelto) {
          resuelto = true;
          observer.next(true);
          observer.complete();
        }
      },
      'Salir sin guardar',
    );

    return () => sub.unsubscribe();
  });
};