import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Queue } from 'bullmq';
import { getApps } from 'firebase-admin/app';
import * as fs from 'fs';
import * as os from 'os';
import * as v8 from 'v8';
import { monitorEventLoopDelay, type IntervalHistogram } from 'perf_hooks';

import { TelemetriaHttpService } from './TelemetriaHttpService.js';

export interface AlertaPreventivaInfra {
  severidad: 'ADVERTENCIA' | 'CRITICA';
  subsistema:
    | 'NODE_MEMORIA'
    | 'EVENT_LOOP'
    | 'POSTGRESQL'
    | 'REDIS_BULLMQ'
    | 'DISCO'
    | 'FIREBASE'
    | 'SEGURIDAD';
  mensaje: string;
  accionRecomendada: string;
}

interface RedisClientMinimo {
  ping: () => Promise<string>;
  info?: (section?: string) => Promise<string>;
}

@Injectable()
export class SaludInfraestructuraService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SaludInfraestructuraService.name);
  private readonly CACHE_TTL_MS = 10_000;
  private readonly SONDA_TIMEOUT_MS = 2_000;

  private eventLoopHistogram: IntervalHistogram | null = null;
  private colasBullMq = new Map<string, Queue>();
  private cacheDiagnostico: { expiraEn: number; data: any } | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly telemetria: TelemetriaHttpService,
  ) {}

  onModuleInit(): void {
    this.telemetria.registrarHooksProceso();

    // Monitor nativo de retraso del Event Loop (resolución de 20ms, sobrecarga mínima)
    try {
      this.eventLoopHistogram = monitorEventLoopDelay({ resolution: 20 });
      this.eventLoopHistogram.enable();
    } catch {
      this.eventLoopHistogram = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.eventLoopHistogram) {
      this.eventLoopHistogram.disable();
    }

    const cierres = Array.from(this.colasBullMq.values()).map(q =>
      q.close().catch(() => undefined),
    );
    await Promise.allSettled(cierres);
    this.colasBullMq.clear();
  }

  private obtenerNombresColasMonitoreadas(): string[] {
    const envColas = (process.env.BULLMQ_QUEUES_MONITOR || '')
      .split(',')
      .map(c => c.trim())
      .filter(Boolean);

    if (envColas.length > 0) return envColas;

    // Nombres por defecto del ecosistema SIGAH (ajustables en .env sin tocar código)
    return ['correos-transaccionales', 'cola-ocr-expedientes'];
  }

  private obtenerOInstanciarCola(nombreCola: string): Queue {
    let cola = this.colasBullMq.get(nombreCola);
    if (!cola) {
      cola = new Queue(nombreCola, {
        connection: {
          host: process.env.REDIS_HOST || '127.0.0.1',
          port: Number(process.env.REDIS_PORT || 6379),
          password: process.env.REDIS_PASSWORD || undefined,
          maxRetriesPerRequest: 1,
          connectTimeout: this.SONDA_TIMEOUT_MS,
          enableOfflineQueue: false,
        },
      });
      this.colasBullMq.set(nombreCola, cola);
    }
    return cola;
  }

  private async conTimeout<T>(promesa: Promise<T>, etiqueta: string): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promesa,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Timeout (${this.SONDA_TIMEOUT_MS}ms) en sonda ${etiqueta}`)),
            this.SONDA_TIMEOUT_MS,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private redondear(valor: number): number {
    return Math.round(valor * 100) / 100;
  }

  /**
   * 1. Sensor instantáneo de Node.js, V8 Heap, Buffers nativos (PDFs) y Event Loop.
   */
  recolectarMetricasNode() {
    const mem = process.memoryUsage();
    const heapStats = v8.getHeapStatistics();
    const heapLimitMb = heapStats.heap_size_limit / (1024 * 1024);
    const heapUsedMb = mem.heapUsed / (1024 * 1024);
    const rssMb = mem.rss / (1024 * 1024);
    const externalMb = mem.external / (1024 * 1024);
    const arrayBuffersMb = mem.arrayBuffers / (1024 * 1024);
    const heapUsoPorcentaje =
      heapLimitMb > 0 ? this.redondear((heapUsedMb / heapLimitMb) * 100) : 0;

    let eventLoopLagP99Ms = 0;
    let eventLoopLagPromedioMs = 0;
    if (this.eventLoopHistogram) {
      const p99Ns = this.eventLoopHistogram.percentile(99);
      const meanNs = this.eventLoopHistogram.mean;
      eventLoopLagP99Ms = Number.isFinite(p99Ns)
        ? this.redondear(p99Ns / 1_000_000)
        : 0;
      eventLoopLagPromedioMs = Number.isFinite(meanNs)
        ? this.redondear(meanNs / 1_000_000)
        : 0;
    }

    const cpus = os.cpus()?.length || 1;
    const [load1m, load5m, load15m] = os.loadavg();

    return {
      nodeVersion: process.version,
      uptimeSegundos: Math.floor(process.uptime()),
      memoria: {
        rssMb: this.redondear(rssMb),
        heapUsedMb: this.redondear(heapUsedMb),
        heapTotalMb: this.redondear(mem.heapTotal / (1024 * 1024)),
        heapLimitMb: this.redondear(heapLimitMb),
        heapUsoPorcentaje,
        externalMb: this.redondear(externalMb),
        arrayBuffersMb: this.redondear(arrayBuffersMb),
      },
      eventLoop: {
        lagPromedioMs: eventLoopLagPromedioMs,
        lagP99Ms: eventLoopLagP99Ms,
      },
      cpu: {
        nucleos: cpus,
        loadAvg1m: this.redondear(load1m),
        loadAvg5m: this.redondear(load5m),
        loadAvg15m: this.redondear(load15m),
      },
    };
  }

  /**
   * 2. Sensor de espacio en disco (nativo Node 18.15+, sin dependencias externas).
   */
  recolectarMetricasDisco() {
    const rutaObjetivo = process.env.BOVEDA_STORAGE_PATH || process.cwd();
    try {
      const stats = fs.statfsSync(rutaObjetivo);
      const totalBytes = Number(stats.blocks) * Number(stats.bsize);
      const libreBytes = Number(stats.bavail) * Number(stats.bsize);
      const usadoBytes = Math.max(0, totalBytes - libreBytes);
      const porcentajeUso =
        totalBytes > 0 ? this.redondear((usadoBytes / totalBytes) * 100) : 0;

      return {
        disponible: true,
        rutaMonitoreada: rutaObjetivo,
        espacioTotalGb: this.redondear(totalBytes / 1024 ** 3),
        espacioLibreGb: this.redondear(libreBytes / 1024 ** 3),
        porcentajeUso,
      };
    } catch {
      return {
        disponible: false,
        rutaMonitoreada: rutaObjetivo,
        espacioTotalGb: null,
        espacioLibreGb: null,
        porcentajeUso: null,
      };
    }
  }

  /**
   * 3. Sonda profunda de PostgreSQL: ping, estado del pool `pg`, bloqueos activos y cache hit ratio.
   */
  async sondearPostgresql() {
    const inicioNs = process.hrtime.bigint();
    try {
      await this.conTimeout(this.dataSource.query('SELECT 1'), 'postgres_ping');
      const latenciaPingMs = this.redondear(
        Number(process.hrtime.bigint() - inicioNs) / 1_000_000,
      );

      // Inspección directa del pool `pg` subyacente en TypeORM
      const pgPool = (this.dataSource.driver as any)?.master;
      const pool = pgPool
        ? {
            totalCount: Number(pgPool.totalCount ?? 0),
            idleCount: Number(pgPool.idleCount ?? 0),
            waitingCount: Number(pgPool.waitingCount ?? 0),
          }
        : null;

      // Estadísticas del motor en una sola consulta ligera
      let estadisticasBd: {
        conexionesActivas: number;
        maxConnections: number;
        consultasBloqueadas: number;
        tamanoMb: number;
        cacheHitRatioPct: number;
      } | null = null;

      try {
        const filas = await this.conTimeout(
          this.dataSource.query(`
            SELECT
              (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS conexiones_activas,
              current_setting('max_connections')::int AS max_connections,
              (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock') AS consultas_bloqueadas,
              round(pg_database_size(current_database()) / (1024.0 * 1024.0), 2)::float AS tamano_mb,
              COALESCE(
                round(
                  100.0 * blks_hit / NULLIF(blks_hit + blks_read, 0),
                  2
                ),
                100.0
              )::float AS cache_hit_ratio
            FROM pg_stat_database
            WHERE datname = current_database()
            LIMIT 1
          `),
          'postgres_stats',
        );

        if (Array.isArray(filas) && filas[0]) {
          estadisticasBd = {
            conexionesActivas: Number(filas[0].conexiones_activas ?? 0),
            maxConnections: Number(filas[0].max_connections ?? 100),
            consultasBloqueadas: Number(filas[0].consultas_bloqueadas ?? 0),
            tamanoMb: Number(filas[0].tamano_mb ?? 0),
            cacheHitRatioPct: Number(filas[0].cache_hit_ratio ?? 100),
          };
        }
      } catch {
        // Si el rol de BD no tiene permisos de pg_stat_activity, el ping y pool siguen operando
      }

      return {
        estado: 'OPERATIVO' as const,
        latenciaPingMs,
        pool,
        estadisticasBd,
      };
    } catch (err: any) {
      return {
        estado: 'CAIDO' as const,
        latenciaPingMs: this.redondear(
          Number(process.hrtime.bigint() - inicioNs) / 1_000_000,
        ),
        pool: null,
        estadisticasBd: null,
        detalleError: err?.message || 'Sin conexión a PostgreSQL',
      };
    }
  }

  private async resolverClienteRedis(
    cola: Queue,
  ): Promise<RedisClientMinimo | null> {
    const colaAny = cola as any;

    // 1. Método público estándar de BullMQ (espera conexión y devuelve cliente ioredis si aplica)
    if (typeof colaAny.waitUntilReady === 'function') {
      const listo = await this.conTimeout<any>(
        Promise.resolve(colaAny.waitUntilReady()),
        'redis_ready',
      );
      if (listo && typeof listo.ping === 'function') {
        return listo as RedisClientMinimo;
      }
    }

    // 2. Respaldo para BullMQ con RedisQueueBackend o versiones previas
    const candidato =
      colaAny.backend?.client ?? colaAny.client ?? null;

    if (!candidato) return null;

    const resuelto = await this.conTimeout<any>(
      Promise.resolve(candidato),
      'redis_client',
    );

    return resuelto && typeof resuelto.ping === 'function'
      ? (resuelto as RedisClientMinimo)
      : null;
  }

  /**
   * 4. Sonda de Redis y métricas de colas BullMQ (waiting, active, failed/DLQ, delayed).
   */
  async sondearRedisYColas() {
    if (process.env.NODE_ENV === 'test' && !process.env.REDIS_TEST_ENABLED) {
      return {
        estado: 'OMITIDO_TEST' as const,
        latenciaPingMs: 0,
        memoriaUsadaMb: null,
        evictedKeys: 0,
        colas: [],
      };
    }

    const nombresColas = this.obtenerNombresColasMonitoreadas();
    const inicioNs = process.hrtime.bigint();

    try {
      const primeraCola = this.obtenerOInstanciarCola(nombresColas[0]);
      const clienteRedis = await this.resolverClienteRedis(primeraCola);

      let latenciaPingMs: number | null = null;
      let memoriaUsadaMb: number | null = null;
      let evictedKeys = 0;

      if (clienteRedis) {
        await this.conTimeout(clienteRedis.ping(), 'redis_ping');
        latenciaPingMs = this.redondear(
          Number(process.hrtime.bigint() - inicioNs) / 1_000_000,
        );

        if (typeof clienteRedis.info === 'function') {
          try {
            const infoMem = await this.conTimeout(
              clienteRedis.info('memory'),
              'redis_info_mem',
            );
            const matchMem = infoMem.match(/used_memory:(\d+)/);
            if (matchMem) {
              memoriaUsadaMb = this.redondear(Number(matchMem[1]) / (1024 * 1024));
            }

            const infoStats = await this.conTimeout(
              clienteRedis.info('stats'),
              'redis_info_stats',
            );
            const matchEvict = infoStats.match(/evicted_keys:(\d+)/);
            if (matchEvict) {
              evictedKeys = Number(matchEvict[1]);
            }
          } catch {
            // Algunos proveedores gestionados restringen INFO
          }
        }
      }

      const colasResultados = await Promise.all(
        nombresColas.map(async nombre => {
          const q = this.obtenerOInstanciarCola(nombre);
          const conteos = await this.conTimeout(
            q.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
            `bullmq_${nombre}`,
          );
          return {
            nombre,
            waiting: conteos.waiting ?? 0,
            active: conteos.active ?? 0,
            completed: conteos.completed ?? 0,
            failedDlq: conteos.failed ?? 0,
            delayed: conteos.delayed ?? 0,
          };
        }),
      );

      // Si el cliente interno no expuso ping(), la latencia real se mide con el round-trip de getJobCounts
      if (latenciaPingMs === null) {
        latenciaPingMs = this.redondear(
          Number(process.hrtime.bigint() - inicioNs) / 1_000_000,
        );
      }

      return {
        estado: 'OPERATIVO' as const,
        latenciaPingMs,
        memoriaUsadaMb,
        evictedKeys,
        colas: colasResultados,
      };
    } catch (err: any) {
      return {
        estado: 'DEGRADADO' as const,
        latenciaPingMs: this.redondear(
          Number(process.hrtime.bigint() - inicioNs) / 1_000_000,
        ),
        memoriaUsadaMb: null,
        evictedKeys: 0,
        colas: [],
        detalleError: err?.message || 'No se pudo contactar al broker Redis/BullMQ',
      };
    }
  }

  /**
   * 5. Liveness/Readiness ligero para `/api/v3/health` (Docker & Banner Angular).
   * Nunca expone datos sensibles ni detalles internos de arquitectura.
   */
  async obtenerSaludPublica() {
    const pg = await this.sondearPostgresql();
    const saludable = pg.estado === 'OPERATIVO';

    return {
      saludable,
      status: saludable ? 'UP' : 'DOWN',
      servicio: 'SIGAH-ITD-API',
      uptimeSegundos: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      componentes: {
        baseDeDatos: pg.estado,
        latenciaDbMs: pg.latenciaPingMs,
      },
    };
  }

  /**
   * 6. Diagnóstico integral para el Administrador (con caché de 10s y motor de alertas preventivas).
   */
  async obtenerSaludCompletaAdmin(forzarRefresco: boolean = false) {
    if (
      !forzarRefresco &&
      this.cacheDiagnostico &&
      Date.now() < this.cacheDiagnostico.expiraEn
    ) {
      return {
        ...this.cacheDiagnostico.data,
        desdeCache: true,
      };
    }

    const node = this.recolectarMetricasNode();
    const disco = this.recolectarMetricasDisco();
    const firebaseInicializado = getApps().length > 0;
    const seguridadYProceso = this.telemetria.obtenerResumenSeguridadYProceso();
    const umbralLentoMs = Number(process.env.HTTP_SLOW_THRESHOLD_MS || 800);
    const traficoHttp = this.telemetria.obtenerDiagnosticoGlobal(umbralLentoMs);

    const [pgSettled, redisSettled] = await Promise.allSettled([
      this.sondearPostgresql(),
      this.sondearRedisYColas(),
    ]);

    const postgresql =
      pgSettled.status === 'fulfilled'
        ? pgSettled.value
        : { estado: 'CAIDO' as const, latenciaPingMs: 0, pool: null, estadisticasBd: null };

    const redisBullmq =
      redisSettled.status === 'fulfilled'
        ? redisSettled.value
        : { estado: 'DEGRADADO' as const, latenciaPingMs: 0, memoriaUsadaMb: null, evictedKeys: 0, colas: [] };

    const alertasPreventivas = this.evaluarAlertasPreventivas({
      node,
      disco,
      postgresql,
      redisBullmq,
      firebaseInicializado,
      seguridadYProceso,
    });

    const tieneCritica = alertasPreventivas.some(a => a.severidad === 'CRITICA');
    const tieneAdvertencia = alertasPreventivas.some(a => a.severidad === 'ADVERTENCIA');
    const estadoGlobal: 'OPTIMO' | 'DEGRADADO' | 'CRITICO' = tieneCritica
      ? 'CRITICO'
      : tieneAdvertencia
        ? 'DEGRADADO'
        : 'OPTIMO';

    const smtpConfigurado = Boolean(
      process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS,
    );

    const resultado = {
      estadoGlobal,
      generadoEn: new Date().toISOString(),
      desdeCache: false,
      alertasPreventivas,
      infraestructura: {
        node,
        disco,
        postgresql,
        redisBullmq,
        serviciosExternos: {
          firebaseAdminInicializado: firebaseInicializado,
          smtpModo: smtpConfigurado ? 'ACTIVO_SMTP' : 'SIMULADO_SIN_SMTP',
        },
      },
      seguridadYProceso,
      traficoHttp,
    };

    this.cacheDiagnostico = {
      expiraEn: Date.now() + this.CACHE_TTL_MS,
      data: resultado,
    };

    return resultado;
  }

  private evaluarAlertasPreventivas(ctx: {
    node: ReturnType<SaludInfraestructuraService['recolectarMetricasNode']>;
    disco: ReturnType<SaludInfraestructuraService['recolectarMetricasDisco']>;
    postgresql: any;
    redisBullmq: any;
    firebaseInicializado: boolean;
    seguridadYProceso: ReturnType<TelemetriaHttpService['obtenerResumenSeguridadYProceso']>;
  }): AlertaPreventivaInfra[] {
    const alertas: AlertaPreventivaInfra[] = [];

    if (ctx.postgresql.estado !== 'OPERATIVO') {
      alertas.push({
        severidad: 'CRITICA',
        subsistema: 'POSTGRESQL',
        mensaje: 'El motor PostgreSQL no responde al sondeo de salud.',
        accionRecomendada: 'Verificar contenedor/servicio de PostgreSQL y credenciales de red.',
      });
    } else {
      if (ctx.postgresql.pool && ctx.postgresql.pool.waitingCount > 0) {
        alertas.push({
          severidad: 'ADVERTENCIA',
          subsistema: 'POSTGRESQL',
          mensaje: `Pool de conexiones saturado (${ctx.postgresql.pool.waitingCount} peticiones esperando conexión).`,
          accionRecomendada: 'Revisar consultas lentas o aumentar `extra.max` en el pool de TypeORM.',
        });
      }
      if ((ctx.postgresql.estadisticasBd?.consultasBloqueadas ?? 0) > 0) {
        alertas.push({
          severidad: 'ADVERTENCIA',
          subsistema: 'POSTGRESQL',
          mensaje: `Se detectaron ${ctx.postgresql.estadisticasBd.consultasBloqueadas} consulta(s) retenidas por bloqueo (Lock).`,
          accionRecomendada: 'Inspeccionar transacciones pesimistas abiertas en préstamos o titulación.',
        });
      }
      if ((ctx.postgresql.estadisticasBd?.cacheHitRatioPct ?? 100) < 95) {
        alertas.push({
          severidad: 'ADVERTENCIA',
          subsistema: 'POSTGRESQL',
          mensaje: `Cache Hit Ratio de PostgreSQL bajo (${ctx.postgresql.estadisticasBd.cacheHitRatioPct}%).`,
          accionRecomendada: 'Revisar índices en tablas con alta lectura o ajustar shared_buffers.',
        });
      }
    }

    if (ctx.node.memoria.heapUsoPorcentaje >= 88) {
      alertas.push({
        severidad: 'CRITICA',
        subsistema: 'NODE_MEMORIA',
        mensaje: `Uso de Heap V8 crítico (${ctx.node.memoria.heapUsoPorcentaje}%). Riesgo de OOM.`,
        accionRecomendada: 'Revisar buffers PDF sin liberar y programar reinicio controlado.',
      });
    } else if (ctx.node.memoria.heapUsoPorcentaje >= 75) {
      alertas.push({
        severidad: 'ADVERTENCIA',
        subsistema: 'NODE_MEMORIA',
        mensaje: `Uso de Heap V8 elevado (${ctx.node.memoria.heapUsoPorcentaje}%).`,
        accionRecomendada: 'Monitorear tendencia de memoria y purgar cachés en RAM si es necesario.',
      });
    }

    if (ctx.node.eventLoop.lagP99Ms >= 150) {
      alertas.push({
        severidad: 'CRITICA',
        subsistema: 'EVENT_LOOP',
        mensaje: `Event Loop saturado (lag p99: ${ctx.node.eventLoop.lagP99Ms} ms).`,
        accionRecomendada: 'Mover tareas síncronas pesadas (PDF/OCR/crypto) a workers BullMQ.',
      });
    } else if (ctx.node.eventLoop.lagP99Ms >= 50) {
      alertas.push({
        severidad: 'ADVERTENCIA',
        subsistema: 'EVENT_LOOP',
        mensaje: `Retraso moderado en el Event Loop (p99: ${ctx.node.eventLoop.lagP99Ms} ms).`,
        accionRecomendada: 'Revisar endpoints lentos en el tablero de diagnóstico HTTP.',
      });
    }

    if (ctx.disco.porcentajeUso !== null) {
      if (ctx.disco.porcentajeUso >= 92) {
        alertas.push({
          severidad: 'CRITICA',
          subsistema: 'DISCO',
          mensaje: `Almacenamiento casi lleno (${ctx.disco.porcentajeUso}% usado, ${ctx.disco.espacioLibreGb} GB libres).`,
          accionRecomendada: 'Liberar respaldos antiguos o ampliar volumen de almacenamiento de inmediato.',
        });
      } else if (ctx.disco.porcentajeUso >= 80) {
        alertas.push({
          severidad: 'ADVERTENCIA',
          subsistema: 'DISCO',
          mensaje: `Uso de disco elevado (${ctx.disco.porcentajeUso}%).`,
          accionRecomendada: 'Planificar rotación de logs y verificación de cuota de bóveda.',
        });
      }
    }

    if (ctx.redisBullmq.estado === 'DEGRADADO') {
      alertas.push({
        severidad: 'ADVERTENCIA',
        subsistema: 'REDIS_BULLMQ',
        mensaje: 'Redis/BullMQ no respondió al sondeo; los envíos asíncronos podrían retrasarse.',
        accionRecomendada: 'Verificar contenedor Redis y credenciales REDIS_HOST/REDIS_PORT.',
      });
    } else {
      if (ctx.redisBullmq.evictedKeys > 0) {
        alertas.push({
          severidad: 'CRITICA',
          subsistema: 'REDIS_BULLMQ',
          mensaje: `Redis expulsó ${ctx.redisBullmq.evictedKeys} llaves por falta de memoria.`,
          accionRecomendada: 'Aumentar maxmemory en Redis con política noeviction para colas BullMQ.',
        });
      }
      const totalDlq = (ctx.redisBullmq.colas || []).reduce(
        (sum: number, c: any) => sum + (c.failedDlq || 0),
        0,
      );
      if (totalDlq > 0) {
        alertas.push({
          severidad: 'ADVERTENCIA',
          subsistema: 'REDIS_BULLMQ',
          mensaje: `Hay ${totalDlq} trabajo(s) fallido(s) en la Dead-Letter Queue (DLQ).`,
          accionRecomendada: 'Inspeccionar el motivo del fallo y usar "Reencolar fallidos" tras corregir SMTP/OCR.',
        });
      }
    }

    if (!ctx.firebaseInicializado && process.env.NODE_ENV !== 'test') {
      alertas.push({
        severidad: 'CRITICA',
        subsistema: 'FIREBASE',
        mensaje: 'Firebase Admin SDK no está inicializado.',
        accionRecomendada: 'Verificar archivo de credenciales de servicio de Firebase.',
      });
    }

    if (ctx.seguridadYProceso.rateLimit429 >= 10 || ctx.seguridadYProceso.rechazos401 >= 25) {
      alertas.push({
        severidad: 'ADVERTENCIA',
        subsistema: 'SEGURIDAD',
        mensaje: `Actividad inusual en los últimos 15 min (${ctx.seguridadYProceso.rechazos401}x 401, ${ctx.seguridadYProceso.rateLimit429}x 429).`,
        accionRecomendada: 'Revisar bitácora de alertas de seguridad e IPs origen.',
      });
    }

    return alertas;
  }

  // =========================================================================
  // 7. GESTIÓN DE DEAD-LETTER QUEUE (DLQ) BULLMQ PARA EL ADMINISTRADOR
  // =========================================================================
  private validarNombreColaPermitida(nombreCola: string): string {
    const limpio = (nombreCola || '').trim();
    const permitidas = this.obtenerNombresColasMonitoreadas();
    if (!permitidas.includes(limpio)) {
      throw new Error(
        `Cola "${limpio}" no autorizada. Colas monitoreadas: ${permitidas.join(', ')}`,
      );
    }
    return limpio;
  }

  async listarJobsFallidosDlq(nombreCola: string, limite: number = 25) {
    const colaValidada = this.validarNombreColaPermitida(nombreCola);
    const cola = this.obtenerOInstanciarCola(colaValidada);
    const tope = Math.min(Math.max(1, limite), 100);

    const fallidos = await this.conTimeout(
      cola.getFailed(0, tope - 1),
      `dlq_list_${colaValidada}`,
    );

    return fallidos.map(job => ({
      idJob: String(job.id ?? ''),
      nombre: job.name,
      intentosRealizados: job.attemptsMade,
      motivoFallo: (job.failedReason || 'Error desconocido').slice(0, 300),
      creadoEn: job.timestamp ? new Date(job.timestamp).toISOString() : null,
      fallidoEn: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
      // Resumen sanitizado: nunca expone contraseñas, API keys ni HTML completo
      resumenSeguro: {
        destinatario: job.data?.destinatario || job.data?.para || undefined,
        tipoCorreo: job.data?.tipo || undefined,
        asunto: job.data?.asunto || undefined,
        expediente: job.data?.numControl || job.data?.idExpediente || undefined,
      },
    }));
  }

  async reencolarJobsFallidosDlq(nombreCola: string, idJobEspecifico?: string) {
    const colaValidada = this.validarNombreColaPermitida(nombreCola);
    const cola = this.obtenerOInstanciarCola(colaValidada);

    let reencolados = 0;
    const errores: string[] = [];

    if (idJobEspecifico) {
      const job = await this.conTimeout(
        cola.getJob(idJobEspecifico),
        `dlq_get_${idJobEspecifico}`,
      );
      if (!job) {
        return { cola: colaValidada, reencolados: 0, errores: ['Job no encontrado en la cola.'] };
      }
      await job.retry('failed');
      reencolados = 1;
    } else {
      const fallidos = await this.conTimeout(
        cola.getFailed(0, 49),
        `dlq_retry_all_${colaValidada}`,
      );
      for (const job of fallidos) {
        try {
          await job.retry('failed');
          reencolados += 1;
        } catch (err: any) {
          errores.push(`Job #${job.id}: ${err?.message || 'No se pudo reencolar'}`);
        }
      }
    }

    // Invalida el caché para reflejar el nuevo conteo al instante
    this.cacheDiagnostico = null;
    this.logger.log(
      `[DLQ_REENCOLADO] Cola "${colaValidada}": ${reencolados} job(s) devueltos a ejecución.`,
    );

    return {
      cola: colaValidada,
      reencolados,
      errores,
    };
  }
}