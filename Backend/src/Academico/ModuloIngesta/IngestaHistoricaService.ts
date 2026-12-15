import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import * as XLSX from 'xlsx';
import * as crypto from 'crypto';
import * as fsPromises from 'fs/promises';
import * as path from 'path';

import {
  CatalogoCarreraMin,
  FilaExcelNormalizada,
  clasificarFilaHistoricaExcel,
} from './ClasificadorHistoricoExcel.js';

export interface ResumenHojaDryRun {
  hoja: string;
  totalFilas: number;
  validas: number;
  duplicadas: number;
  rechazadas: number;
  bajasDetectadas: number;
  trasladosDetectados: number;
  conBachillerato: number;
}

export interface ReporteDryRunIngesta {
  tokenDryRun: string;
  nombreArchivo: string;
  expiraEn: string;
  resumenGlobal: {
    totalHojasLeidas: number;
    totalFilasEvaluadas: number;
    listasParaImportar: number;
    duplicadasEnExcel: number;
    yaExistentesEnBd: number;
    rechazadasPorError: number;
    conAdvertencias: number;
    bajasDetectadas: number;
    trasladosDetectados: number;
    conControlBachillerato: number;
  };
  resumenPorHoja: ResumenHojaDryRun[];
  muestraValidas: FilaExcelNormalizada[];
  incidencias: Array<{
    hoja: string;
    filaNumero: number;
    numControl: string;
    tipo: 'ERROR' | 'DUPLICADO_EXCEL' | 'YA_EXISTE_BD' | 'ADVERTENCIA';
    detalle: string;
  }>;
}

@Injectable()
export class IngestaHistoricaService {
  private readonly logger = new Logger(IngestaHistoricaService.name);
  private readonly DIR_STAGING = path.resolve(process.cwd(), 'temp_uploads', 'ingesta_dryrun');

  constructor(
    private readonly dataSource: DataSource,
    @InjectQueue('ingesta-historica-queue') private readonly ingestaQueue: Queue,
  ) {}

