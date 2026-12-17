import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import {
  ColaBullMqMetricasUi,
  IncidenteHttpUi,
  JobFallidoDlqItem,
  ModuloHttpDiagnosticoUi,
  ObservabilidadAdminService,
  SaludCompletaAdminData,
  TableroDmaicUi,
} from '../../../../ServiciosActivos/observabilidad-admin.service';
import { ConectividadService } from '../../../../ServiciosActivos/conectividad.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { Router } from '@angular/router';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

export type EstacionSaludInfra =
  | 'SENSORES_INFRAESTRUCTURA'
  | 'COLAS_BULLMQ_DLQ'
  | 'TELEMETRIA_HTTP_Y_SEGURIDAD'
  | 'CALIDAD_DMAIC_Y_BOVEDA';

export interface NodoSensorInfraCard {
  idNodo: string;
  codigo: string;
  titulo: string;
  subtitulo: string;
  metricaPrincipal: string;
  porcentajeSalud: number;
  estadoEtiqueta: string;
  esSaludable: boolean;
  icono: string;
  tonoColor: 'tone-guinda' | 'tone-gold' | 'tone-blue' | 'tone-green';
  detalleInferior: string;
  metricasDetalle: Array<{ etiqueta: string; valor: string; alerta?: 'ok' | 'alerta' | 'critico' }>;
}

export interface SegmentoDonutSre {
  etiqueta: string;
  cantidad: number;
  unidad: string;
  porcentaje: number;
  colorHex: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

export interface BarraCapacidadSre {
  etiqueta: string;
  valorTexto: string;
  porcentajeVisual: number;
  umbralTexto: string;
  estado: 'ok' | 'alerta' | 'critico';
  icono: string;
}

@Component({
  selector: 'app-panel-salud-infraestructura-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, TarjetaStadistic],
  templateUrl: './panel-salud-infraestructura-admin.html',
  styleUrl: './panel-salud-infraestructura-admin.scss',
  providers: [DatePipe],
})
export class PanelSaludInfraestructuraAdmin implements OnInit {
  private readonly obsService = inject(ObservabilidadAdminService);
  private readonly conectividad = inject(ConectividadService);
  private readonly impresionService = inject(ImpresionService);
  private readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly CIRCUNFERENCIA_RADIAL = 232.5; // r=37 (idéntico a Torre Soporte)
  private readonly CIRCUNFERENCIA_DONUT = 2 * Math.PI * 58; // r=58

  public readonly today: Date = new Date();
  public readonly salud = signal<SaludCompletaAdminData | null>(null);
  public readonly cargando = signal<boolean>(true);
  public readonly refrescando = signal<boolean>(false);
  public readonly imprimiendoPdf = signal<boolean>(false);
  public readonly autoRefrescoActivo = signal<boolean>(true);
  public readonly errorCarga = signal<string | null>(null);

  // Navegación de estaciones y animaciones de transición (igual que Torre Soporte)
  public readonly estacionActiva = signal<EstacionSaludInfra>('SENSORES_INFRAESTRUCTURA');
  public readonly animandoCambioEstacion = signal<boolean>(false);
  public readonly terminoBusqueda = signal<string>('');

  // Contadores animados para las 4 Tarjetas KPI superiores
  public readonly kpisAnimados = signal({
    indiceSaludPct: 0,
    cacheHitPgPct: 0,
    jobsCompletadosTotal: 0,
    firstPassYieldPct: 100,
  });

  // Inspector de Dead-Letter Queue (DLQ)
  public readonly colaInspeccionada = signal<string | null>(null);
  public readonly cargandoDlq = signal<boolean>(false);
  public readonly jobsDlq = signal<JobFallidoDlqItem[]>([]);
  public readonly accionDlqEnCurso = signal<string | null>(null);
  public readonly confirmandoDescarteId = signal<string | null>(null);
  public readonly cidCopiado = signal<string | null>(null);

  public readonly tableroDmaic = signal<TableroDmaicUi | null>(null);
  public readonly reconciliandoBoveda = signal<boolean>(false);
  public readonly imprimiendoDmaicPdf = signal<boolean>(false);

  // Hover interactivo para las 2 gráficas de anillo SVG
  public readonly segmentoMemoriaHover = signal<SegmentoDonutSre | null>(null);
  public readonly segmentoOperacionHover = signal<SegmentoDonutSre | null>(null);

  private timersAnimacion: ReturnType<typeof setInterval>[] = [];

  private readonly router = inject(Router);
  protected readonly Math = Math;

  get nombreResponsableJefatura(): string {
    return (
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto ||
      'Administrador del Sistema • Jefatura ITD'
    );
  }

  // ==========================================================================
  // SEÑALES COMPUTADAS: KPIs, NODOS RADIALES, GRÁFICAS Y FILTROS
  // ==========================================================================
  public readonly totalJobsDlq = computed<number>(() => {
    const colas = this.salud()?.infraestructura.redisBullmq.colas || [];
    return colas.reduce((acc, c) => acc + (c.failedDlq || 0), 0);
  });

  public readonly totalJobsCompletados = computed<number>(() => {
    const colas = this.salud()?.infraestructura.redisBullmq.colas || [];
    return colas.reduce((acc, c) => acc + (c.completed || 0), 0);
  });

  public readonly totalEventosSeguridad = computed<number>(() => {
    const seg = this.salud()?.seguridadYProceso;
    if (!seg) return 0;
    return seg.rechazos401 + seg.bloqueos403 + seg.rateLimit429 + seg.rechazosWsAuth;
  });

