import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  NotFoundException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiBody,
  ApiConsumes,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';

import { PrestamoService } from '../ModuloPrestamo/PrestamoService.js';
import { OcrPdfService } from './OcrPdfService.js';
import { UsuarioEntity } from '../../IdentidadActiva/Entities/UsuarioEntity.js';
import { ArchivoDigitalEntity } from '../Entities/ArchivoDigitalEntity.js';
import { SubirArchivoDigitalDTO } from '../DTOs/SubirArchivoDigitalDTO.js';
import { ValidadorFirmaArchivoPipe } from '../Pipes/ValidadorFirmaArchivoPipe.js';

@ApiTags('Digitalización del Archivo Físico')
@ApiBearerAuth()
@Controller('api/v3/archivo-fisico/digitalizacion')
export class DigitalizacionController {
  constructor(
    private readonly prestamoService: PrestamoService,
    private readonly ocrPdfService: OcrPdfService,
    @InjectRepository(UsuarioEntity)
    private readonly usuarioRepo: Repository<UsuarioEntity>,
    @InjectRepository(ArchivoDigitalEntity)
    private readonly archivoDigitalRepo: Repository<ArchivoDigitalEntity>,
    @InjectQueue('digitalizacion-queue')
    private readonly digitalizacionQueue: Queue,
    private readonly configService: ConfigService,
  ) {}

  @Post('escanear-ocr-preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Escaneo automático inmediato de caracteres OCR al seleccionar o soltar un PDF (pre-digitalización)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { archivo: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(FileInterceptor('archivo'))
  async escanearOcrPreviewPdf(
    @UploadedFile(new ValidadorFirmaArchivoPipe())
    archivoForense: Express.Multer.File,
  ) {
    const resultadoOcr = await this.ocrPdfService.analizarBufferPdf(
      archivoForense.buffer,
      archivoForense.originalname,
    );
    return {
      status: 'success',
      mensaje: 'Escaneo OCR ejecutado sobre el documento PDF.',
      data: {
        nombreArchivo: archivoForense.originalname,
        pesoBytes: archivoForense.size,
        ...resultadoOcr,
      },
    };
  }

  @Post('digitalizar')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary:
      'Ventanilla/Titulación/Admin: Encolar documento digitalizado en BullMQ (202 Accepted)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        idExpediente: { type: 'string', format: 'uuid' },
        idTipoArchivo: { type: 'number' },
        observaciones: { type: 'string' },
        archivo: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('archivo'))
  async subirDocumentoDigital(
    @Body() dto: SubirArchivoDigitalDTO,
    @UploadedFile(new ValidadorFirmaArchivoPipe())
    archivoForense: Express.Multer.File,
    @Req() req: any,
  ) {
    const emailFirebase = req.user?.email;
    if (!emailFirebase)
      throw new UnauthorizedException('Firma criptográfica inválida.');

    const usuarioSube = await this.usuarioRepo.findOne({
      where: { email: emailFirebase, fechaBaja: IsNull() },
    });
    if (!usuarioSube)
      throw new UnauthorizedException(
        'Usuario no autorizado para digitalizar.',
      );

    const tempFolder = this.configService.get<string>(
      'STORAGE_TEMP_PATH',
      'temp_uploads',
    );
    const directorioTemporal = path.resolve(process.cwd(), tempFolder);
    await fsPromises.mkdir(directorioTemporal, { recursive: true });

    const nombreUnico = `${Date.now()}-${archivoForense.originalname.replace(/\s+/g, '_')}`;
    const rutaTemporal = path.join(directorioTemporal, nombreUnico);
    await fsPromises.writeFile(rutaTemporal, archivoForense.buffer);

    await this.digitalizacionQueue.add(
      'procesar-pdf',
      {
        idExpediente: dto.idExpediente,
        idTipoArchivo: dto.idTipoArchivo,
        idUsuarioSube: usuarioSube.idUsuario,
        rutaTemporal,
        nombreOriginal: archivoForense.originalname,
        mimetype: archivoForense.mimetype,
      },
      { jobId: nombreUnico },
    );

    return {
      status: 'procesando',
      mensaje:
        'Escudo superado. El documento ha sido encolado exitosamente para su carga segura y extracción OCR.',
      jobId: nombreUnico,
    };
  }

