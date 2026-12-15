import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException, BadRequestException } from '@nestjs/common';
import { lastValueFrom, of, Subject, throwError } from 'rxjs';

import { TelemetriaHttpService } from '../ModuloMonitoreo/TelemetriaHttpService.js';
import { SaludInfraestructuraService } from './../ModuloMonitoreo/SaludInfraestructuraService.js';
import { IdempotencyInterceptor } from '../Interceptor/IdempotencyInterceptor.js';

describe('Fase 3.3: Sensores de Infraestructura, Health Check e Idempotencia', () => {
  let telemetria: TelemetriaHttpService;

  beforeEach(() => {
    vi.clearAllMocks();
    telemetria = new TelemetriaHttpService();
  });

  it('1. Salud pública devuelve UP cuando PostgreSQL responde y DOWN cuando falla', async () => {
    const mockDataSourceOk: any = {
      query: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
      driver: { master: { totalCount: 4, idleCount: 3, waitingCount: 0 } },
    };
    const servicioOk = new SaludInfraestructuraService(mockDataSourceOk, telemetria);
    const resOk = await servicioOk.obtenerSaludPublica();

    expect(resOk.saludable).toBe(true);
    expect(resOk.status).toBe('UP');
    expect(resOk.componentes.baseDeDatos).toBe('OPERATIVO');

    const mockDataSourceCaido: any = {
      query: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      driver: {},
    };
    const servicioCaido = new SaludInfraestructuraService(mockDataSourceCaido, telemetria);
    const resCaido = await servicioCaido.obtenerSaludPublica();

    expect(resCaido.saludable).toBe(false);
    expect(resCaido.status).toBe('DOWN');
    expect(resCaido.componentes.baseDeDatos).toBe('CAIDO');
  });

  it('2. Detecta alertas preventivas de pool saturado, bloqueos SQL y bajo cacheHitRatio', async () => {
    const mockDataSource: any = {
      query: vi
        .fn()
        .mockResolvedValueOnce([{ '?column?': 1 }]) // SELECT 1
        .mockResolvedValueOnce([
          {
            conexiones_activas: 14,
            max_connections: 100,
            consultas_bloqueadas: 2,
            tamano_mb: 128.5,
            cache_hit_ratio: 89.4,
          },
        ]),
      driver: { master: { totalCount: 15, idleCount: 0, waitingCount: 3 } },
    };

    const servicio = new SaludInfraestructuraService(mockDataSource, telemetria);
    const completo = await servicio.obtenerSaludCompletaAdmin(true);

    expect(completo.infraestructura.postgresql.estado).toBe('OPERATIVO');
    expect(completo.infraestructura.postgresql.pool.waitingCount).toBe(3);

    const mensajes = completo.alertasPreventivas.map((a: any) => a.mensaje).join(' | ');
    expect(mensajes).toContain('Pool de conexiones saturado');
    expect(mensajes).toContain('retenidas por bloqueo');
    expect(mensajes).toContain('Cache Hit Ratio');

    // Segunda consulta dentro de 10s se sirve desde caché sin re-consultar PostgreSQL
    const desdeCache = await servicio.obtenerSaludCompletaAdmin(false);
    expect(desdeCache.desdeCache).toBe(true);
    expect(mockDataSource.query).toHaveBeenCalledTimes(2);
  });

  it('3. Registra contadores de seguridad (401/403/429) en ventana móvil de 15 min', () => {
    telemetria.registrarPeticion({
      correlationId: 'CID-S1',
      metodo: 'GET',
      urlOriginal: '/api/v3/admin/operadores',
      statusCode: 401,
      duracionMs: 12,
      umbralLentoMs: 800,
    });
    telemetria.registrarPeticion({
      correlationId: 'CID-S2',
      metodo: 'GET',
      urlOriginal: '/api/v3/admin/operadores',
      statusCode: 403,
      duracionMs: 8,
      umbralLentoMs: 800,
    });
    telemetria.registrarPeticion({
      correlationId: 'CID-S3',
      metodo: 'GET',
      urlOriginal: '/api/v3/academico/interoperabilidad/validar/CURP',
      statusCode: 429,
      duracionMs: 5,
      umbralLentoMs: 800,
    });

    const seg = telemetria.obtenerResumenSeguridadYProceso();
    expect(seg.rechazos401).toBe(1);
    expect(seg.bloqueos403).toBe(1);
    expect(seg.rateLimit429).toBe(1);
  });

  it('4. IdempotencyInterceptor devuelve respuesta cacheada ante reintento con misma X-Idempotency-Key', async () => {
    const interceptor = new IdempotencyInterceptor();
    const setHeader = vi.fn();
    const status = vi.fn();

    const crearCtx = (headers: Record<string, string>) =>
      ({
        getType: () => 'http',
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            originalUrl: '/api/v3/soporte/tickets',
            headers,
            user: { idUsuario: 'u-100' },
          }),
          getResponse: () => ({ statusCode: 201, setHeader, status }),
        }),
      }) as any;

    const handler = vi.fn(() => of({ status: 'success', folio: 'SOP-2026-0115' }));

    // Primer envío: ejecuta el handler real
    const res1 = await lastValueFrom(
      interceptor.intercept(
        crearCtx({ 'x-idempotency-key': 'req-ticket-abc12345' }),
        { handle: handler },
      ),
    );
    expect(res1.folio).toBe('SOP-2026-0115');
    expect(handler).toHaveBeenCalledTimes(1);

    // Segundo envío (microcorte / doble clic): NO vuelve a ejecutar el handler
    const res2 = await lastValueFrom(
      interceptor.intercept(
        crearCtx({ 'x-idempotency-key': 'req-ticket-abc12345' }),
        { handle: handler },
      ),
    );
    expect(res2.folio).toBe('SOP-2026-0115');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(setHeader).toHaveBeenCalledWith('X-Idempotent-Replayed', 'true');
  });

  it('5. IdempotencyInterceptor bloquea (409) doble clic concurrente mientras la primera petición sigue en vuelo', () => {
    const interceptor = new IdempotencyInterceptor();
    const flujoEnVuelo = new Subject<any>();

    const ctx: any = {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          originalUrl: '/api/v3/prestamos',
          headers: { 'x-idempotency-key': 'doble-clic-99887766' },
          user: { idUsuario: 'u-200' },
        }),
        getResponse: () => ({ statusCode: 201, setHeader: vi.fn(), status: vi.fn() }),
      }),
    };

    // Inicia primera petición (sin completar todavía)
    interceptor.intercept(ctx, { handle: () => flujoEnVuelo.asObservable() }).subscribe();

    // Segunda petición idéntica simultánea debe lanzar 409 Conflict
    expect(() =>
      interceptor.intercept(ctx, { handle: () => of({ ok: true }) }),
    ).toThrow(ConflictException);

    flujoEnVuelo.complete();
  });

  it('6. IdempotencyInterceptor libera la llave si la operación falla y rechaza llaves malformadas', async () => {
    const interceptor = new IdempotencyInterceptor();

    const crearCtx = (key: string) =>
      ({
        getType: () => 'http',
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            originalUrl: '/api/v3/prestamos',
            headers: { 'x-idempotency-key': key },
            user: { idUsuario: 'u-300' },
          }),
          getResponse: () => ({ statusCode: 200, setHeader: vi.fn(), status: vi.fn() }),
        }),
      }) as any;

    // Llave demasiado corta o con caracteres inválidos -> 400
    expect(() =>
      interceptor.intercept(crearCtx('bad!'), { handle: () => of({}) }),
    ).toThrow(BadRequestException);

    // Primer intento falla -> debe liberar la llave para que el reintento sí ejecute
    await expect(
      lastValueFrom(
        interceptor.intercept(crearCtx('reintento-valido-01'), {
          handle: () => throwError(() => new Error('Fallo transitorio')),
        }),
      ),
    ).rejects.toThrow('Fallo transitorio');

    const resReintento = await lastValueFrom(
      interceptor.intercept(crearCtx('reintento-valido-01'), {
        handle: () => of({ recuperado: true }),
      }),
    );
    expect(resReintento).toEqual({ recuperado: true });
  });
});