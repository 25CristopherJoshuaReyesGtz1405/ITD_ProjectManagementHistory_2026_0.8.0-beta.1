import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from './../ConfiguracionesActivas/AmbienteTrabajo/enviroments';

export type EstadoSaludNivel = 'OPTIMO' | 'DEGRADADO' | 'CRITICO';

export interface AlertaPreventivaInfraUi {
  severidad: 'ADVERTENCIA' | 'CRITICA';
  subsistema: string;
  mensaje: string;
  accionRecomendada: string;
}

export interface TableroDmaicUi {
  generadoEn: string;
  ventanaDias: number;
  metaInstitucionalAcervo: number;
  calidadSixSigma: {
    firstPassYieldHttpPct: number;
    integridadBovedaPct: number;
    dataQualityScorePct: number;
    nivelSigmaEstimado: number;
    dpmoEstimado: number;
  };
  flujoTitulacion: {
    totalTramitesActivos: number;
    totalFinalizados: number;
    cycleTimePromedioDias: number | null;
    cycleTimeMedianaDias: number | null;
    cycleTimeP95Dias: number | null;
    distribucionPorEtapa: Array<{ etapa: string; cantidad: number }>;
  };
  soporteOperativo: {
    ticketsAbiertos: number;
    ticketsResueltos: number;
    mttrPromedioHoras: number | null;
    cumplimientoSla24hPct: number | null;
  };
  ritmoDigitalizacion: {
    totalExpedientesAcervo: number;
    avanceMetaPorcentaje: number;
    expedientesUltimos30Dias: number;
    pdfsUltimos30Dias: number;
    ritmoDiarioExpedientes: number;
    diasEstimadosParaMeta: number | null;
  };
  dataQuality: {
    totalExpedientesActivos: number;
    scoreGlobalPct: number;
    clasificacion: 'CLASE_MUNDIAL' | 'ESTABLE' | 'ATENCION' | 'CRITICO';
    dimensiones: {
      identidadValidaPct: number;
      ubicacionTopograficaPct: number;
      respaldoDigitalSelladoPct: number;
      metadatosBaseCompletosPct: number;
    };
    saneamientoRapido: Array<{
      idExpediente: string;
      numControl: string;
      titular: string;
      carrera: string;
      brechas: string[];
      scoreIndividualPct: number;
    }>;
  };
  ultimaReconciliacionBoveda: {
    ejecutadoEn: string;
    duracionMs: number;
    totalArchivosActivosBd: number;
    muestraAuditada: number;
    integros: number;
    pendientesSellado: number;
    corruptosHash: number;
    desaparecidosDisco: number;
    porcentajeIntegridad: number;
    veredicto: 'INTEGRO' | 'ATENCION' | 'CRITICO';
    hallazgos: Array<{
      numControl: string;
      nombreOriginal: string;
      estado: string;
      detalle: string;
    }>;
  } | null;
  circuitBreakers: Array<{
    canal: 'VERIFICAMEX_RENAPO' | 'SMTP_CORREO';
    estado: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
    fallosConsecutivos: number;
    umbralFallos: number;
    rechazosCircuitoAbierto: number;
    ultimoError: string | null;
  }>;
}

export interface ColaBullMqMetricasUi {
  nombre: string;
  waiting: number;
  active: number;
  completed: number;
  failedDlq: number;
  delayed: number;
}

export interface ModuloHttpDiagnosticoUi {
  dominio: string;
  estadoSalud: EstadoSaludNivel;
  totalPeticiones: number;
  tasaExitoPorcentaje: number;
  errores4xx: number;
  errores5xx: number;
  peticionesLentas: number;
  latenciaPromedioMs: number;
  latenciaP95Ms: number;
  latenciaMaximaMs: number;
  ultimoEvento: string;
}

export interface IncidenteHttpUi {
  correlationId: string;
  metodo: string;
  rutaNormalizada: string;
  dominio: string;
  statusCode: number;
  duracionMs: number;
  esLenta: boolean;
  timestamp: string;
  mensajeError?: string;
}