  public readonly indiceSaludGlobalPct = computed<number>(() => {
    const s = this.salud();
    if (!s) return 0;
    let score = 100;
    if (s.infraestructura.postgresql.estado !== 'OPERATIVO') score -= 40;
    if ((s.infraestructura.postgresql.pool?.waitingCount ?? 0) > 0) score -= 12;
    if ((s.infraestructura.postgresql.estadisticasBd?.consultasBloqueadas ?? 0) > 0) score -= 10;
    if (s.infraestructura.redisBullmq.estado === 'DEGRADADO') score -= 15;
    if (this.totalJobsDlq() > 0) score -= Math.min(18, this.totalJobsDlq() * 5);
    if (s.infraestructura.node.memoria.heapUsoPorcentaje >= 75) score -= 12;
    if (s.infraestructura.node.eventLoop.lagP99Ms >= 50) score -= 10;
    if ((s.infraestructura.disco.porcentajeUso ?? 0) >= 80) score -= 10;
    if (s.traficoHttp.resumenEjecutivo.erroresServidor5xx > 0) score -= 10;
    return Math.max(0, Math.min(100, Math.round(score)));
  });

  public readonly uptimeFormateado = computed<string>(() => {
    const segs = this.salud()?.infraestructura.node.uptimeSegundos ?? 0;
    const dias = Math.floor(segs / 86400);
    const horas = Math.floor((segs % 86400) / 3600);
    const mins = Math.floor((segs % 3600) / 60);
    if (dias > 0) return `${dias}d ${horas}h ${mins}m`;
    if (horas > 0) return `${horas}h ${mins}m`;
    return `${mins}m ${segs % 60}s`;
  });

  // 4 Nodos estilo Tarjeta Radial + Glass Overlay (idénticos a Torre Soporte)
  public readonly nodosSensores = computed<NodoSensorInfraCard[]>(() => {
    const s = this.salud();
    if (!s) return [];

    const pg = s.infraestructura.postgresql;
    const node = s.infraestructura.node;
    const disco = s.infraestructura.disco;
    const redis = s.infraestructura.redisBullmq;
    const ext = s.infraestructura.serviciosExternos;
    const seg = s.seguridadYProceso;

    const cacheHit = Math.round(pg.estadisticasBd?.cacheHitRatioPct ?? 100);
    const saludHeap = Math.max(5, Math.round(100 - node.memoria.heapUsoPorcentaje));
    const saludDisco = Math.max(5, Math.round(100 - (disco.porcentajeUso ?? 0)));
    const excNoAtrapadas = seg.unhandledRejections + seg.uncaughtExceptions;
    const saludSeg = Math.max(
      15,
      100 - Math.min(60, this.totalEventosSeguridad() * 2) - excNoAtrapadas * 20
    );

    return [
      {
        idNodo: 'pg',
        codigo: 'POSTGRESQL',
        titulo: 'Motor PostgreSQL y Pool',
        subtitulo: `Ping ${pg.latenciaPingMs} ms • ${pg.estadisticasBd?.tamanoMb ?? '—'} MB`,
        metricaPrincipal: `${cacheHit}% Hit`,
        porcentajeSalud: pg.estado === 'OPERATIVO' ? cacheHit : 10,
        estadoEtiqueta:
          pg.estado === 'OPERATIVO' ? 'Base de Datos Operativa' : 'Sin Conexión a BD',
        esSaludable: pg.estado === 'OPERATIVO' && (pg.pool?.waitingCount ?? 0) === 0,
        icono: 'bi-database-fill-check',
        tonoColor: 'tone-blue',
        detalleInferior: `Pool espera: ${pg.pool?.waitingCount ?? 0}/${pg.pool?.totalCount ?? 0} • Locks: ${pg.estadisticasBd?.consultasBloqueadas ?? 0}`,
        metricasDetalle: [
          { etiqueta: 'Latencia Ping', valor: `${pg.latenciaPingMs} ms` },
          {
            etiqueta: 'Cache Hit Ratio',
            valor: `${pg.estadisticasBd?.cacheHitRatioPct ?? '—'}%`,
            alerta: (pg.estadisticasBd?.cacheHitRatioPct ?? 100) >= 95 ? 'ok' : 'alerta',
          },
          {
            etiqueta: 'Conexiones Activas',
            valor: `${pg.estadisticasBd?.conexionesActivas ?? 0} / ${pg.estadisticasBd?.maxConnections ?? 100}`,
          },
          {
            etiqueta: 'Bloqueos SQL',
            valor: String(pg.estadisticasBd?.consultasBloqueadas ?? 0),
            alerta: (pg.estadisticasBd?.consultasBloqueadas ?? 0) > 0 ? 'alerta' : 'ok',
          },
        ],
      },
      {
        idNodo: 'node',
        codigo: `NODE ${node.nodeVersion}`,
        titulo: 'Runtime V8 y Event Loop',
        subtitulo: `RSS ${node.memoria.rssMb} MB • ${node.cpu.nucleos} vCPU`,
        metricaPrincipal: `${node.memoria.heapUsoPorcentaje}% Heap`,
        porcentajeSalud: saludHeap,
        estadoEtiqueta:
          node.eventLoop.lagP99Ms < 50 ? 'Hilo Principal Fluido' : 'Event Loop Con Carga',
        esSaludable: node.memoria.heapUsoPorcentaje < 75 && node.eventLoop.lagP99Ms < 50,
        icono: 'bi-cpu-fill',
        tonoColor: 'tone-green',
        detalleInferior: `Event Loop p99: ${node.eventLoop.lagP99Ms} ms • PDF Buf: ${node.memoria.arrayBuffersMb} MB`,
        metricasDetalle: [
          { etiqueta: 'Heap Usado / Tope', valor: `${node.memoria.heapUsedMb} / ${node.memoria.heapLimitMb} MB` },
          { etiqueta: 'Buffers PDF (ArrayBuf)', valor: `${node.memoria.arrayBuffersMb} MB` },
          {
            etiqueta: 'Event Loop p99',
            valor: `${node.eventLoop.lagP99Ms} ms`,
            alerta:
              node.eventLoop.lagP99Ms >= 150
                ? 'critico'
                : node.eventLoop.lagP99Ms >= 50
                  ? 'alerta'
                  : 'ok',
          },
          { etiqueta: 'CPU Load (1m / 5m)', valor: `${node.cpu.loadAvg1m} / ${node.cpu.loadAvg5m}` },
        ],
      },
      {
        idNodo: 'boveda',
        codigo: 'BÓVEDA & ENLACES',
        titulo: 'Almacenamiento, IAM y SMTP',
        subtitulo: `${disco.espacioLibreGb ?? '—'} GB libres de ${disco.espacioTotalGb ?? '—'} GB`,
        metricaPrincipal: `${disco.porcentajeUso ?? 0}% Disco`,
        porcentajeSalud: saludDisco,
        estadoEtiqueta:
          ext.firebaseAdminInicializado && redis.estado === 'OPERATIVO'
            ? 'Enlaces Activos 100%'
            : 'Revisar Conectividad',
        esSaludable: (disco.porcentajeUso ?? 0) < 80 && ext.firebaseAdminInicializado,
        icono: 'bi-hdd-rack-fill',
        tonoColor: 'tone-guinda',
        detalleInferior: `Firebase: ${ext.firebaseAdminInicializado ? 'OK' : 'OFF'} • ${ext.smtpModo === 'ACTIVO_SMTP' ? 'SMTP Activo' : 'Simulado'}`,
        metricasDetalle: [
          { etiqueta: 'Volumen Monitoreado', valor: disco.rutaMonitoreada },
          {
            etiqueta: 'Firebase Zero-Trust',
            valor: ext.firebaseAdminInicializado ? 'Activo' : 'Inactivo',
            alerta: ext.firebaseAdminInicializado ? 'ok' : 'critico',
          },
          {
            etiqueta: 'Motor SMTP',
            valor: ext.smtpModo === 'ACTIVO_SMTP' ? 'Productivo' : 'Simulado',
          },
          {
            etiqueta: 'Redis Ping / RAM',
            valor: `${redis.latenciaPingMs} ms • ${redis.memoriaUsadaMb ?? '—'} MB`,
            alerta: redis.estado === 'OPERATIVO' ? 'ok' : 'alerta',
          },
        ],
      },
      {
        idNodo: 'seguridad',
        codigo: 'ZERO-TRUST',
        titulo: 'Perímetro y Estabilidad',
        subtitulo: `Ventana móvil de ${seg.ventanaMinutos} minutos`,
        metricaPrincipal: `${this.totalEventosSeguridad()} Ev.`,
        porcentajeSalud: saludSeg,
        estadoEtiqueta:
          excNoAtrapadas === 0 ? 'Proceso Sin Excepciones' : `${excNoAtrapadas} Fallo(s) JS`,
        esSaludable: excNoAtrapadas === 0 && seg.rateLimit429 < 10,
        icono: 'bi-shield-lock-fill',
        tonoColor: 'tone-gold',
        detalleInferior: `401: ${seg.rechazos401} • 403: ${seg.bloqueos403} • 429: ${seg.rateLimit429} • WS: ${seg.rechazosWsAuth}`,
        metricasDetalle: [
          { etiqueta: 'Rechazos Auth (401)', valor: String(seg.rechazos401) },
          { etiqueta: 'Bloqueos CORS/Rol (403)', valor: String(seg.bloqueos403) },
          {
            etiqueta: 'Rate Limit (429)',
            valor: String(seg.rateLimit429),
            alerta: seg.rateLimit429 > 0 ? 'alerta' : 'ok',
          },
          {
            etiqueta: 'Excepciones JS',
            valor: String(excNoAtrapadas),
            alerta: excNoAtrapadas > 0 ? 'critico' : 'ok',
          },
        ],
      },
    ];
  });

