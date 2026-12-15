import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';

import { TelemetriaHttpService } from './TelemetriaHttpService.js';
import {
  CircuitBreakerService,
  SnapshotCircuito,
} from '../../Resiliencia/CircuitBreakerService.js';

export type EstadoHallazgoBoveda =
  | 'INTEGRO'
  | 'PENDIENTE_SELLADO'
  | 'CORRUPTO_HASH'
  | 'DESAPARECIDO_DISCO';

export interface HallazgoReconciliacionItem {
  idArchivo: string;
  numControl: string;
  nombreOriginal: string;
  estado: EstadoHallazgoBoveda;
  hashBd: string | null;
  hashDisco: string | null;
  detalle: string;
}

export interface ReporteReconciliacionBoveda {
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
  hallazgos: HallazgoReconciliacionItem[];
}

export interface ExpedienteSaneamientoItem {
  idExpediente: string;
  numControl: string;
  titular: string;
  carrera: string;
  brechas: string[];
  scoreIndividualPct: number;
}

export interface ReporteDataQualityScore {
  totalExpedientesActivos: number;
  scoreGlobalPct: number;
  clasificacion: 'CLASE_MUNDIAL' | 'ESTABLE' | 'ATENCION' | 'CRITICO';
  dimensiones: {
    identidadValidaPct: number;
    ubicacionTopograficaPct: number;
    respaldoDigitalSelladoPct: number;
    metadatosBaseCompletosPct: number;
  };
  saneamientoRapido: ExpedienteSaneamientoItem[];
}

export interface TableroEjecutivoDmaic {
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
  dataQuality: ReporteDataQualityScore;
  ultimaReconciliacionBoveda: ReporteReconciliacionBoveda | null;
  circuitBreakers: SnapshotCircuito[];
}

@Injectable()
export class InteligenciaDmaicService {
  private readonly logger = new Logger(InteligenciaDmaicService.name);
  private readonly META_ACERVO = 60_000;
  private ultimaReconciliacion: ReporteReconciliacionBoveda | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly telemetria: TelemetriaHttpService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  private redondear(n: number, dec = 2): number {
    const f = 10 ** dec;
    return Math.round(n * f) / f;
  }

  /**
   * Resuelve cualquier ruta registrada en PostgreSQL (sharded 4.1, plana legacy, Windows o Linux).
   */
  resolverRutaBoveda(rutaRegistrada: string): string {
    const posix = String(rutaRegistrada || '').replace(/\\/g, '/').trim();
    const match = posix.match(/(boveda_local_itd|boveda_fria_itd)\/(.+)$/);
    if (match) {
      return path.resolve(process.cwd(), match[1], match[2]);
    }
    return path.resolve(process.cwd(), posix);
  }

