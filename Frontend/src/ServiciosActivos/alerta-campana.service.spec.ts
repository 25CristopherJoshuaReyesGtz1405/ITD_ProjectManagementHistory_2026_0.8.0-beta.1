import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { AlertasCampanaService, AlertaCampanaItem } from './alerta-campana.service';
import { AuthService } from './auth.service';
import { PrestamoService } from './prestamo.service';

describe('AlertasCampanaService (Cero-401 en Logout, Fusión OTP y Rollback Atómico)', () => {
  let httpMock: HttpTestingController;
  let estaAutenticadoSig: ReturnType<typeof signal<boolean>>;
  let prestamoMock: { obtenerMisPrestamosActivos: ReturnType<typeof vi.fn> };

  const configurarServicio = (): AlertasCampanaService => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { estaAutenticado: estaAutenticadoSig } },
        { provide: PrestamoService, useValue: prestamoMock },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(AlertasCampanaService);
    TestBed.flushEffects();
    return service;
  };

  beforeEach(() => {
    estaAutenticadoSig = signal(false);
    prestamoMock = { obtenerMisPrestamosActivos: vi.fn().mockReturnValue(of([])) };
  });

  afterEach(() => {
    httpMock?.verify();
    vi.useRealTimers();
  });

  it('emite CERO peticiones HTTP mientras el usuario está en /login (estaAutenticado = false), incluso tras 60s', () => {
    vi.useFakeTimers();
    const service = configurarServicio();

    vi.advanceTimersByTime(60_000);

    httpMock.expectNone((req) => req.url.includes('/mis-alertas'));
    expect(prestamoMock.obtenerMisPrestamosActivos).not.toHaveBeenCalled();

    // Tampoco debe disparar nada si algo invoca refrescarAhora() sin sesión
    service.refrescarAhora();
    httpMock.expectNone((req) => req.url.includes('/mis-alertas'));
  });

  it('fusiona alertas BD + préstamos OTP incompletos sin duplicar folios y detiene el polling al cerrar sesión', () => {
    vi.useFakeTimers();
    prestamoMock.obtenerMisPrestamosActivos.mockReturnValue(
      of([
        {
          folio: 'PR-2026-0042',
          idEstatusPrestamo: 1,
          expediente: { numControl: '22040123', persona: { nombre: 'Ana', primerApellido: 'López' } },
        },
        {
          folio: 'PR-2026-0099',
          idEstatusPrestamo: 1,
          expediente: { numControl: '22040555', persona: { nombre: 'Luis', primerApellido: 'Pérez' } },
        },
      ]),
    );

    const service = configurarServicio();
    let ultimasAlertas: AlertaCampanaItem[] = [];
    const sub = service.alertasActivas$.subscribe((lista) => (ultimasAlertas = lista));

    // Inicia sesión -> arranca timer(0, 12000)
    estaAutenticadoSig.set(true);
    TestBed.flushEffects();
    vi.advanceTimersByTime(0);

    const req1 = httpMock.expectOne((r) => r.url.endsWith('/api/v3/identidad/notificaciones/mis-alertas'));
    req1.flush([
      {
        idNotificacion: '11111111-1111-4111-8111-111111111111',
        titulo: 'Asignación PR-2026-0042',
        mensaje: 'Expediente 22040123 listo. Tu código OTP: 654321',
        leida: false,
      },
    ]);

    // Exactamente 2 alertas (PR-2026-0042 fusionada sin duplicar + PR-2026-0099 generada)
    expect(ultimasAlertas.length).toBe(2);
    const alertaFusionada = ultimasAlertas.find((a) => a.folioExtraido === 'PR-2026-0042');
    expect(alertaFusionada?.otpExtraido).toBe('654321');
    expect(alertaFusionada?.esSolicitudIncompleta).toBe(true);

    // Simula cierre de sesión -> detiene polling, vacía alertas y emite 0 peticiones en 60s
    estaAutenticadoSig.set(false);
    TestBed.flushEffects();
    expect(ultimasAlertas).toEqual([]);

    vi.advanceTimersByTime(60_000);
    httpMock.expectNone((r) => r.url.includes('/mis-alertas'));
    sub.unsubscribe();
  });

  it('enriquece alertas con OTP guardado en RAM y remueve el folio al completar firma de No Repudio', () => {
    vi.useFakeTimers();
    estaAutenticadoSig.set(true);
    prestamoMock.obtenerMisPrestamosActivos.mockReturnValue(
      of([
        {
          folio: 'PR-2026-0777',
          idEstatusPrestamo: 1,
          expediente: { numControl: '23040888', persona: { nombre: 'Carlos', primerApellido: 'Ruiz' } },
        },
      ]),
    );

    const service = configurarServicio();
    let ultimasAlertas: AlertaCampanaItem[] = [];
    const sub = service.alertasActivas$.subscribe((lista) => (ultimasAlertas = lista));

    // Dispara emisión inicial de timer(0, 12000)
    vi.advanceTimersByTime(0);
    httpMock.expectOne((r) => r.url.includes('/mis-alertas')).flush([]);

    // Operador genera solicitud y cierra el modal sin validar OTP
    service.registrarSolicitudPrestamoIncompletaLocal({
      folio: 'PR-2026-0777',
      otp: '908172',
      numControl: '23040888',
      nombreTitular: 'Carlos Ruiz',
    });
    httpMock.expectOne((r) => r.url.includes('/mis-alertas')).flush([]);

    expect(ultimasAlertas[0]?.otpExtraido).toBe('908172');

    // Al completar firma OTP, desaparece de inmediato y ya no reaparece con el OTP viejo
    prestamoMock.obtenerMisPrestamosActivos.mockReturnValue(of([]));
    service.notificarPrestamoCompletadoConOtp('PR-2026-0777');
    httpMock.expectOne((r) => r.url.includes('/mis-alertas')).flush([]);

    expect(ultimasAlertas.length).toBe(0);
    sub.unsubscribe();
  });

  it('ejecuta rollback atómico en marcarAlertaComoLeida() si el backend devuelve 500 y evita PATCH en IDs efímeros', () => {
    vi.useFakeTimers();
    estaAutenticadoSig.set(true);
    const uuidReal = '22222222-2222-4222-8222-222222222222';

    const service = configurarServicio();
    let ultimasAlertas: AlertaCampanaItem[] = [];
    const sub = service.alertasActivas$.subscribe((lista) => (ultimasAlertas = lista));

    vi.advanceTimersByTime(0);
    httpMock.expectOne((r) => r.url.includes('/mis-alertas')).flush([
      { idNotificacion: uuidReal, titulo: 'Alerta Real BD', mensaje: 'Ticket SOP-2026-01', leida: false },
      { idNotificacion: 'PENDING-OTP-PR-2026-0001', titulo: 'Local', mensaje: 'Efímera', leida: false },
    ]);

    expect(ultimasAlertas.length).toBe(2);

    // 1) ID efímero: elimina en UI sin disparar PATCH
    service.marcarAlertaComoLeida('PENDING-OTP-PR-2026-0001').subscribe();
    httpMock.expectNone((r) => r.method === 'PATCH');
    expect(ultimasAlertas.length).toBe(1);

    // 2) UUID real con fallo HTTP 500: optimista primero, rollback después
    service.marcarAlertaComoLeida(uuidReal).subscribe();
    expect(ultimasAlertas.length).toBe(0);

    const patchReq = httpMock.expectOne((r) => r.method === 'PATCH' && r.url.includes(uuidReal));
    patchReq.flush({ message: 'Error de BD' }, { status: 500, statusText: 'Internal Server Error' });

    // Rollback restauró la alerta para mantener verdad 100% con PostgreSQL
    expect(ultimasAlertas.length).toBe(1);
    expect(ultimasAlertas[0].idNotificacion).toBe(uuidReal);
    sub.unsubscribe();
  });

  it('resiste fallo parcial cuando /mis-alertas cae con 500 pero /mis-activos responde bien', () => {
    vi.useFakeTimers();
    estaAutenticadoSig.set(true);
    prestamoMock.obtenerMisPrestamosActivos.mockReturnValue(
      of([{ folio: 'PR-2026-0303', idEstatusPrestamo: 1, numControl: '22040303' }]),
    );

    const service = configurarServicio();
    let ultimasAlertas: AlertaCampanaItem[] = [];
    const sub = service.alertasActivas$.subscribe((lista) => (ultimasAlertas = lista));

    vi.advanceTimersByTime(0);
    httpMock
      .expectOne((r) => r.url.includes('/mis-alertas'))
      .flush('Fallo', { status: 500, statusText: 'Error' });

    expect(ultimasAlertas.length).toBe(1);
    expect(ultimasAlertas[0].folioExtraido).toBe('PR-2026-0303');
    sub.unsubscribe();
  });
});