  // Gráfica 1 (Estación 1): Barras comparativas de capacidad y saturación
  public readonly barrasCapacidad = computed<BarraCapacidadSre[]>(() => {
    const s = this.salud();
    if (!s) return [];

    const heapPct = s.infraestructura.node.memoria.heapUsoPorcentaje;
    const discoPct = s.infraestructura.disco.porcentajeUso ?? 0;
    const cachePct = s.infraestructura.postgresql.estadisticasBd?.cacheHitRatioPct ?? 100;
    const fpyPct = s.traficoHttp.resumenEjecutivo.firstPassYieldPorcentaje;
    const lagP99 = s.infraestructura.node.eventLoop.lagP99Ms;
    const lagPctVisual = Math.min(100, Math.round((lagP99 / 150) * 100));

    return [
      {
        etiqueta: 'Uso de Memoria Heap V8',
        valorTexto: `${heapPct}% (${s.infraestructura.node.memoria.heapUsedMb} MB)`,
        porcentajeVisual: Math.max(3, heapPct),
        umbralTexto: 'Umbral alerta: 75%',
        estado: heapPct >= 88 ? 'critico' : heapPct >= 75 ? 'alerta' : 'ok',
        icono: 'bi-memory',
      },
      {
        etiqueta: 'Ocupación de Disco Bóveda',
        valorTexto: `${discoPct}% (${s.infraestructura.disco.espacioLibreGb ?? '—'} GB libres)`,
        porcentajeVisual: Math.max(3, discoPct),
        umbralTexto: 'Umbral alerta: 80%',
        estado: discoPct >= 92 ? 'critico' : discoPct >= 80 ? 'alerta' : 'ok',
        icono: 'bi-hdd-fill',
      },
      {
        etiqueta: 'Eficiencia Caché PostgreSQL',
        valorTexto: `${cachePct}% Cache Hit`,
        porcentajeVisual: cachePct,
        umbralTexto: 'Meta institucional: ≥ 95%',
        estado: cachePct < 90 ? 'critico' : cachePct < 95 ? 'alerta' : 'ok',
        icono: 'bi-database-check',
      },
      {
        etiqueta: 'Calidad HTTP First Pass Yield',
        valorTexto: `${fpyPct}% sin errores 5xx`,
        porcentajeVisual: fpyPct,
        umbralTexto: 'Meta Lean Six Sigma: ≥ 99%',
        estado: fpyPct < 95 ? 'critico' : fpyPct < 99 ? 'alerta' : 'ok',
        icono: 'bi-award-fill',
      },
      {
        etiqueta: 'Carga del Event Loop (p99)',
        valorTexto: `${lagP99} ms`,
        porcentajeVisual: Math.max(4, lagPctVisual),
        umbralTexto: 'Tope saludable: < 50 ms',
        estado: lagP99 >= 150 ? 'critico' : lagP99 >= 50 ? 'alerta' : 'ok',
        icono: 'bi-activity',
      },
    ];
  });