  private calcularSha256Archivo(rutaFisica: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(rutaFisica);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('error', (err) => reject(err));
      stream.on('end', () => resolve(hash.digest('hex')));
    });
  }

  // ==========================================================================
  // 1. RECONCILIACIÓN FORENSE BÓVEDA FÍSICA VS. POSTGRESQL (SHA-256)
  // ==========================================================================
  async ejecutarReconciliacionBoveda(limiteMuestra = 150): Promise<ReporteReconciliacionBoveda> {
    const inicio = performance.now();
    const limite = Math.min(Math.max(1, Number(limiteMuestra) || 150), 1000);

    const [conteoRes, archivos] = await Promise.all([
      this.dataSource.query(
        `SELECT COUNT(*)::int AS total FROM archivo_fisico.archivo_digital WHERE fecha_baja IS NULL`,
      ),
      this.dataSource.query(
        `
        SELECT
          a.id_archivo AS "idArchivo",
          COALESCE(e.num_control, 'S/N') AS "numControl",
          a.nombre_original AS "nombreOriginal",
          a.ruta_local AS "rutaLocal",
          a.hash_sha256 AS "hashSha256"
        FROM archivo_fisico.archivo_digital a
        LEFT JOIN academico.expediente e ON e.id_expediente = a.id_expediente
        WHERE a.fecha_baja IS NULL
        ORDER BY a.fecha_creacion DESC
        LIMIT $1
        `,
        [limite],
      ),
    ]);

    let integros = 0;
    let pendientesSellado = 0;
    let corruptosHash = 0;
    let desaparecidosDisco = 0;
    const hallazgos: HallazgoReconciliacionItem[] = [];

    for (const row of archivos) {
      const rutaFisica = this.resolverRutaBoveda(row.rutaLocal);
      const hashBd = (row.hashSha256 || '').trim();

      let existe = false;
      try {
        await fsPromises.access(rutaFisica, fs.constants.F_OK);
        existe = true;
      } catch {
        existe = false;
      }

      if (!existe) {
        desaparecidosDisco += 1;
        hallazgos.push({
          idArchivo: row.idArchivo,
          numControl: row.numControl,
          nombreOriginal: row.nombreOriginal,
          estado: 'DESAPARECIDO_DISCO',
          hashBd: hashBd || null,
          hashDisco: null,
          detalle: `Archivo ausente en disco (${row.rutaLocal}).`,
        });
        continue;
      }

      const hashDisco = await this.calcularSha256Archivo(rutaFisica);

      if (!/^[a-fA-F0-9]{64}$/.test(hashBd)) {
        pendientesSellado += 1;
        hallazgos.push({
          idArchivo: row.idArchivo,
          numControl: row.numControl,
          nombreOriginal: row.nombreOriginal,
          estado: 'PENDIENTE_SELLADO',
          hashBd: hashBd || null,
          hashDisco,
          detalle: 'Existe físicamente pero requiere consolidar sello SHA-256 de 64 hex.',
        });
        continue;
      }

      if (hashDisco.toLowerCase() !== hashBd.toLowerCase()) {
        corruptosHash += 1;
        hallazgos.push({
          idArchivo: row.idArchivo,
          numControl: row.numControl,
          nombreOriginal: row.nombreOriginal,
          estado: 'CORRUPTO_HASH',
          hashBd,
          hashDisco,
          detalle: 'Discrepancia criptográfica SHA-256 entre PostgreSQL y la Bóveda Física.',
        });
        continue;
      }

      integros += 1;
    }

    const auditados = archivos.length;
    const porcentajeIntegridad =
      auditados === 0 ? 100 : this.redondear((integros / auditados) * 100);

    const veredicto: ReporteReconciliacionBoveda['veredicto'] =
      corruptosHash > 0 || desaparecidosDisco > 0
        ? 'CRITICO'
        : pendientesSellado > 0
          ? 'ATENCION'
          : 'INTEGRO';

    const reporte: ReporteReconciliacionBoveda = {
      ejecutadoEn: new Date().toISOString(),
      duracionMs: this.redondear(performance.now() - inicio),
      totalArchivosActivosBd: Number(conteoRes?.[0]?.total ?? 0),
      muestraAuditada: auditados,
      integros,
      pendientesSellado,
      corruptosHash,
      desaparecidosDisco,
      porcentajeIntegridad,
      veredicto,
      hallazgos: hallazgos.slice(0, 25),
    };

    this.ultimaReconciliacion = reporte;
    this.logger.log(
      `[RECONCILIACION_BOVEDA] Muestra=${auditados} | Íntegros=${integros} | Corruptos=${corruptosHash} | Ausentes=${desaparecidosDisco}`,
    );

    return reporte;
  }

  // ==========================================================================
  // 2. DATA QUALITY SCORE EN VIVO Y LISTAS DE SANEAMIENTO RÁPIDO
  // ==========================================================================
  async obtenerDataQualityScore(limiteSaneamiento = 15): Promise<ReporteDataQualityScore> {
    const limite = Math.min(Math.max(1, Number(limiteSaneamiento) || 15), 50);

    const resumenRows = await this.dataSource.query(`
      WITH base AS (
        SELECT
          e.id_expediente,
          (
            (p.curp IS NOT NULL AND length(trim(p.curp)) = 18)
            OR (
              COALESCE(p.origen_identidad, 'NACIONAL_CON_CURP') IN ('HISTORICO_SIN_CURP', 'EXTRANJERO')
              AND p.documento_alterno IS NOT NULL
            )
          ) AS ok_identidad,
          EXISTS (
            SELECT 1 FROM archivo_fisico.ubicacion_topografica u
            WHERE u.id_expediente = e.id_expediente
              AND u.fecha_baja IS NULL
              AND (u.estante IS NOT NULL OR u.caja IS NOT NULL)
          ) AS ok_topografia,
          EXISTS (
            SELECT 1 FROM archivo_fisico.archivo_digital a
            WHERE a.id_expediente = e.id_expediente
              AND a.fecha_baja IS NULL
              AND a.hash_sha256 ~ '^[a-fA-F0-9]{64}$'
          ) AS ok_digital,
          (
            e.folio_digital IS NOT NULL AND trim(e.folio_digital) <> ''
            AND e.generacion IS NOT NULL AND trim(e.generacion) <> ''
          ) AS ok_metadatos
        FROM academico.expediente e
        LEFT JOIN identidad.persona p ON p.id_persona = e.id_persona
        WHERE e.fecha_baja IS NULL
      )
      SELECT
        COUNT(*)::int AS total,
        COALESCE(ROUND(100.0 * AVG(CASE WHEN ok_identidad THEN 1 ELSE 0 END), 2), 100)::float AS pct_identidad,
        COALESCE(ROUND(100.0 * AVG(CASE WHEN ok_topografia THEN 1 ELSE 0 END), 2), 100)::float AS pct_topografia,
        COALESCE(ROUND(100.0 * AVG(CASE WHEN ok_digital THEN 1 ELSE 0 END), 2), 100)::float AS pct_digital,
        COALESCE(ROUND(100.0 * AVG(CASE WHEN ok_metadatos THEN 1 ELSE 0 END), 2), 100)::float AS pct_metadatos
      FROM base;
    `);

    const r = resumenRows?.[0] || {
      total: 0,
      pct_identidad: 100,
      pct_topografia: 100,
      pct_digital: 100,
      pct_metadatos: 100,
    };

    // Ponderación archivística: Identidad 30%, Digitalización SHA-256 30%, Topografía 25%, Metadatos 15%
    const scoreGlobalPct =
      Number(r.total) === 0
        ? 100
        : this.redondear(
            Number(r.pct_identidad) * 0.3 +
              Number(r.pct_digital) * 0.3 +
              Number(r.pct_topografia) * 0.25 +
              Number(r.pct_metadatos) * 0.15,
          );

    const clasificacion: ReporteDataQualityScore['clasificacion'] =
      scoreGlobalPct >= 95
        ? 'CLASE_MUNDIAL'
        : scoreGlobalPct >= 80
          ? 'ESTABLE'
          : scoreGlobalPct >= 60
            ? 'ATENCION'
            : 'CRITICO';

    const brechasRows = await this.dataSource.query(
      `
      WITH evaluados AS (
        SELECT
          e.id_expediente AS "idExpediente",
          e.num_control AS "numControl",
          TRIM(COALESCE(p.nombre, '') || ' ' || COALESCE(p.primer_apellido, '')) AS "titular",
          COALESCE(c.nombre, 'Sin carrera') AS "carrera",
          (
            (p.curp IS NOT NULL AND length(trim(p.curp)) = 18)
            OR (
              COALESCE(p.origen_identidad, 'NACIONAL_CON_CURP') IN ('HISTORICO_SIN_CURP', 'EXTRANJERO')
              AND p.documento_alterno IS NOT NULL
            )
          ) AS ok_identidad,
          EXISTS (
            SELECT 1 FROM archivo_fisico.ubicacion_topografica u
            WHERE u.id_expediente = e.id_expediente
              AND u.fecha_baja IS NULL
              AND (u.estante IS NOT NULL OR u.caja IS NOT NULL)
          ) AS ok_topografia,
          EXISTS (
            SELECT 1 FROM archivo_fisico.archivo_digital a
            WHERE a.id_expediente = e.id_expediente
              AND a.fecha_baja IS NULL
              AND a.hash_sha256 ~ '^[a-fA-F0-9]{64}$'
          ) AS ok_digital,
          (
            e.folio_digital IS NOT NULL AND trim(e.folio_digital) <> ''
            AND e.generacion IS NOT NULL AND trim(e.generacion) <> ''
          ) AS ok_metadatos,
          e.fecha_creacion
        FROM academico.expediente e
        LEFT JOIN identidad.persona p ON p.id_persona = e.id_persona
        LEFT JOIN configuracion.catalogo_carrera c ON c.id_carrera = e.id_carrera
        WHERE e.fecha_baja IS NULL
      )
      SELECT *
      FROM evaluados
      WHERE NOT (ok_identidad AND ok_topografia AND ok_digital AND ok_metadatos)
      ORDER BY (
        (CASE WHEN ok_identidad THEN 30 ELSE 0 END) +
        (CASE WHEN ok_digital THEN 30 ELSE 0 END) +
        (CASE WHEN ok_topografia THEN 25 ELSE 0 END) +
        (CASE WHEN ok_metadatos THEN 15 ELSE 0 END)
      ) ASC, fecha_creacion DESC
      LIMIT $1;
      `,
      [limite],
    );

    const saneamientoRapido: ExpedienteSaneamientoItem[] = (brechasRows || []).map((row: any) => {
      const brechas: string[] = [];
      let score = 0;
      if (row.ok_identidad) score += 30;
      else brechas.push('Sin CURP / doc. histórico');
      if (row.ok_digital) score += 30;
      else brechas.push('Sin PDF sellado SHA-256');
      if (row.ok_topografia) score += 25;
      else brechas.push('Sin ubicación topográfica');
      if (row.ok_metadatos) score += 15;
      else brechas.push('Falta folio digital o generación');

      return {
        idExpediente: row.idExpediente,
        numControl: row.numControl,
        titular: row.titular || 'Sin titular',
        carrera: row.carrera,
        brechas,
        scoreIndividualPct: score,
      };
    });

    return {
      totalExpedientesActivos: Number(r.total ?? 0),
      scoreGlobalPct,
      clasificacion,
      dimensiones: {
        identidadValidaPct: Number(r.pct_identidad ?? 100),
        ubicacionTopograficaPct: Number(r.pct_topografia ?? 100),
        respaldoDigitalSelladoPct: Number(r.pct_digital ?? 100),
        metadatosBaseCompletosPct: Number(r.pct_metadatos ?? 100),
      },
      saneamientoRapido,
    };
  }

  // ==========================================================================
  // 3. TABLERO EJECUTIVO LEAN SIX SIGMA (DMAIC) DESDE TIMESTAMPS REALES
  // ==========================================================================
  async obtenerTableroDmaic(ventanaDias = 30): Promise<TableroEjecutivoDmaic> {
    const dias = Math.min(Math.max(7, Number(ventanaDias) || 30), 365);

    const [titulacionStats, etapasRows, ritmoRows, dataQuality, soporteStats] =
      await Promise.all([
        this.dataSource.query(`
          SELECT
            COUNT(*) FILTER (WHERE estatus_actual <> 'FINALIZADO_ENTREGADO')::int AS activos,
            COUNT(*) FILTER (WHERE estatus_actual = 'FINALIZADO_ENTREGADO')::int AS finalizados,
            ROUND(
              AVG(EXTRACT(EPOCH FROM (fecha_actualizacion - fecha_creacion)) / 86400.0)
              FILTER (WHERE estatus_actual = 'FINALIZADO_ENTREGADO'),
              2
            )::float AS avg_dias,
            ROUND(
              (PERCENTILE_CONT(0.5) WITHIN GROUP (
                ORDER BY EXTRACT(EPOCH FROM (fecha_actualizacion - fecha_creacion)) / 86400.0
              ) FILTER (WHERE estatus_actual = 'FINALIZADO_ENTREGADO'))::numeric,
              2
            )::float AS p50_dias,
            ROUND(
              (PERCENTILE_CONT(0.95) WITHIN GROUP (
                ORDER BY EXTRACT(EPOCH FROM (fecha_actualizacion - fecha_creacion)) / 86400.0
              ) FILTER (WHERE estatus_actual = 'FINALIZADO_ENTREGADO'))::numeric,
              2
            )::float AS p95_dias
          FROM academico.tramite_titulacion;
        `),
        this.dataSource.query(`
          SELECT estatus_actual AS etapa, COUNT(*)::int AS cantidad
          FROM academico.tramite_titulacion
          GROUP BY estatus_actual
          ORDER BY cantidad DESC;
        `),
        this.dataSource.query(
          `
          SELECT
            (SELECT COUNT(*)::int FROM academico.expediente WHERE fecha_baja IS NULL) AS total_acervo,
            (SELECT COUNT(*)::int FROM academico.expediente
             WHERE fecha_baja IS NULL AND fecha_creacion >= NOW() - ($1::int || ' days')::interval) AS exp_ventana,
            (SELECT COUNT(*)::int FROM archivo_fisico.archivo_digital
             WHERE fecha_baja IS NULL AND fecha_creacion >= NOW() - ($1::int || ' days')::interval) AS pdf_ventana;
          `,
          [dias],
        ),
        this.obtenerDataQualityScore(15),
        this.consultarMttrSoporteSeguro(),
      ]);

    const tit = titulacionStats?.[0] || {};
    const rit = ritmoRows?.[0] || {};

    const totalAcervo = Number(rit.total_acervo ?? 0);
    const expVentana = Number(rit.exp_ventana ?? 0);
    const ritmoDiario = this.redondear(expVentana / dias);
    const faltantes = Math.max(0, this.META_ACERVO - totalAcervo);
    const diasEstimados =
      faltantes === 0 ? 0 : ritmoDiario > 0 ? Math.ceil(faltantes / ritmoDiario) : null;

    const httpDiag = this.telemetria.obtenerDiagnosticoGlobal(
      Number(process.env.HTTP_SLOW_THRESHOLD_MS || 800),
    );
    const fpyHttp = httpDiag.resumenEjecutivo.firstPassYieldPorcentaje;
    const integridadBoveda = this.ultimaReconciliacion?.porcentajeIntegridad ?? 100;

    // Índice compuesto de calidad -> DPMO y Nivel Sigma (tabla estándar Lean Six Sigma)
    const rendimientoCompuesto = (fpyHttp * 0.5 + integridadBoveda * 0.5) / 100;
    const dpmoEstimado = Math.max(0, Math.round((1 - rendimientoCompuesto) * 1_000_000));
    const nivelSigmaEstimado = this.calcularNivelSigmaAprox(dpmoEstimado);

    return {
      generadoEn: new Date().toISOString(),
      ventanaDias: dias,
      metaInstitucionalAcervo: this.META_ACERVO,
      calidadSixSigma: {
        firstPassYieldHttpPct: fpyHttp,
        integridadBovedaPct: integridadBoveda,
        dataQualityScorePct: dataQuality.scoreGlobalPct,
        nivelSigmaEstimado,
        dpmoEstimado,
      },
      flujoTitulacion: {
        totalTramitesActivos: Number(tit.activos ?? 0),
        totalFinalizados: Number(tit.finalizados ?? 0),
        cycleTimePromedioDias: tit.avg_dias !== null && tit.avg_dias !== undefined ? Number(tit.avg_dias) : null,
        cycleTimeMedianaDias: tit.p50_dias !== null && tit.p50_dias !== undefined ? Number(tit.p50_dias) : null,
        cycleTimeP95Dias: tit.p95_dias !== null && tit.p95_dias !== undefined ? Number(tit.p95_dias) : null,
        distribucionPorEtapa: (etapasRows || []).map((e: any) => ({
          etapa: e.etapa,
          cantidad: Number(e.cantidad),
        })),
      },
      soporteOperativo: soporteStats,
      ritmoDigitalizacion: {
        totalExpedientesAcervo: totalAcervo,
        avanceMetaPorcentaje: this.redondear((totalAcervo / this.META_ACERVO) * 100, 3),
        expedientesUltimos30Dias: expVentana,
        pdfsUltimos30Dias: Number(rit.pdf_ventana ?? 0),
        ritmoDiarioExpedientes: ritmoDiario,
        diasEstimadosParaMeta: diasEstimados,
      },
      dataQuality,
      ultimaReconciliacionBoveda: this.ultimaReconciliacion,
      circuitBreakers: this.circuitBreaker.obtenerEstadoCircuitos(),
    };
  }

  private async consultarMttrSoporteSeguro(): Promise<TableroEjecutivoDmaic['soporteOperativo']> {
    try {
      const rows = await this.dataSource.query(`
        SELECT
          COUNT(*) FILTER (WHERE UPPER(estatus) <> 'RESUELTO')::int AS abiertos,
          COUNT(*) FILTER (WHERE UPPER(estatus) = 'RESUELTO')::int AS resueltos,
          ROUND(
            AVG(EXTRACT(EPOCH FROM (fecha_actualizacion - fecha_creacion)) / 3600.0)
            FILTER (WHERE UPPER(estatus) = 'RESUELTO'),
            2
          )::float AS mttr_horas,
          ROUND(
            100.0 * COUNT(*) FILTER (
              WHERE UPPER(estatus) = 'RESUELTO'
                AND EXTRACT(EPOCH FROM (fecha_actualizacion - fecha_creacion)) <= 86400
            ) / NULLIF(COUNT(*) FILTER (WHERE UPPER(estatus) = 'RESUELTO'), 0),
            2
          )::float AS sla24h_pct
        FROM public.tickets_soporte;
      `);
      const s = rows?.[0] || {};
      return {
        ticketsAbiertos: Number(s.abiertos ?? 0),
        ticketsResueltos: Number(s.resueltos ?? 0),
        mttrPromedioHoras: s.mttr_horas != null ? Number(s.mttr_horas) : null,
        cumplimientoSla24hPct: s.sla24h_pct != null ? Number(s.sla24h_pct) : null,
      };
    } catch {
      return {
        ticketsAbiertos: 0,
        ticketsResueltos: 0,
        mttrPromedioHoras: null,
        cumplimientoSla24hPct: null,
      };
    }
  }

  calcularNivelSigmaAprox(dpmo: number): number {
    if (dpmo <= 3.4) return 6.0;
    if (dpmo <= 233) return 5.0;
    if (dpmo <= 6_210) return 4.0;
    if (dpmo <= 66_807) return 3.0;
    if (dpmo <= 308_537) return 2.0;
    return 1.5;
  }
}