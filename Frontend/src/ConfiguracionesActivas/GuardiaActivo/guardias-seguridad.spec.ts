import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { rolGuard } from './rol.guard';
import {
  cambiosSinGuardarGuard,
  ComponenteConCambiosPendientes,
} from './cambios-sin-guardar.guard';
import { AuthService } from '../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../ServiciosActivos/notificaciones.service';

describe('Guardias Zero-Trust (rolGuard y cambiosSinGuardarGuard)', () => {
  let authMock: {
    usuarioActual: ReturnType<typeof vi.fn>;
    obtenerTokenActual: ReturnType<typeof vi.fn>;
    redirigirPorRol: ReturnType<typeof vi.fn>;
    estaAutenticado: ReturnType<typeof vi.fn>;
  };
  let notificaciones: NotificacionesService;
  let router: Router;

  beforeEach(() => {
    authMock = {
      usuarioActual: vi.fn(),
      obtenerTokenActual: vi.fn(),
      redirigirPorRol: vi.fn(),
      estaAutenticado: vi.fn().mockReturnValue(true),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        NotificacionesService,
        { provide: AuthService, useValue: authMock },
      ],
    });

    router = TestBed.inject(Router);
    notificaciones = TestBed.inject(NotificacionesService);
  });

  // --- rolGuard ---
  it('rolGuard permite acceso cuando el rol y token coinciden con rolRequerido', () => {
    authMock.usuarioActual.mockReturnValue({ rol: 'Administrador' });
    authMock.obtenerTokenActual.mockReturnValue('jwt-valido-123');

    const route = { data: { rolRequerido: 'Administrador' } } as unknown as ActivatedRouteSnapshot;
    const state = { url: '/admin/dashboard' } as RouterStateSnapshot;

    const resultado = TestBed.runInInjectionContext(() => rolGuard(route, state));
    expect(resultado).toBe(true);
  });

  it('rolGuard bloquea acceso cruzado de Ventanilla a /admin y redirige a su propio módulo', () => {
    authMock.usuarioActual.mockReturnValue({ rol: 'Ventanilla' });
    authMock.obtenerTokenActual.mockReturnValue('jwt-valido-123');

    const route = { data: { rolRequerido: 'Administrador' } } as unknown as ActivatedRouteSnapshot;
    const state = { url: '/admin/dashboard' } as RouterStateSnapshot;

    const resultado = TestBed.runInInjectionContext(() => rolGuard(route, state));
    expect(resultado).toBe(false);
    expect(authMock.redirigirPorRol).toHaveBeenCalledWith('Ventanilla');
  });

  it('rolGuard redirige a /login (UrlTree) si falta el token o no hay usuario', () => {
    authMock.usuarioActual.mockReturnValue(null);
    authMock.obtenerTokenActual.mockReturnValue(null);

    const route = { data: { rolRequerido: 'Titulacion' } } as unknown as ActivatedRouteSnapshot;
    const state = { url: '/titulacion/fiscalizacion' } as RouterStateSnapshot;

    const resultado = TestBed.runInInjectionContext(() => rolGuard(route, state));
    expect(resultado).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(resultado as UrlTree)).toBe('/login');
  });

  // --- cambiosSinGuardarGuard ---
  it('cambiosSinGuardarGuard nunca bloquea cierre de sesión ni navegación hacia /login', () => {
    const compSucio: ComponenteConCambiosPendientes = {
      tieneCambiosSinGuardar: () => true,
    };

    const resLogin = TestBed.runInInjectionContext(() =>
      cambiosSinGuardarGuard(
        compSucio,
        {} as ActivatedRouteSnapshot,
        { url: '/ventanilla/digitalizacion' } as RouterStateSnapshot,
        { url: '/login' } as RouterStateSnapshot,
      ),
    );
    expect(resLogin).toBe(true);

    authMock.estaAutenticado.mockReturnValue(false);
    const resLogout = TestBed.runInInjectionContext(() =>
      cambiosSinGuardarGuard(
        compSucio,
        {} as ActivatedRouteSnapshot,
        { url: '/ventanilla/digitalizacion' } as RouterStateSnapshot,
        { url: '/ventanilla/dashboard' } as RouterStateSnapshot,
      ),
    );
    expect(resLogout).toBe(true);
  });

  it('cambiosSinGuardarGuard permite salir si el operador confirma en el modal y bloquea si cancela', async () => {
    const compSucio: ComponenteConCambiosPendientes = {
      tieneCambiosSinGuardar: () => true,
      obtenerMensajeCambiosPendientes: () => 'Tienes 3 hojas escaneadas sin guardar.',
    };

    // Escenario A: Operador confirma "Salir sin guardar"
    let accionModal: (() => void) | undefined;
    const subA = notificaciones.modalState$.subscribe((m) => {
      if (m) accionModal = m.accion;
    });

    const obsConfirm = TestBed.runInInjectionContext(() =>
      cambiosSinGuardarGuard(
        compSucio,
        {} as ActivatedRouteSnapshot,
        { url: '/ventanilla/digitalizacion' } as RouterStateSnapshot,
        { url: '/ventanilla/expedientes' } as RouterStateSnapshot,
      ),
    ) as Observable<boolean>;

    const promesaA = firstValueFrom(obsConfirm);
    expect(accionModal).toBeDefined();
    accionModal!();
    expect(await promesaA).toBe(true);
    subA.unsubscribe();

    // Escenario B: Operador cancela el modal
    const obsCancel = TestBed.runInInjectionContext(() =>
      cambiosSinGuardarGuard(
        compSucio,
        {} as ActivatedRouteSnapshot,
        { url: '/ventanilla/digitalizacion' } as RouterStateSnapshot,
        { url: '/ventanilla/expedientes' } as RouterStateSnapshot,
      ),
    ) as Observable<boolean>;

    const promesaB = firstValueFrom(obsCancel);
    notificaciones.cerrarConfirmacion();
    expect(await promesaB).toBe(false);
  });
});