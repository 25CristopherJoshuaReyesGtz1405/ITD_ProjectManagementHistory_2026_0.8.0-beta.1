import { Injectable } from '@nestjs/common';

export type DominioFuncionalSigah =
  | 'EXPEDIENTES'
  | 'TITULACION'
  | 'ARCHIVO_FISICO'
  | 'FE_PUBLICA_QR'
  | 'SOPORTE'
  | 'GOBERNANZA_ADMIN'
  | 'INTEROPERABILIDAD_B2B'
  | 'NOTIFICACIONES'
  | 'IDENTIDAD_AUTH'
  | 'OTROS';

export interface RegistroEventoHttp {
  correlationId: string;
  metodo: string;
  rutaNormalizada: string;
  dominio: DominioFuncionalSigah;
  statusCode: number;
  duracionMs: number;
  esLenta: boolean;
  timestamp: string;
  mensajeError?: string;
}

interface AcumuladorDominio {
  dominio: DominioFuncionalSigah;
  totalPeticiones: number;
  exitosas2xx3xx: number;
  erroresCliente4xx: number;
  erroresServidor5xx: number;
  peticionesLentas: number;
  latenciasRecientesMs: number[];
  maxLatenciaMs: number;
  ultimoEvento: string;
}

@Injectable()
export class TelemetriaHttpService {
  private readonly MAX_HISTORIAL_EVENTOS = 500;
  private readonly MAX_INCIDENTES = 50;
  private readonly MAX_MUESTRAS_DOMINIO = 200;

  private readonly fechaArranque = new Date();
  private readonly historialReciente: RegistroEventoHttp[] = [];
  private readonly incidentesRecientes: RegistroEventoHttp[] = [];
  private readonly metricasPorDominio = new Map<DominioFuncionalSigah, AcumuladorDominio>();

  private readonly seguridadEventos: Array<{ ts: number; status: number }> = [];
  private rechazosWsAuth = 0;
  private unhandledRejections = 0;
  private uncaughtExceptions = 0;
  private hooksProcesoRegistrados = false;

  registrarHooksProceso(): void {
    if (this.hooksProcesoRegistrados) return;
    this.hooksProcesoRegistrados = true;

    process.on('unhandledRejection', () => {
      this.unhandledRejections += 1;
    });
    process.on('uncaughtExceptionMonitor', () => {
      this.uncaughtExceptions += 1;
    });
  }

  registrarRechazoWsAuth(): void {
    this.rechazosWsAuth += 1;
  }

  obtenerResumenSeguridadYProceso() {
    const hace15Min = Date.now() - 15 * 60 * 1000;
    while (this.seguridadEventos.length > 0 && this.seguridadEventos[0].ts < hace15Min) {
      this.seguridadEventos.shift();
    }

    let rechazos401 = 0;
    let bloqueos403 = 0;
    let rateLimit429 = 0;

    for (const ev of this.seguridadEventos) {
      if (ev.status === 401) rechazos401 += 1;
      else if (ev.status === 403) bloqueos403 += 1;
      else if (ev.status === 429) rateLimit429 += 1;
    }

    return {
      ventanaMinutos: 15,
      rechazos401,
      bloqueos403,
      rateLimit429,
      rechazosWsAuth: this.rechazosWsAuth,
      unhandledRejections: this.unhandledRejections,
      uncaughtExceptions: this.uncaughtExceptions,
    };
  }

  /**
   * Sanitiza la ruta reemplazando UUIDs, CURPs (18 chars) y hashes largos por placeholders
   * para evitar fugas de PII en los tableros de diagnóstico y agrupar correctamente las rutas.
   */
  normalizarRutaSinPii(urlCruda: string): string {
    const sinQuery = (urlCruda || '/').split('?')[0];
    return sinQuery
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, ':uuid')
      .replace(/\b[A-F0-9]{64}\b/gi, ':hash64')
      .replace(/\b[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d\b/gi, ':curp')
      .replace(/\/\d{5,}/g, '/:id');
  }

