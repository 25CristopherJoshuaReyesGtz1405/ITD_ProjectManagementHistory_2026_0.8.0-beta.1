import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException, HttpStatus } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

import { CorrelationIdMiddleware } from '../Middleware/CorrelationIdMiddleware.js';
import { TelemetriaHttpService } from '../ModuloMonitoreo/TelemetriaHttpService.js';
import { GlobalExceptionFilter } from '../GlobalExceptionFilter.js';

describe('Fase 3.2: Observabilidad, Correlation-ID y GlobalExceptionFilter', () => {
  let telemetria: TelemetriaHttpService;
  let filter: GlobalExceptionFilter;

  const crearHostMock = (reqOverrides: any = {}) => {
    const headersRespuesta: Record<string, string> = {};
    let statusEnviado = 0;
    let bodyEnviado: any = null;

    const req: any = {
      method: 'POST',
      url: '/api/v3/academico/titulacion/iniciar',
      originalUrl: '/api/v3/academico/titulacion/iniciar',
      correlationId: 'SIGAH-TEST99',
      ...reqOverrides,
    };

    const res: any = {
      setHeader: vi.fn((k: string, v: string) => {
        headersRespuesta[k] = v;
      }),
      getHeader: vi.fn((k: string) => headersRespuesta[k]),
      status: vi.fn((code: number) => {
        statusEnviado = code;
        return res;
      }),
      json: vi.fn((payload: any) => {
        bodyEnviado = payload;
        return res;
      }),
    };

    const host: any = {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
      }),
    };

    return {
      host,
      res,
      getResultado: () => ({ statusEnviado, bodyEnviado, headersRespuesta }),
    };
  };

  beforeEach(() => {
    telemetria = new TelemetriaHttpService();
    filter = new GlobalExceptionFilter(telemetria);
  });

  it('1. Genera y propaga X-Correlation-ID en CorrelationIdMiddleware', () => {
    const mw = new CorrelationIdMiddleware();
    const req: any = { headers: {} };
    const setHeader = vi.fn();
    const res: any = { setHeader };
    const next = vi.fn();

    mw.use(req, res, next);

    expect(req.correlationId).toMatch(/^SIGAH-[A-F0-9]{8}$/);
    expect(setHeader).toHaveBeenCalledWith('X-Correlation-ID', req.correlationId);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('2. Sanitiza CURPs, UUIDs y hashes SHA-256 al normalizar rutas y clasifica por módulo', () => {
    const rutaCurp = telemetria.normalizarRutaSinPii(
      '/api/v3/academico/interoperabilidad/validar/REGC040514HDGYNR01?ref=123',
    );
    expect(rutaCurp).toBe('/api/v3/academico/interoperabilidad/validar/:curp');
    expect(telemetria.clasificarDominio(rutaCurp)).toBe('INTEROPERABILIDAD_B2B');

    const rutaQr = telemetria.normalizarRutaSinPii(
      '/api/v3/publico/verificar/ACTA-01/' + 'A'.repeat(64),
    );
    expect(rutaQr).toBe('/api/v3/publico/verificar/ACTA-01/:hash64');
    expect(telemetria.clasificarDominio(rutaQr)).toBe('FE_PUBLICA_QR');
  });

  it('3. Conserva intactos los campos personalizados de HttpException (compatibilidad Fe Pública)', () => {
    const { host, getResultado } = crearHostMock({
      method: 'GET',
      originalUrl: '/api/v3/publico/verificar/ACTA-01/' + 'A'.repeat(64),
    });

    const ex = new ConflictException({
      codigo: 'DOCUMENTO_REVOCADO',
      motivoRevocacion: 'Sustituido por corrección de cifras.',
      mensaje: 'Documento revocado.',
    });

    filter.catch(ex, host);
    const { statusEnviado, bodyEnviado } = getResultado();

    expect(statusEnviado).toBe(HttpStatus.CONFLICT);
    expect(bodyEnviado.codigo).toBe('DOCUMENTO_REVOCADO');
    expect(bodyEnviado.motivoRevocacion).toBe('Sustituido por corrección de cifras.');
    expect(bodyEnviado.correlationId).toBe('SIGAH-TEST99');
  });

  it('4. Mapea error PostgreSQL 23505 a 409 Conflict sin exponer sentencias SQL ni tablas', () => {
    const { host, getResultado } = crearHostMock();

    const pgErr = new QueryFailedError(
      'INSERT INTO "identidad"."usuario" ...',
      ['secret@itd.edu.mx'],
      Object.assign(new Error('duplicate key value violates unique constraint'), {
        code: '23505',
      }),
    );

    filter.catch(pgErr, host);
    const { statusEnviado, bodyEnviado } = getResultado();

    expect(statusEnviado).toBe(HttpStatus.CONFLICT);
    expect(bodyEnviado.codigo).toBe('REGISTRO_DUPLICADO');
    expect(bodyEnviado.correlationId).toBe('SIGAH-TEST99');
    expect(JSON.stringify(bodyEnviado)).not.toContain('INSERT INTO');
    expect(JSON.stringify(bodyEnviado)).not.toContain('identidad');
  });

  it('5. Calcula diagnóstico global por módulo con latencia p95, tasa de éxito e incidentes lentos', () => {
    telemetria.registrarPeticion({
      correlationId: 'CID-1',
      metodo: 'GET',
      urlOriginal: '/api/v3/academico/titulacion/tramites',
      statusCode: 200,
      duracionMs: 45,
      umbralLentoMs: 800,
    });
    telemetria.registrarPeticion({
      correlationId: 'CID-2',
      metodo: 'POST',
      urlOriginal: '/api/v3/admin/comunicados',
      statusCode: 201,
      duracionMs: 1250,
      umbralLentoMs: 800,
    });
    telemetria.registrarPeticion({
      correlationId: 'CID-3',
      metodo: 'GET',
      urlOriginal: '/api/v3/soporte/admin/tickets',
      statusCode: 500,
      duracionMs: 120,
      umbralLentoMs: 800,
      mensajeError: 'Fallo simulado',
    });

    const diag = telemetria.obtenerDiagnosticoGlobal(800);

    expect(diag.resumenEjecutivo.totalPeticionesMonitoreadas).toBe(3);
    expect(diag.resumenEjecutivo.erroresServidor5xx).toBe(1);
    expect(diag.resumenEjecutivo.peticionesLentasDetectadas).toBe(1);
    expect(diag.incidentesYLentitudRecientes).toHaveLength(2);

    const modSoporte = diag.diagnosticoPorModulo.find(m => m.dominio === 'SOPORTE');
    expect(modSoporte?.estadoSalud).toBe('CRITICO');

    const modAdmin = diag.diagnosticoPorModulo.find(m => m.dominio === 'GOBERNANZA_ADMIN');
    expect(modAdmin?.estadoSalud).toBe('DEGRADADO');

    const modTit = diag.diagnosticoPorModulo.find(m => m.dominio === 'TITULACION');
    expect(modTit?.estadoSalud).toBe('OPTIMO');
  });
});