  // Gráfica 2 (Columna Derecha - Donut SVG #1): Distribución de Memoria RSS Node.js
  public readonly segmentosDonutMemoria = computed<SegmentoDonutSre[]>(() => {
    const mem = this.salud()?.infraestructura.node.memoria;
    if (!mem) return [];

    const heapUsado = Math.max(0.1, Number(mem.heapUsedMb.toFixed(2)));
    const buffersNativos = Math.max(
      0.1,
      Number((mem.externalMb + mem.arrayBuffersMb).toFixed(2))
    );
    const sobrecargaSistema = Math.max(
      0.1,
      Number(Math.max(1, mem.rssMb - heapUsado - buffersNativos).toFixed(2))
    );

    const datos = [
      { etiqueta: 'Heap V8 Activo', cantidad: heapUsado, colorHex: '#5a121c' },
      { etiqueta: 'Sistema / Stack RSS', cantidad: sobrecargaSistema, colorHex: '#2563eb' },
      { etiqueta: 'Buffers PDF y C++', cantidad: buffersNativos, colorHex: '#c5a059' },
    ];

    return this.construirSegmentosDonut(datos, 'MB');
  });

  // Gráfica 3 (Columna Derecha - Donut SVG #2): Salud Global de Trabajos BullMQ
  public readonly segmentosDonutColas = computed<SegmentoDonutSre[]>(() => {
    const colas = this.salud()?.infraestructura.redisBullmq.colas || [];
    const ok = colas.reduce((a, c) => a + c.completed, 0);
    const enCurso = colas.reduce((a, c) => a + c.waiting + c.active + c.delayed, 0);
    const dlq = colas.reduce((a, c) => a + c.failedDlq, 0);

    // Si todavía no hay trabajos ejecutados, representa la disponibilidad al 100% en verde
    const datos =
      ok + enCurso + dlq === 0
        ? [{ etiqueta: 'Colas Listas (Sin Pendientes)', cantidad: 1, colorHex: '#059669' }]
        : [
            { etiqueta: 'Completados OK', cantidad: ok, colorHex: '#059669' },
            { etiqueta: 'En Espera / Activos', cantidad: enCurso, colorHex: '#2563eb' },
            { etiqueta: 'Fallidos en DLQ', cantidad: dlq, colorHex: '#ef4444' },
          ].filter(d => d.cantidad > 0);

    return this.construirSegmentosDonut(datos, 'Jobs');
  });

  // Filtros reactivos por término de búsqueda
  public readonly colasFiltradas = computed<ColaBullMqMetricasUi[]>(() => {
    const lista = this.salud()?.infraestructura.redisBullmq.colas || [];
    const q = this.terminoBusqueda().trim().toLowerCase();
    if (!q) return lista;
    return lista.filter(c => c.nombre.toLowerCase().includes(q));
  });

  public readonly modulosFiltrados = computed<ModuloHttpDiagnosticoUi[]>(() => {
    const lista = this.salud()?.traficoHttp.diagnosticoPorModulo || [];
    const q = this.terminoBusqueda().trim().toLowerCase();
    if (!q) return lista;
    return lista.filter(
      m =>
        m.dominio.toLowerCase().includes(q) ||
        this.formatearEtiquetaModulo(m.dominio).toLowerCase().includes(q)
    );
  });

  public readonly incidentesFiltrados = computed<IncidenteHttpUi[]>(() => {
    const lista = this.salud()?.traficoHttp.incidentesYLentitudRecientes || [];
    const q = this.terminoBusqueda().trim().toLowerCase();
    if (!q) return lista.slice(0, 10);
    return lista
      .filter(
        inc =>
          inc.correlationId.toLowerCase().includes(q) ||
          inc.rutaNormalizada.toLowerCase().includes(q) ||
          inc.dominio.toLowerCase().includes(q)
      )
      .slice(0, 10);
  });

  // ==========================================================================
  // CICLO DE VIDA Y CARGA DE TELEMETRÍA
  // ==========================================================================
  ngOnInit(): void {
    this.cargarDiagnostico(false);
    this.cargarTableroDmaic();

    // Auto-refresco cada 30s solo si la pestaña está visible y hay enlace activo
    interval(30_000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const visible =
          typeof document === 'undefined' || document.visibilityState === 'visible';
        if (this.autoRefrescoActivo() && visible && this.conectividad.puedeOperar()) {
          this.cargarDiagnostico(false, true);
        }
      });