export interface SaludCompletaAdminData {
  estadoGlobal: EstadoSaludNivel;
  generadoEn: string;
  desdeCache: boolean;
  alertasPreventivas: AlertaPreventivaInfraUi[];
  infraestructura: {
    node: {
      nodeVersion: string;
      uptimeSegundos: number;
      memoria: {
        rssMb: number;
        heapUsedMb: number;
        heapTotalMb: number;
        heapLimitMb: number;
        heapUsoPorcentaje: number;
        externalMb: number;
        arrayBuffersMb: number;
      };
      eventLoop: {
        lagPromedioMs: number;
        lagP99Ms: number;
      };
      cpu: {
        nucleos: number;
        loadAvg1m: number;
        loadAvg5m: number;
        loadAvg15m: number;
      };
    };
    disco: {
      disponible: boolean;
      rutaMonitoreada: string;
      espacioTotalGb: number | null;
      espacioLibreGb: number | null;
      porcentajeUso: number | null;
    };
    postgresql: {
      estado: 'OPERATIVO' | 'CAIDO';
      latenciaPingMs: number;
      pool: {
        totalCount: number;
        idleCount: number;
        waitingCount: number;
      } | null;
      estadisticasBd: {
        conexionesActivas: number;
        maxConnections: number;
        consultasBloqueadas: number;
        tamanoMb: number;
        cacheHitRatioPct: number;
      } | null;
      detalleError?: string;
    };
    redisBullmq: {
      estado: 'OPERATIVO' | 'DEGRADADO' | 'OMITIDO_TEST';
      latenciaPingMs: number;
      memoriaUsadaMb: number | null;
      evictedKeys: number;
      colas: ColaBullMqMetricasUi[];
      detalleError?: string;
    };
    serviciosExternos: {
      firebaseAdminInicializado: boolean;
      smtpModo: 'ACTIVO_SMTP' | 'SIMULADO_SIN_SMTP';
    };
  };
  seguridadYProceso: {
    ventanaMinutos: number;
    rechazos401: number;
    bloqueos403: number;
    rateLimit429: number;
    rechazosWsAuth: number;
    unhandledRejections: number;
    uncaughtExceptions: number;
  };
  traficoHttp: {
    servidorActivoDesde: string;
    uptimeSegundos: number;
    umbralAlertaLentaMs: number;
    resumenEjecutivo: {
      totalPeticionesMonitoreadas: number;
      erroresServidor5xx: number;
      peticionesLentasDetectadas: number;
      latenciaGlobalP95Ms: number;
      firstPassYieldPorcentaje: number;
    };
    diagnosticoPorModulo: ModuloHttpDiagnosticoUi[];
    incidentesYLentitudRecientes: IncidenteHttpUi[];
  };
}

export interface JobFallidoDlqItem {
  idJob: string;
  nombre: string;
  intentosRealizados: number;
  motivoFallo: string;
  creadoEn: string | null;
  fallidoEn: string | null;
  resumenSeguro?: {
    destinatario?: string;
    tipoCorreo?: string;
    asunto?: string;
    expediente?: string;
  };
}

@Injectable({ providedIn: 'root' })
export class ObservabilidadAdminService {
  private readonly http = inject(HttpClient);
  private readonly BASE_URL = `${environment.apiUrl.replace(/\/$/, '')}/api/v3/admin/observabilidad`;

  obtenerSaludCompleta(forzarRefresco: boolean = false): Observable<SaludCompletaAdminData> {
    const params = forzarRefresco ? new HttpParams().set('refrescar', 'true') : undefined;
    return this.http
      .get<{ status: string; data: SaludCompletaAdminData }>(`${this.BASE_URL}/salud-completa`, {
        params,
      })
      .pipe(map(res => res.data));
  }

  listarFallidosDlq(nombreCola: string, limite: number = 30): Observable<JobFallidoDlqItem[]> {
    const params = new HttpParams().set('limite', String(limite));
    return this.http
      .get<{ status: string; total: number; data: JobFallidoDlqItem[] }>(
        `${this.BASE_URL}/colas/${encodeURIComponent(nombreCola)}/fallidos`,
        { params }
      )
      .pipe(map(res => res.data || []));
  }

  reencolarFallidosDlq(
    nombreCola: string,
    idJob?: string
  ): Observable<{ mensaje: string; data: { cola: string; reencolados: number; errores: string[] } }> {
    return this.http.post<{
      mensaje: string;
      data: { cola: string; reencolados: number; errores: string[] };
    }>(
      `${this.BASE_URL}/colas/${encodeURIComponent(nombreCola)}/reencolar-fallidos`,
      idJob ? { idJob } : {}
    );
  }

  descartarFallidoDlq(
    nombreCola: string,
    idJob: string
  ): Observable<{ status: string; data: { cola: string; idJob: string; eliminado: boolean } }> {
    return this.http.delete<{
      status: string;
      data: { cola: string; idJob: string; eliminado: boolean };
    }>(
      `${this.BASE_URL}/colas/${encodeURIComponent(nombreCola)}/fallidos/${encodeURIComponent(idJob)}`
    );
  }

  obtenerTableroDmaic(dias: number = 30): Observable<TableroDmaicUi> {
    const params = new HttpParams().set('dias', String(dias));
    return this.http
      .get<{ status: string; data: TableroDmaicUi }>(`${this.BASE_URL}/dmaic`, { params })
      .pipe(map((res) => res.data));
  }

  ejecutarReconciliacionBoveda(limiteMuestra: number = 150): Observable<TableroDmaicUi['ultimaReconciliacionBoveda']> {
    return this.http
      .post<{ status: string; data: TableroDmaicUi['ultimaReconciliacionBoveda'] }>(
        `${this.BASE_URL}/reconciliacion-boveda`,
        { limiteMuestra },
      )
      .pipe(map((res) => res.data));
  }

  reiniciarCircuitBreaker(canal: 'VERIFICAMEX_RENAPO' | 'SMTP_CORREO'): Observable<any> {
    return this.http.post(`${this.BASE_URL}/circuit-breakers/${canal}/reset`, {});
  }
}