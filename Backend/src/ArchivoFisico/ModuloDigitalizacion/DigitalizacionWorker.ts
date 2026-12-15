import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';

import { DriveService } from './DriveService.js';
import { ArchivoDigitalEntity } from '../Entities/ArchivoDigitalEntity.js';
import { ExpedienteService } from '../../Academico/ModuloExpediente/ExpedienteService.js';
import { OcrPdfService } from './OcrPdfService.js';

@Processor('digitalizacion-queue')
export class DigitalizacionWorker extends WorkerHost {
  private readonly logger = new Logger(DigitalizacionWorker.name);

  constructor(
    private readonly driveService: DriveService,
    private readonly expedienteService: ExpedienteService,
    private readonly configService: ConfigService,
    @InjectRepository(ArchivoDigitalEntity)
    private readonly archivoDigitalRepo: Repository<ArchivoDigitalEntity>,
    @Optional() private readonly ocrPdfService?: OcrPdfService,
  ) {
    super();
  }

  private async existeArchivo(ruta: string): Promise<boolean> {
    try {
      await fsPromises.access(ruta, fs.constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Mueve un archivo de forma atómica incluso entre distintos volúmenes Docker (overlay2 -> volume).
   */
  private async moverArchivoSeguroEntreVolumenes(
    rutaOrigen: string,
    rutaDestino: string,
  ): Promise<void> {
    await fsPromises.mkdir(path.dirname(rutaDestino), { recursive: true });

    try {
      await fsPromises.rename(rutaOrigen, rutaDestino);
    } catch (err: any) {
      if (err?.code !== 'EXDEV') {
        throw err;
      }

      const rutaTmpDestino = `${rutaDestino}.tmp-${Date.now()}-${process.pid}`;
      try {
        await fsPromises.copyFile(rutaOrigen, rutaTmpDestino);
        await fsPromises.rename(rutaTmpDestino, rutaDestino);
      } catch (copyErr) {
        await fsPromises.unlink(rutaTmpDestino).catch(() => undefined);
        throw copyErr;
      }

      await fsPromises.unlink(rutaOrigen).catch(() => undefined);
    }
  }

  /**
   * Calcula SHA-256 por streaming (uso mínimo de RAM, sin bloquear el Event Loop).
   */
  private calcularHashSha256Stream(rutaArchivo: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(rutaArchivo);
      stream.on('data', chunk => hash.update(chunk));
      stream.on('error', err => reject(err));
      stream.on('end', () => resolve(hash.digest('hex')));
    });
  }

  async process(job: Job<any, any, string>): Promise<any> {
    const {
      idExpediente,
      idTipoArchivo,
      idUsuarioSube,
      rutaTemporal,
      nombreOriginal,
    } = job.data;

    const nombreSeguro = path.basename(String(nombreOriginal || '').trim());
    if (!nombreSeguro || nombreSeguro === '.' || nombreSeguro === '..') {
      throw new Error('Nombre de archivo inválido para inyección en bóveda.');
    }

    this.logger.log(
      `[WORKER - BÓVEDA] Job #${job.id} | Iniciando inyección local para Expediente: ${idExpediente}`,
    );

    try {
      // 1. Preparar destino seguro dentro de la Bóveda Caliente
      const hotFolder = this.configService.get<string>('STORAGE_HOT_PATH', 'boveda_local_itd');
      const bovedaBase = path.resolve(process.cwd(), hotFolder);
      const segmentosShard = this.calcularSubrutaShardExpediente(idExpediente);
      const bovedaLocalPath = path.resolve(bovedaBase, ...segmentosShard);
      const rutaPermanenteLocal = path.resolve(bovedaLocalPath, nombreSeguro);

      if (!rutaPermanenteLocal.startsWith(bovedaLocalPath + path.sep)) {
        throw new Error('Ruta destino fuera de los límites autorizados de la bóveda.');
      }

      await fsPromises.mkdir(bovedaLocalPath, { recursive: true });

      // 2. Movimiento idempotente (soporta EXDEV y reintentos si el PDF ya estaba en destino)
      const existeEnTemporal = await this.existeArchivo(rutaTemporal);
      const existeEnDestino = await this.existeArchivo(rutaPermanenteLocal);

      if (existeEnTemporal) {
        await this.moverArchivoSeguroEntreVolumenes(
          rutaTemporal,
          rutaPermanenteLocal,
        );
      } else if (!existeEnDestino) {
        throw new Error(
          `El archivo temporal ${rutaTemporal} no existe y tampoco se encuentra en la bóveda destino.`,
        );
      }

      // 3. Metadatos reales + Huella criptográfica SHA-256
      const [statsArchivo, hashSha256] = await Promise.all([
        fsPromises.stat(rutaPermanenteLocal),
        this.calcularHashSha256Stream(rutaPermanenteLocal),
      ]);

      const urlLocal = `/api/v3/archivo-fisico/digitalizacion/visor/${idExpediente}/${encodeURIComponent(nombreSeguro)}`;
      const carpetaRelativa = hotFolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      const rutaRelativaBd = `${carpetaRelativa}/${segmentosShard.join('/')}/${nombreSeguro}`;

      // 4. Persistencia idempotente en PostgreSQL (evita filas duplicadas ante reintentos de OCR)
      let archivoGuardado = await this.archivoDigitalRepo.findOne({
        where: {
          rutaLocal: rutaRelativaBd,
          expediente: { idExpediente },
        },
      });

      if (!archivoGuardado) {
        const nuevoArchivoDigital = this.archivoDigitalRepo.create({
          nombreOriginal: nombreSeguro,
          rutaLocal: rutaRelativaBd,
          usuarioSubio: { idUsuario: idUsuarioSube },
          expediente: { idExpediente },
          tipoArchivo: { idTipoArchivo },
          pesoBytes: statsArchivo.size.toString(),
          hashSha256,
          fechaCreacion: new Date(),
        });
        archivoGuardado = await this.archivoDigitalRepo.save(nuevoArchivoDigital);
      } else if (archivoGuardado.hashSha256 === 'calculo_pendiente') {
        archivoGuardado.hashSha256 = hashSha256;
        archivoGuardado.pesoBytes = statsArchivo.size.toString();
        archivoGuardado = await this.archivoDigitalRepo.save(archivoGuardado);
      }

      // 5. Extracción de texto OCR (Capa nativa + refuerzo óptico automático para PDFs escaneados)
      const resultadoOcrBase = await this.expedienteService.extraerTextoYGuardar(
        archivoGuardado.idArchivo,
        rutaPermanenteLocal,
      );

      let caracteresExtraidos = resultadoOcrBase?.caracteresExtraidos ?? 0;
      let paginasLeidas = resultadoOcrBase?.paginasLeidas ?? 1;
      let metodoOcr = 'CAPA_TEXTO_PDF';

      if (caracteresExtraidos < 30 && this.ocrPdfService) {
        const bufferPdf = await fsPromises.readFile(rutaPermanenteLocal);
        const ocrReforzado = await this.ocrPdfService.analizarBufferPdf(bufferPdf, nombreSeguro);
        if (ocrReforzado.caracteresExtraidos > caracteresExtraidos) {
          await this.archivoDigitalRepo.update(archivoGuardado.idArchivo, {
            contenidoTexto: ocrReforzado.textoExtraido,
          });
          caracteresExtraidos = ocrReforzado.caracteresExtraidos;
          paginasLeidas = ocrReforzado.paginasLeidas;
          metodoOcr = ocrReforzado.metodoUsado;
        }
      }

      this.logger.log(
        `[WORKER] Guardado exitoso | Job #${job.id} | SHA-256: ${hashSha256.slice(0, 12)}... | OCR: ${caracteresExtraidos} chars (${metodoOcr})`,
      );

      return {
        status: 'completado',
        idArchivo: archivoGuardado.idArchivo,
        hashSha256,
        urlLocal,
        ocr: {
          paginasLeidas,
          caracteresExtraidos,
          metodoOcr,
        },
      };
    } catch (error) {
      this.logger.error(
        `[WORKER] Falla en Job #${job.id} | Expediente ${idExpediente}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Genera sharding jerárquico de 2 niveles (ej. 5a/8f/5a8f567c-...) para evitar
   * degradación del sistema de archivos con 60,000+ directorios planos.
   */
  private calcularSubrutaShardExpediente(idExpediente: string): string[] {
    const limpio = path.basename(String(idExpediente || '').trim());
    const hex = limpio.replace(/[^a-fA-F0-9]/g, '').toLowerCase();
    if (hex.length >= 4) {
      return [hex.slice(0, 2), hex.slice(2, 4), limpio];
    }
    return ['misc', '00', limpio];
  }
}