  clasificarDominio(ruta: string): DominioFuncionalSigah {
    const r = (ruta || '').toLowerCase();

    // Controladores raíz de administración, observabilidad y FinOps (ej. /api/v3/admin/observabilidad/colas/...)
    if (
      r.includes('/observabilidad') ||
      /(^|\/api\/v\d+)\/admin(\/|$)/.test(r) ||
      r.includes('/gobernanza') ||
      r.includes('/finops')
    ) {
      return 'GOBERNANZA_ADMIN';
    }

    if (r.includes('/soporte')) return 'SOPORTE';
    if (r.includes('/titulacion')) return 'TITULACION';
    if (r.includes('/expediente')) return 'EXPEDIENTES';
    if (
      r.includes('/prestamo') ||
      r.includes('/archivo') ||
      r.includes('/digitalizacion')
    ) {
      return 'ARCHIVO_FISICO';
    }
    if (r.includes('/documentos-emitidos') || r.includes('/publico/verificar')) {
      return 'FE_PUBLICA_QR';
    }
    if (r.includes('/interoperabilidad')) return 'INTEROPERABILIDAD_B2B';
    if (r.includes('/notificacion')) return 'NOTIFICACIONES';
    if (r.includes('/auth') || r.includes('/identidad') || r.includes('/persona')) {
      return 'IDENTIDAD_AUTH';
    }
    return 'OTROS';
  }

  registrarPeticion(params: {
    correlationId: string;
    metodo: string;
    urlOriginal: string;
    statusCode: number;
    duracionMs: number;
    umbralLentoMs: number;
    mensajeError?: string;
  }): RegistroEventoHttp {
    const rutaNormalizada = this.normalizarRutaSinPii(params.urlOriginal);
    const dominio = this.clasificarDominio(rutaNormalizada);
    const esLenta = params.duracionMs >= params.umbralLentoMs;
    const timestamp = new Date().toISOString();

    const evento: RegistroEventoHttp = {
      correlationId: params.correlationId,
      metodo: params.metodo,
      rutaNormalizada,
      dominio,
      statusCode: params.statusCode,
      duracionMs: Math.round(params.duracionMs * 100) / 100,
      esLenta,
      timestamp,
      ...(params.mensajeError ? { mensajeError: params.mensajeError.slice(0, 220) } : {}),
    };

    // 1. Búfer circular global
    this.historialReciente.push(evento);
    if (this.historialReciente.length > this.MAX_HISTORIAL_EVENTOS) {
      this.historialReciente.shift();
    }

    // 2. Registro de incidentes (errores 5xx, 429 o peticiones lentas)
    if (params.statusCode >= 500 || params.statusCode === 429 || esLenta) {
      this.incidentesRecientes.unshift(evento);
      if (this.incidentesRecientes.length > this.MAX_INCIDENTES) {
        this.incidentesRecientes.pop();
      }
    }

    // 3. Acumulador por dominio funcional
    let acc = this.metricasPorDominio.get(dominio);
    if (!acc) {
      acc = {
        dominio,
        totalPeticiones: 0,
        exitosas2xx3xx: 0,
        erroresCliente4xx: 0,
        erroresServidor5xx: 0,
        peticionesLentas: 0,
        latenciasRecientesMs: [],
        maxLatenciaMs: 0,
        ultimoEvento: timestamp,
      };
      this.metricasPorDominio.set(dominio, acc);
    }

    acc.totalPeticiones += 1;
    if (params.statusCode < 400) acc.exitosas2xx3xx += 1;
    else if (params.statusCode < 500) acc.erroresCliente4xx += 1;
    else acc.erroresServidor5xx += 1;

    if (esLenta) acc.peticionesLentas += 1;
    if (evento.duracionMs > acc.maxLatenciaMs) acc.maxLatenciaMs = evento.duracionMs;
    acc.ultimoEvento = timestamp;

    acc.latenciasRecientesMs.push(evento.duracionMs);
    if (acc.latenciasRecientesMs.length > this.MAX_MUESTRAS_DOMINIO) {
      acc.latenciasRecientesMs.shift();
    }

    if (
      params.statusCode === 401 ||
      params.statusCode === 403 ||
      params.statusCode === 429
    ) {
      this.seguridadEventos.push({ ts: Date.now(), status: params.statusCode });
    }

    return evento;
  }