  async ejecutarDryRun(
    buffer: Buffer,
    nombreArchivo: string,
    idCarreraFallback = 1,
  ): Promise<ReporteDryRunIngesta> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('El archivo cargado está vacío.');
    }

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(buffer, { type: 'buffer', raw: false });
    } catch {
      throw new BadRequestException(
        'No se pudo leer el archivo. Sube un libro válido de Excel (.xlsx / .xls) o CSV.',
      );
    }

    if (!workbook.SheetNames?.length) {
      throw new BadRequestException('El archivo Excel no contiene hojas con datos.');
    }

    const carrerasRows = await this.dataSource.query(
      `SELECT id_carrera AS "idCarrera", clave, nombre FROM configuracion.catalogo_carrera WHERE activo = true ORDER BY id_carrera ASC`,
    );
    const catalogoCarreras: CatalogoCarreraMin[] = carrerasRows || [];

    const todasLasFilas: FilaExcelNormalizada[] = [];
    const resumenPorHoja: ResumenHojaDryRun[] = [];

    for (const nombreHoja of workbook.SheetNames) {
      const hoja = workbook.Sheets[nombreHoja];
      const filasCrudas = XLSX.utils.sheet_to_json<Record<string, unknown>>(hoja, {
        defval: '',
        blankrows: false,
      });

      if (filasCrudas.length === 0) continue;

      const contHoja: ResumenHojaDryRun = {
        hoja: nombreHoja,
        totalFilas: filasCrudas.length,
        validas: 0,
        duplicadas: 0,
        rechazadas: 0,
        bajasDetectadas: 0,
        trasladosDetectados: 0,
        conBachillerato: 0,
      };

      filasCrudas.forEach((raw, idx) => {
        const normalizada = clasificarFilaHistoricaExcel(
          raw,
          nombreHoja,
          idx + 2, // +2 considerando encabezado en fila 1
          catalogoCarreras,
          idCarreraFallback,
        );
        todasLasFilas.push(normalizada);
      });

      resumenPorHoja.push(contHoja);
    }

    if (todasLasFilas.length === 0) {
      throw new BadRequestException('No se encontraron registros en ninguna hoja del archivo.');
    }

    // Consultar matrículas existentes en PostgreSQL en una sola consulta indexada
    const controlesCandidatos = Array.from(
      new Set(todasLasFilas.filter((f) => f.numControl).map((f) => f.numControl.toUpperCase())),
    );
    const existentesSet = new Set<string>();

    if (controlesCandidatos.length > 0) {
      const existentesRows = await this.dataSource.query(
        `SELECT UPPER(num_control) AS nc FROM academico.expediente WHERE fecha_baja IS NULL AND UPPER(num_control) = ANY($1::text[])`,
        [controlesCandidatos],
      );
      for (const r of existentesRows) existentesSet.add(String(r.nc));
    }

    const vistosEnExcel = new Set<string>();
    const filasListas: FilaExcelNormalizada[] = [];
    const incidencias: ReporteDryRunIngesta['incidencias'] = [];

    let duplicadasEnExcel = 0;
    let yaExistentesEnBd = 0;
    let rechazadasPorError = 0;
    let conAdvertencias = 0;
    let bajasDetectadas = 0;
    let trasladosDetectados = 0;
    let conControlBachillerato = 0;

    const mapaHojas = new Map(resumenPorHoja.map((h) => [h.hoja, h]));

    for (const fila of todasLasFilas) {
      const resumenH = mapaHojas.get(fila.hoja)!;

      if (fila.errores.length > 0) {
        rechazadasPorError += 1;
        resumenH.rechazadas += 1;
        incidencias.push({
          hoja: fila.hoja,
          filaNumero: fila.filaNumero,
          numControl: fila.numControl || 'S/N',
          tipo: 'ERROR',
          detalle: fila.errores.join(' '),
        });
        continue;
      }

      if (vistosEnExcel.has(fila.numControl)) {
        duplicadasEnExcel += 1;
        resumenH.duplicadas += 1;
        incidencias.push({
          hoja: fila.hoja,
          filaNumero: fila.filaNumero,
          numControl: fila.numControl,
          tipo: 'DUPLICADO_EXCEL',
          detalle: 'Matrícula repetida dentro del mismo archivo Excel.',
        });
        continue;
      }
      vistosEnExcel.add(fila.numControl);

      if (existentesSet.has(fila.numControl)) {
        yaExistentesEnBd += 1;
        resumenH.duplicadas += 1;
        incidencias.push({
          hoja: fila.hoja,
          filaNumero: fila.filaNumero,
          numControl: fila.numControl,
          tipo: 'YA_EXISTE_BD',
          detalle: 'La matrícula ya existe activa en PostgreSQL (se omitirá para no sobrescribir).',
        });
        continue;
      }

      if (fila.advertencias.length > 0) {
        conAdvertencias += 1;
        incidencias.push({
          hoja: fila.hoja,
          filaNumero: fila.filaNumero,
          numControl: fila.numControl,
          tipo: 'ADVERTENCIA',
          detalle: fila.advertencias.join(' '),
        });
      }

      if (fila.idEstatus === 3) {
        bajasDetectadas += 1;
        resumenH.bajasDetectadas += 1;
      }
      if (fila.motivoClasificacion === 'TRASLADO') {
        trasladosDetectados += 1;
        resumenH.trasladosDetectados += 1;
      }
      if (fila.numControlBachillerato) {
        conControlBachillerato += 1;
        resumenH.conBachillerato += 1;
      }

      resumenH.validas += 1;
      filasListas.push(fila);
    }

    // Guardar lote validado en staging temporal (30 minutos)
    const tokenDryRun = `dry_${crypto.randomBytes(12).toString('hex')}`;
    const expiraEn = new Date(Date.now() + 30 * 60_000).toISOString();
    await fsPromises.mkdir(this.DIR_STAGING, { recursive: true });
    await fsPromises.writeFile(
      path.join(this.DIR_STAGING, `${tokenDryRun}.json`),
      JSON.stringify({ tokenDryRun, nombreArchivo, expiraEn, filasListas }),
      'utf8',
    );

    return {
      tokenDryRun,
      nombreArchivo,
      expiraEn,
      resumenGlobal: {
        totalHojasLeidas: resumenPorHoja.length,
        totalFilasEvaluadas: todasLasFilas.length,
        listasParaImportar: filasListas.length,
        duplicadasEnExcel,
        yaExistentesEnBd,
        rechazadasPorError,
        conAdvertencias,
        bajasDetectadas,
        trasladosDetectados,
        conControlBachillerato,
      },
      resumenPorHoja,
      muestraValidas: filasListas.slice(0, 20),
      incidencias: incidencias.slice(0, 150),
    };
  }

  async confirmarIngestaEnBullMq(tokenDryRun: string, idUsuarioEjecuta: string) {
    const tokenSeguro = path.basename(String(tokenDryRun || '').trim());
    if (!/^dry_[a-f0-9]{24}$/.test(tokenSeguro)) {
      throw new BadRequestException('Token de simulación Dry-Run inválido.');
    }

    const rutaStaging = path.join(this.DIR_STAGING, `${tokenSeguro}.json`);
    let contenido: { nombreArchivo: string; expiraEn: string; filasListas: FilaExcelNormalizada[] };
    try {
      const raw = await fsPromises.readFile(rutaStaging, 'utf8');
      contenido = JSON.parse(raw);
    } catch {
      throw new NotFoundException(
        'La simulación Dry-Run expiró o ya fue procesada. Sube el archivo nuevamente.',
      );
    }

    if (Date.now() > new Date(contenido.expiraEn).getTime()) {
      await fsPromises.unlink(rutaStaging).catch(() => undefined);
      throw new BadRequestException('La simulación Dry-Run expiró (máximo 30 min).');
    }

    if (!contenido.filasListas.length) {
      throw new BadRequestException('No hay registros válidos pendientes de importar en este lote.');
    }

    const job = await this.ingestaQueue.add(
      'procesar-lote-historico',
      {
        rutaStaging,
        nombreArchivo: contenido.nombreArchivo,
        totalRegistros: contenido.filasListas.length,
        idUsuarioEjecuta,
      },
      {
        attempts: 2,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: { age: 3600 },
      },
    );

    this.logger.log(
      `[INGESTA_HISTORICA] Job #${job.id} encolado | ${contenido.filasListas.length} expedientes desde "${contenido.nombreArchivo}".`,
    );

    return {
      jobId: String(job.id),
      totalEncolados: contenido.filasListas.length,
      estado: 'ENCOLADO',
    };
  }

  async consultarEstadoJob(jobId: string) {
    const job = await this.ingestaQueue.getJob(jobId);
    if (!job) {
      throw new NotFoundException(`No se encontró el proceso de ingesta #${jobId}.`);
    }

    const estado = await job.getState();
    return {
      jobId: String(job.id),
      estado,
      progreso: job.progress,
      resultado: job.returnvalue ?? null,
      error: job.failedReason ?? null,
    };
  }
}