    // Sincronización automática al volver el enlace tras un reinicio de Docker
    this.conectividad.reconexion$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.cargarDiagnostico(true, true);
      });

    this.destroyRef.onDestroy(() => {
      this.timersAnimacion.forEach(t => clearInterval(t));
    });
  }

  cargarDiagnostico(forzarRefresco: boolean = false, silencioso: boolean = false): void {
    if (!silencioso) {
      if (this.salud()) this.refrescando.set(true);
      else this.cargando.set(true);
    }
    this.errorCarga.set(null);

    this.obsService
      .obtenerSaludCompleta(forzarRefresco)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          const esPrimeraCarga = !this.salud();
          this.salud.set(data);
          this.cargando.set(false);
          this.refrescando.set(false);

          const objetivos = {
            indiceSaludPct: this.indiceSaludGlobalPct(),
            cacheHitPgPct: Math.round(
              data.infraestructura.postgresql.estadisticasBd?.cacheHitRatioPct ?? 100
            ),
            jobsCompletadosTotal: this.totalJobsCompletados(),
            firstPassYieldPct: Math.round(
              data.traficoHttp.resumenEjecutivo.firstPassYieldPorcentaje
            ),
          };

          if (esPrimeraCarga) {
            this.animarKpisIniciales(objetivos);
          } else {
            this.kpisAnimados.set(objetivos);
          }

          const colaAbierta = this.colaInspeccionada();
          if (colaAbierta && !silencioso) {
            this.cargarJobsDlq(colaAbierta);
          }
        },
        error: err => {
          this.cargando.set(false);
          this.refrescando.set(false);
          this.errorCarga.set(
            err?.error?.message || 'No se pudo consultar la telemetría del servidor.'
          );
        },
      });
  }

  cambiarEstacion(nueva: EstacionSaludInfra): void {
    if (this.estacionActiva() === nueva) return;
    this.animandoCambioEstacion.set(true);
    this.estacionActiva.set(nueva);
    this.terminoBusqueda.set('');

    setTimeout(() => {
      this.animandoCambioEstacion.set(false);
    }, 240);
  }

  alternarAutoRefresco(): void {
    this.autoRefrescoActivo.update(v => !v);
  }

  // ==========================================================================
  // EMISIÓN DE HOJA OFICIAL DEL ESTADO ACTUAL DEL SISTEMA EN PDF (ITD-SE-SRE-001)
  // ==========================================================================
  async emitirHojaEstadoSistemaPdf(): Promise<void> {
    const s = this.salud();
    if (!s || this.imprimiendoPdf()) return;

    this.imprimiendoPdf.set(true);
    const anio = new Date().getFullYear();
    const folioReporte = `SRE-ITD-${anio}-${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      await this.impresionService.imprimirReporteSaludInfraestructuraPdf({
        folioReporte,
        responsableJefatura: this.nombreResponsableJefatura,
        estadoGlobal: s.estadoGlobal,
        indiceSaludGlobalPct: this.indiceSaludGlobalPct(),
        generadoEn: s.generadoEn,
        uptimeFormateado: this.uptimeFormateado(),
        nodeVersion: s.infraestructura.node.nodeVersion,
        memoriaRssMb: s.infraestructura.node.memoria.rssMb,
        heapUsedMb: s.infraestructura.node.memoria.heapUsedMb,
        heapLimitMb: s.infraestructura.node.memoria.heapLimitMb,
        heapUsoPorcentaje: s.infraestructura.node.memoria.heapUsoPorcentaje,
        arrayBuffersMb: s.infraestructura.node.memoria.arrayBuffersMb,
        eventLoopLagPromedioMs: s.infraestructura.node.eventLoop.lagPromedioMs,
        eventLoopLagP99Ms: s.infraestructura.node.eventLoop.lagP99Ms,
        cpuNucleos: s.infraestructura.node.cpu.nucleos,
        cpuLoad1m: s.infraestructura.node.cpu.loadAvg1m,
        discoLibreGb: s.infraestructura.disco.espacioLibreGb,
        discoTotalGb: s.infraestructura.disco.espacioTotalGb,
        discoUsoPorcentaje: s.infraestructura.disco.porcentajeUso,
        pgEstado: s.infraestructura.postgresql.estado,
        pgLatenciaPingMs: s.infraestructura.postgresql.latenciaPingMs,
        pgCacheHitRatioPct: s.infraestructura.postgresql.estadisticasBd?.cacheHitRatioPct ?? null,
        pgPoolTotal: s.infraestructura.postgresql.pool?.totalCount ?? 0,
        pgPoolEnEspera: s.infraestructura.postgresql.pool?.waitingCount ?? 0,
        pgBloqueosSql: s.infraestructura.postgresql.estadisticasBd?.consultasBloqueadas ?? 0,
        pgTamanoMb: s.infraestructura.postgresql.estadisticasBd?.tamanoMb ?? null,
        redisEstado: s.infraestructura.redisBullmq.estado,
        redisLatenciaPingMs: s.infraestructura.redisBullmq.latenciaPingMs,
        redisMemoriaMb: s.infraestructura.redisBullmq.memoriaUsadaMb,
        redisEvictedKeys: s.infraestructura.redisBullmq.evictedKeys,
        firebaseActivo: s.infraestructura.serviciosExternos.firebaseAdminInicializado,
        smtpModo: s.infraestructura.serviciosExternos.smtpModo,
        seguridadVentanaMin: s.seguridadYProceso.ventanaMinutos,
        rechazos401: s.seguridadYProceso.rechazos401,
        bloqueos403: s.seguridadYProceso.bloqueos403,
        rateLimit429: s.seguridadYProceso.rateLimit429,
        rechazosWsAuth: s.seguridadYProceso.rechazosWsAuth,
        excepcionesNoAtrapadas:
          s.seguridadYProceso.unhandledRejections + s.seguridadYProceso.uncaughtExceptions,
        totalPeticionesHttp: s.traficoHttp.resumenEjecutivo.totalPeticionesMonitoreadas,
        firstPassYieldPct: s.traficoHttp.resumenEjecutivo.firstPassYieldPorcentaje,
        latenciaGlobalP95Ms: s.traficoHttp.resumenEjecutivo.latenciaGlobalP95Ms,
        errores5xx: s.traficoHttp.resumenEjecutivo.erroresServidor5xx,
        peticionesLentas: s.traficoHttp.resumenEjecutivo.peticionesLentasDetectadas,
        umbralLentoMs: s.traficoHttp.umbralAlertaLentaMs,
        alertasPreventivas: s.alertasPreventivas,
        colasBullMq: s.infraestructura.redisBullmq.colas,
        modulosHttp: s.traficoHttp.diagnosticoPorModulo.map(m => ({
          ...m,
          dominio: this.formatearEtiquetaModulo(m.dominio),
        })),
      });

      this.notificaciones.mostrar(
        'exito',
        'Hoja Oficial de Estado Emitida (PDF)',
        `Se generó el reporte ${folioReporte} con sello criptográfico y QR verificable.`
      );
    } catch {
      this.notificaciones.mostrar(
        'error',
        'Error al generar Hoja PDF',
        'No fue posible construir o sellar la hoja oficial de diagnóstico.'
      );
    } finally {
      this.imprimiendoPdf.set(false);
    }
  }

  async copiarResumenEjecutivoTexto(): Promise<void> {
    const s = this.salud();
    if (!s) return;

    const resumen = [
      `=== CORTE DE SALUD SIGAH ITD (${s.estadoGlobal} • ${this.indiceSaludGlobalPct()}%) ===`,
      `Fecha: ${new Date(s.generadoEn).toLocaleString()} | Uptime: ${this.uptimeFormateado()}`,
      `PostgreSQL: ${s.infraestructura.postgresql.estado} | Ping ${s.infraestructura.postgresql.latenciaPingMs}ms | Cache Hit ${s.infraestructura.postgresql.estadisticasBd?.cacheHitRatioPct ?? 'N/D'}% | Locks: ${s.infraestructura.postgresql.estadisticasBd?.consultasBloqueadas ?? 0}`,
      `Node ${s.infraestructura.node.nodeVersion}: Heap ${s.infraestructura.node.memoria.heapUsoPorcentaje}% (${s.infraestructura.node.memoria.heapUsedMb} MB) | RSS ${s.infraestructura.node.memoria.rssMb} MB | Event Loop p99: ${s.infraestructura.node.eventLoop.lagP99Ms}ms`,
      `Disco: ${s.infraestructura.disco.espacioLibreGb ?? 'N/D'} GB libres (${s.infraestructura.disco.porcentajeUso ?? 0}% usado)`,
      `Redis/BullMQ: ${s.infraestructura.redisBullmq.estado} | Completados: ${this.totalJobsCompletados()} | DLQ: ${this.totalJobsDlq()}`,
      `HTTP Lean Six Sigma: FPY ${s.traficoHttp.resumenEjecutivo.firstPassYieldPorcentaje}% | p95 ${s.traficoHttp.resumenEjecutivo.latenciaGlobalP95Ms}ms | 5xx: ${s.traficoHttp.resumenEjecutivo.erroresServidor5xx}`,
    ].join('\n');

    try {
      const copiado = await copiarTextoCompatibleHttp(resumen); if (!copiado) return;
      this.notificaciones.mostrar(
        'exito',
        'Diagnóstico Copiado',
        'El resumen ejecutivo del servidor está listo en tu portapapeles.'
      );
    } catch {
      // Silencioso si el navegador bloquea el portapapeles
    }
  }

  // ==========================================================================
  // INSPECTOR Y OPERACIONES DLQ (REENCOLADO Y DESCARTE POKA-YOKE)
  // ==========================================================================
  inspeccionarCola(nombreCola: string): void {
    if (this.colaInspeccionada() === nombreCola) {
      this.colaInspeccionada.set(null);
      this.jobsDlq.set([]);
      this.confirmandoDescarteId.set(null);
      return;
    }
    this.estacionActiva.set('COLAS_BULLMQ_DLQ');
    this.colaInspeccionada.set(nombreCola);
    this.confirmandoDescarteId.set(null);
    this.cargarJobsDlq(nombreCola);
  }

  abrirPrimeraColaConDlq(): void {
    const colas = this.salud()?.infraestructura.redisBullmq.colas || [];
    const conFallos = colas.find(c => c.failedDlq > 0) || colas[0];
    this.cambiarEstacion('COLAS_BULLMQ_DLQ');
    if (conFallos) {
      this.colaInspeccionada.set(conFallos.nombre);
      this.cargarJobsDlq(conFallos.nombre);
    }
  }

  private cargarJobsDlq(nombreCola: string): void {
    this.cargandoDlq.set(true);
    this.obsService
      .listarFallidosDlq(nombreCola, 30)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: lista => {
          this.jobsDlq.set(lista);
          this.cargandoDlq.set(false);
        },
        error: () => {
          this.jobsDlq.set([]);
          this.cargandoDlq.set(false);
        },
      });
  }

  reencolarCola(nombreCola: string, idJob?: string): void {
    this.accionDlqEnCurso.set(idJob ? `retry:${idJob}` : `retry-all:${nombreCola}`);

    this.obsService
      .reencolarFallidosDlq(nombreCola, idJob)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.accionDlqEnCurso.set(null);
          this.notificaciones.mostrar(
            'exito',
            'Trabajos Reencolados',
            res.mensaje || 'Los trabajos fueron devueltos a ejecución en BullMQ.'
          );
          this.cargarDiagnostico(true);
          if (this.colaInspeccionada() === nombreCola) {
            this.cargarJobsDlq(nombreCola);
          }
        },
        error: err => {
          this.accionDlqEnCurso.set(null);
          this.notificaciones.mostrar(
            'error',
            'No se pudo reencolar',
            err?.error?.message || 'Error al reencolar los trabajos en Redis/BullMQ.'
          );
        },
      });
  }

  solicitarODescartarJob(nombreCola: string, idJob: string): void {
    if (this.confirmandoDescarteId() !== idJob) {
      this.confirmandoDescarteId.set(idJob);
      return;
    }

    this.confirmandoDescarteId.set(null);
    this.accionDlqEnCurso.set(`del:${idJob}`);

    this.obsService
      .descartarFallidoDlq(nombreCola, idJob)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.accionDlqEnCurso.set(null);
          this.notificaciones.mostrar(
            'exito',
            'Registro DLQ Descartado',
            `El trabajo #${idJob} de ${nombreCola} fue depurado correctamente.`
          );
          this.cargarDiagnostico(true);
          this.cargarJobsDlq(nombreCola);
        },
        error: err => {
          this.accionDlqEnCurso.set(null);
          this.notificaciones.mostrar(
            'error',
            'No se pudo descartar',
            err?.error?.message || 'Error al depurar el trabajo de la DLQ.'
          );
        },
      });
  }

  async copiarCorrelationId(cid: string): Promise<void> {
    try {
      const copiado = await copiarTextoCompatibleHttp(cid); if (!copiado) return;
      this.cidCopiado.set(cid);
      setTimeout(() => {
        if (this.cidCopiado() === cid) this.cidCopiado.set(null);
      }, 2_000);
    } catch {
      // Silencioso si el navegador bloquea el portapapeles
    }
  }

  // ==========================================================================
  // UTILIDADES DE GRÁFICAS Y ANIMACIÓN
  // ==========================================================================
  calcularOffsetRadial(porcentaje: number): number {
    const p = Math.max(0, Math.min(100, Number(porcentaje || 0)));
    return this.CIRCUNFERENCIA_RADIAL - (p / 100) * this.CIRCUNFERENCIA_RADIAL;
  }

  calcularPorcentajeLatenciaBarra(ms: number): number {
    const umbral = this.salud()?.traficoHttp.umbralAlertaLentaMs || 800;
    return Math.min(100, Math.max(4, Math.round((ms / (umbral * 1.25)) * 100)));
  }

  calcularPorcentajeCola(valor: number, cola: ColaBullMqMetricasUi): number {
    const total = Math.max(1, cola.completed + cola.waiting + cola.active + cola.failedDlq);
    return Math.round((valor / total) * 100);
  }

  formatearEtiquetaModulo(dominio: string): string {
    const mapa: Record<string, string> = {
      EXPEDIENTES: 'Expedientes Académicos',
      TITULACION: 'Titulación Integral',
      ARCHIVO_FISICO: 'Bóveda y Préstamos',
      FE_PUBLICA_QR: 'Fe Pública y QR',
      SOPORTE: 'Mesa de Soporte',
      GOBERNANZA_ADMIN: 'Gobernanza y FinOps',
      INTEROPERABILIDAD_B2B: 'Interoperabilidad B2B',
      NOTIFICACIONES: 'Notificaciones',
      IDENTIDAD_AUTH: 'Identidad y Acceso',
      OTROS: 'Otros Servicios',
    };
    return mapa[dominio] || dominio;
  }

  private construirSegmentosDonut(
    datos: Array<{ etiqueta: string; cantidad: number; colorHex: string }>,
    unidad: string
  ): SegmentoDonutSre[] {
    const total = Math.max(
      0.01,
      datos.reduce((acc, d) => acc + d.cantidad, 0)
    );
    let offsetAcumulado = 0;

    return datos.map(d => {
      const fraccion = d.cantidad / total;
      const arco = fraccion * this.CIRCUNFERENCIA_DONUT;
      const seg: SegmentoDonutSre = {
        etiqueta: d.etiqueta,
        cantidad: d.cantidad,
        unidad,
        porcentaje: Math.round(fraccion * 100),
        colorHex: d.colorHex,
        strokeDasharray: `${arco} ${this.CIRCUNFERENCIA_DONUT - arco}`,
        strokeDashoffset: -offsetAcumulado,
      };
      offsetAcumulado += arco;
      return seg;
    });
  }

  private animarKpisIniciales(objetivos: {
    indiceSaludPct: number;
    cacheHitPgPct: number;
    jobsCompletadosTotal: number;
    firstPassYieldPct: number;
  }): void {
    this.timersAnimacion.forEach(t => clearInterval(t));
    this.timersAnimacion = [];

    (Object.keys(objetivos) as Array<keyof typeof objetivos>).forEach(llave => {
      const meta = objetivos[llave];
      if (!meta || meta <= 0) {
        this.kpisAnimados.update(prev => ({ ...prev, [llave]: 0 }));
        return;
      }
      let actual = 0;
      const paso = Math.max(1, Math.ceil(meta / 16));
      const timer = setInterval(() => {
        actual += paso;
        if (actual >= meta) {
          this.kpisAnimados.update(prev => ({ ...prev, [llave]: meta }));
          clearInterval(timer);
        } else {
          this.kpisAnimados.update(prev => ({ ...prev, [llave]: actual }));
        }
      }, 24);
      this.timersAnimacion.push(timer);
    });
  }

  cargarTableroDmaic(): void {
    this.obsService
      .obtenerTableroDmaic(30)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => this.tableroDmaic.set(data),
        error: () => undefined,
      });
  }

  ejecutarReconciliacionForense(): void {
    if (this.reconciliandoBoveda()) return;
    this.reconciliandoBoveda.set(true);
    this.obsService
      .ejecutarReconciliacionBoveda(150)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rep) => {
          this.reconciliandoBoveda.set(false);
          this.cargarTableroDmaic();
          this.notificaciones.mostrar(
            rep?.veredicto === 'CRITICO' ? 'error' : 'exito',
            'Reconciliación Forense Completada',
            `Auditados: ${rep?.muestraAuditada ?? 0} | Íntegros: ${rep?.integros ?? 0} | Corruptos/Ausentes: ${(rep?.corruptosHash ?? 0) + (rep?.desaparecidosDisco ?? 0)}`,
          );
        },
        error: () => {
          this.reconciliandoBoveda.set(false);
          this.notificaciones.mostrar('error', 'Error de Reconciliación', 'No fue posible auditar la bóveda física.');
        },
      });
  }

  reiniciarCircuitoExterno(canal: 'VERIFICAMEX_RENAPO' | 'SMTP_CORREO'): void {
    this.obsService
      .reiniciarCircuitBreaker(canal)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notificaciones.mostrar('exito', 'Circuito Restablecido', `${canal} volvió a estado CLOSED.`);
          this.cargarTableroDmaic();
        },
      });
  }

  async emitirReporteDmaicPdf(): Promise<void> {
    const d = this.tableroDmaic();
    if (!d || this.imprimiendoDmaicPdf()) return;
    this.imprimiendoDmaicPdf.set(true);
    const folioReporte = `DMAIC-ITD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    try {
      await this.impresionService.imprimirReporteEjecutivoDmaicPdf({
        folioReporte,
        responsableJefatura: this.nombreResponsableJefatura,
        ventanaDias: d.ventanaDias,
        metaInstitucionalAcervo: d.metaInstitucionalAcervo,
        firstPassYieldHttpPct: d.calidadSixSigma.firstPassYieldHttpPct,
        integridadBovedaPct: d.calidadSixSigma.integridadBovedaPct,
        dataQualityScorePct: d.calidadSixSigma.dataQualityScorePct,
        nivelSigmaEstimado: d.calidadSixSigma.nivelSigmaEstimado,
        dpmoEstimado: d.calidadSixSigma.dpmoEstimado,
        cycleTimePromedioDias: d.flujoTitulacion.cycleTimePromedioDias,
        cycleTimeMedianaDias: d.flujoTitulacion.cycleTimeMedianaDias,
        cycleTimeP95Dias: d.flujoTitulacion.cycleTimeP95Dias,
        totalTramitesActivos: d.flujoTitulacion.totalTramitesActivos,
        totalTramitesFinalizados: d.flujoTitulacion.totalFinalizados,
        ticketsAbiertos: d.soporteOperativo.ticketsAbiertos,
        ticketsResueltos: d.soporteOperativo.ticketsResueltos,
        mttrPromedioHoras: d.soporteOperativo.mttrPromedioHoras,
        cumplimientoSla24hPct: d.soporteOperativo.cumplimientoSla24hPct,
        totalExpedientesAcervo: d.ritmoDigitalizacion.totalExpedientesAcervo,
        avanceMetaPorcentaje: d.ritmoDigitalizacion.avanceMetaPorcentaje,
        ritmoDiarioExpedientes: d.ritmoDigitalizacion.ritmoDiarioExpedientes,
        pdfsUltimos30Dias: d.ritmoDigitalizacion.pdfsUltimos30Dias,
        dimensionesDataQuality: d.dataQuality.dimensiones,
        circuitBreakers: d.circuitBreakers.map((c: { canal: any; estado: any; fallosConsecutivos: any; rechazosCircuitoAbierto: any; }) => ({
          canal: c.canal,
          estado: c.estado,
          fallosConsecutivos: c.fallosConsecutivos,
          rechazos: c.rechazosCircuitoAbierto,
        })),
        saneamientoPrioritario: d.dataQuality.saneamientoRapido.map((s: { numControl: any; titular: any; scoreIndividualPct: any; brechas: any[]; }) => ({
          numControl: s.numControl,
          titular: s.titular,
          score: s.scoreIndividualPct,
          brechas: s.brechas.join(', '),
        })),
      });
      this.notificaciones.mostrar('exito', 'Reporte DMAIC PDF Emitido', `Folio oficial ${folioReporte} sellado con QR.`);
    } finally {
      this.imprimiendoDmaicPdf.set(false);
    }
  }

  obtenerClaseSemaforoDmaic(porcentaje: number): 'ok' | 'alerta' | 'critico' {
    if (porcentaje >= 85) return 'ok';
    if (porcentaje >= 60) return 'alerta';
    return 'critico';
  }

  formatearNombreCircuito(canal: string): { titulo: string; subtitulo: string; icono: string } {
    if (canal === 'VERIFICAMEX_RENAPO') {
      return {
        titulo: 'Pasarela Verificamex RENAPO',
        subtitulo: 'Validación federal CURP • Protección FinOps',
        icono: 'bi-person-vcard-fill',
      };
    }
    return {
      titulo: 'Motor de Correo SMTP',
      subtitulo: 'Notificaciones institucionales y kits B2B',
      icono: 'bi-envelope-check-fill',
    };
  }

  irASanearExpediente(numControl: string): void {
    this.router.navigate(['/admin/expedientes'], {
      queryParams: { q: numControl },
    });
  }
}