  private calcularPercentil(valores: number[], p: number): number {
    if (valores.length === 0) return 0;
    const ordenados = [...valores].sort((a, b) => a - b);
    const idx = Math.min(
      ordenados.length - 1,
      Math.max(0, Math.ceil((p / 100) * ordenados.length) - 1),
    );
    return Math.round(ordenados[idx] * 100) / 100;
  }

  obtenerDiagnosticoGlobal(umbralLentoMs: number = 800) {
    const dominios = Array.from(this.metricasPorDominio.values()).map(acc => {
      const promedioMs =
        acc.latenciasRecientesMs.length > 0
          ? Math.round(
              (acc.latenciasRecientesMs.reduce((a, b) => a + b, 0) /
                acc.latenciasRecientesMs.length) *
                100,
            ) / 100
          : 0;
      const p95Ms = this.calcularPercentil(acc.latenciasRecientesMs, 95);
      const tasaExitoPorcentaje =
        acc.totalPeticiones > 0
          ? Math.round((acc.exitosas2xx3xx / acc.totalPeticiones) * 10000) / 100
          : 100;

      const estadoSalud: 'OPTIMO' | 'DEGRADADO' | 'CRITICO' =
        acc.erroresServidor5xx > 0 || p95Ms >= umbralLentoMs * 2
          ? 'CRITICO'
          : acc.peticionesLentas > 0 || p95Ms >= umbralLentoMs
            ? 'DEGRADADO'
            : 'OPTIMO';

      return {
        dominio: acc.dominio,
        estadoSalud,
        totalPeticiones: acc.totalPeticiones,
        tasaExitoPorcentaje,
        errores4xx: acc.erroresCliente4xx,
        errores5xx: acc.erroresServidor5xx,
        peticionesLentas: acc.peticionesLentas,
        latenciaPromedioMs: promedioMs,
        latenciaP95Ms: p95Ms,
        latenciaMaximaMs: acc.maxLatenciaMs,
        ultimoEvento: acc.ultimoEvento,
      };
    });

    const totalGlobal = dominios.reduce((s, d) => s + d.totalPeticiones, 0);
    const errores5xxGlobal = dominios.reduce((s, d) => s + d.errores5xx, 0);
    const lentasGlobal = dominios.reduce((s, d) => s + d.peticionesLentas, 0);
    const todasLatencias = this.historialReciente.map(e => e.duracionMs);

    return {
      servidorActivoDesde: this.fechaArranque.toISOString(),
      uptimeSegundos: Math.floor(process.uptime()),
      umbralAlertaLentaMs: umbralLentoMs,
      resumenEjecutivo: {
        totalPeticionesMonitoreadas: totalGlobal,
        erroresServidor5xx: errores5xxGlobal,
        peticionesLentasDetectadas: lentasGlobal,
        latenciaGlobalP95Ms: this.calcularPercentil(todasLatencias, 95),
        firstPassYieldPorcentaje:
          totalGlobal > 0
            ? Math.round(((totalGlobal - errores5xxGlobal) / totalGlobal) * 10000) / 100
            : 100,
      },
      diagnosticoPorModulo: dominios.sort((a, b) => b.totalPeticiones - a.totalPeticiones),
      incidentesYLentitudRecientes: this.incidentesRecientes.slice(0, 20),
    };
  }
}