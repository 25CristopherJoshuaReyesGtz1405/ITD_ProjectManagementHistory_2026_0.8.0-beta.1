import { TestBed } from '@angular/core/testing';
import {
  HttpClient,
  HttpContext,
  HttpHeaders,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { resilienceInterceptor } from './resilience.interceptor';
import {
  ConectividadService,
  IDEMPOTENCY_KEY,
  OMITIR_RESILIENCIA,
} from '../../ServiciosActivos/conectividad.service';

describe('resilienceInterceptor (Idempotencia, Reintentos y Telemetría SRE)', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let conectividadMock: {
    registrarRespuestaExitosa: ReturnType<typeof vi.fn>;
    registrarFalloConectividad: ReturnType<typeof vi.fn>;
    registrarIncidenteServidor: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    conectividadMock = {
      registrarRespuestaExitosa: vi.fn(),
      registrarFalloConectividad: vi.fn(),
      registrarIncidenteServidor: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([resilienceInterceptor])),
        provideHttpClientTesting(),
        { provide: ConectividadService, useValue: conectividadMock },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.useRealTimers();
  });

  it('inyecta X-Idempotency-Key determinista en POST JSON y mantiene la misma huella en doble clic (<4s)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-11T12:00:00.000Z'));

    http.post('/api/v3/archivo-fisico/prestamos', { numControl: '22040123' }).subscribe();
    const req1 = httpMock.expectOne('/api/v3/archivo-fisico/prestamos');
    const key1 = req1.request.headers.get('X-Idempotency-Key');
    req1.flush({ ok: true });

    vi.advanceTimersByTime(1500);

    http.post('/api/v3/archivo-fisico/prestamos', { numControl: '22040123' }).subscribe();
    const req2 = httpMock.expectOne('/api/v3/archivo-fisico/prestamos');
    const key2 = req2.request.headers.get('X-Idempotency-Key');
    req2.flush({ ok: true });

    expect(key1).toMatch(/^idem-\d+-[0-9a-f]{16}$/);
    expect(key2).toBe(key1);
    expect(conectividadMock.registrarRespuestaExitosa).toHaveBeenCalledTimes(2);
  });

  it('respeta una llave de idempotencia explícita por HttpContext y omite FormData / GET', () => {
    const ctx = new HttpContext().set(IDEMPOTENCY_KEY, 'prestamo_manual_2026_01');
    http.post('/api/v3/test', { a: 1 }, { context: ctx }).subscribe();
    const reqExplicit = httpMock.expectOne('/api/v3/test');
    expect(reqExplicit.request.headers.get('X-Idempotency-Key')).toBe('prestamo_manual_2026_01');
    reqExplicit.flush({});

    const fd = new FormData();
    fd.append('archivo', new Blob(['pdf']), 'doc.pdf');
    http.post('/api/v3/upload', fd).subscribe();
    const reqFd = httpMock.expectOne('/api/v3/upload');
    expect(reqFd.request.headers.has('X-Idempotency-Key')).toBe(false);
    reqFd.flush({});

    http.get('/api/v3/lectura').subscribe();
    const reqGet = httpMock.expectOne('/api/v3/lectura');
    expect(reqGet.request.headers.has('X-Idempotency-Key')).toBe(false);
    reqGet.flush({});
  });

  it('reintenta automáticamente GET ante 503 transitorio y recupera éxito en el 2do intento', () => {
    vi.useFakeTimers();
    let respuesta: any = null;

    http.get('/api/v3/academico/expedientes').subscribe((res) => (respuesta = res));

    const intento1 = httpMock.expectOne('/api/v3/academico/expedientes');
    intento1.flush('Temporalmente no disponible', { status: 503, statusText: 'Service Unavailable' });

    vi.advanceTimersByTime(600);

    const intento2 = httpMock.expectOne('/api/v3/academico/expedientes');
    intento2.flush({ total: 60000 });

    expect(respuesta).toEqual({ total: 60000 });
    expect(conectividadMock.registrarRespuestaExitosa).toHaveBeenCalledTimes(1);
  });

  it('NUNCA reintenta un POST fallido con 503 y registra incidente con X-Correlation-ID', () => {
    vi.useFakeTimers();
    let errorCapturado: any = null;

    http.post('/api/v3/mutacion-critica', { monto: 1 }).subscribe({
      error: (err) => (errorCapturado = err),
    });

    const req = httpMock.expectOne('/api/v3/mutacion-critica');
    req.flush(
      { message: 'Fallo controlado en BD' },
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: new HttpHeaders({ 'X-Correlation-ID': 'CID-ITD-9988' }),
      },
    );

    vi.advanceTimersByTime(3000);
    httpMock.expectNone('/api/v3/mutacion-critica');

    expect(errorCapturado?.status).toBe(503);
    expect(conectividadMock.registrarFalloConectividad).toHaveBeenCalledTimes(1);
    expect(conectividadMock.registrarIncidenteServidor).toHaveBeenCalledWith(
      expect.objectContaining({
        correlationId: 'CID-ITD-9988',
        statusCode: 503,
        metodo: 'POST',
        ruta: '/api/v3/mutacion-critica',
      }),
    );
  });

  it('omite por completo el interceptor cuando el contexto tiene OMITIR_RESILIENCIA=true', () => {
    const context = new HttpContext().set(OMITIR_RESILIENCIA, true);
    http.post('/api/v3/health-check', { ping: true }, { context }).subscribe();

    const req = httpMock.expectOne('/api/v3/health-check');
    expect(req.request.headers.has('X-Idempotency-Key')).toBe(false);
    req.flush({ ok: true });
    expect(conectividadMock.registrarRespuestaExitosa).not.toHaveBeenCalled();
  });
});