  @Get('trabajos/:jobId/estado')
  @ApiOperation({
    summary: 'Consultar estado real del trabajo BullMQ + resultado OCR',
  })
  async consultarEstadoTrabajo(@Param('jobId') jobId: string) {
    const job = await this.digitalizacionQueue.getJob(jobId);
    if (!job) {
      return {
        status: 'success',
        data: { jobId, estado: 'COMPLETADO_O_PURGADO', resultado: null },
      };
    }

    const estadoRaw = await job.getState();
    return {
      status: 'success',
      data: {
        jobId,
        estado: estadoRaw, // waiting | active | completed | failed
        resultado: job.returnvalue || null,
        error: job.failedReason || null,
      },
    };
  }

  @Get('archivo/:idArchivo/ocr')
  @ApiOperation({
    summary:
      'Consultar caracteres OCR indexados en PostgreSQL para un PDF de la Bóveda',
  })
  async obtenerTextoOcrDeArchivo(@Param('idArchivo') idArchivo: string) {
    const archivo = await this.archivoDigitalRepo
      .createQueryBuilder('archivo')
      .leftJoinAndSelect('archivo.tipoArchivo', 'tipoArchivo')
      .addSelect('archivo.contenidoTexto')
      .where('archivo.idArchivo = :idArchivo', { idArchivo })
      .andWhere('archivo.fechaBaja IS NULL')
      .getOne();

    if (!archivo) {
      throw new NotFoundException(
        'El archivo digital no existe o fue dado de baja.',
      );
    }

    const texto = String(archivo.contenidoTexto || '').trim();
    const palabras = texto ? texto.split(/\s+/).filter(Boolean).length : 0;

    return {
      status: 'success',
      data: {
        idArchivo: archivo.idArchivo,
        nombreOriginal: archivo.nombreOriginal,
        tipoDocumento: archivo.tipoArchivo?.nombre || 'Documento Oficial',
        hashSha256: archivo.hashSha256,
        caracteresExtraidos: texto.length,
        palabrasDetectadas: palabras,
        contenidoTexto: texto,
      },
    };
  }

  @Get('visor/:idExpediente/:nombreArchivo')
  @ApiOperation({
    summary:
      'Proxy Seguro: Renderizar PDF directamente desde la Bóveda Local (Sharded + Legacy)',
  })
  async verDocumentoDigitalizado(
    @Param('idExpediente') idExpediente: string,
    @Param('nombreArchivo') nombreArchivo: string,
    @Res() res: Response,
  ) {
    const idSeguro = path.basename(idExpediente);
    const nombreSeguro = path.basename(nombreArchivo);
    const hotFolder = this.configService.get<string>(
      'STORAGE_HOT_PATH',
      'boveda_local_itd',
    );
    const baseBoveda = path.resolve(process.cwd(), hotFolder);

    const hex = idSeguro.replace(/[^a-fA-F0-9]/g, '').toLowerCase();
    const candidatas = [
      ...(hex.length >= 4
        ? [
            path.resolve(
              baseBoveda,
              hex.slice(0, 2),
              hex.slice(2, 4),
              idSeguro,
              nombreSeguro,
            ),
          ]
        : []),
      path.resolve(baseBoveda, idSeguro, nombreSeguro),
    ];

    let rutaEncontrada: string | null = null;
    for (const candidata of candidatas) {
      if (!candidata.startsWith(baseBoveda + path.sep)) continue;
      try {
        await fsPromises.access(candidata, fs.constants.F_OK);
        rutaEncontrada = candidata;
        break;
      } catch {
        continue; // Prueba la siguiente ruta candidata (ej. ruta legacy)
      }
    }

    if (!rutaEncontrada) {
      throw new NotFoundException(
        'Falla forense: El documento no se encuentra físicamente en la bóveda.',
      );
    }

    res.sendFile(rutaEncontrada);
  }

  @Get('expediente/:numeroControl/documentos')
  @ApiOperation({
    summary: 'Listar documentos digitalizados mediante Número de Control',
  })
  async listarDocumentosDeExpediente(
    @Param('numeroControl') numeroControl: string,
  ) {
    const acervoDocumental =
      await this.prestamoService.obtenerDocumentosPorControl_Op(numeroControl);

    if (!acervoDocumental) {
      throw new NotFoundException(
        `Validación fallida: No se localizó ningún expediente activo con el Número de Control [${numeroControl}].`,
      );
    }

    return {
      status: 'success',
      mensaje: 'Acervo documental recuperado exitosamente.',
      data: acervoDocumental,
    };
  }
}
