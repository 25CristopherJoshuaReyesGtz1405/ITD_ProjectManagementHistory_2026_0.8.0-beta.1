import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

import { DocumentoEmitidoEntity } from './Entities/DocumentoEmitidoEntity.js';
import {
  FirmarDocumentoOficialDTO,
  RevocarDocumentoOficialDTO,
} from './DTOs/FePublicaDTOs.js';

@Injectable()
export class FePublicaService {
  private readonly logger = new Logger(FePublicaService.name);

  constructor(
    @InjectRepository(DocumentoEmitidoEntity)
    private readonly docRepo: Repository<DocumentoEmitidoEntity>,
    private readonly configService: ConfigService,
  ) {}

  private obtenerSecretoFirma(): string {
    const secreto = this.configService.get<string>('PDF_SIGNING_SECRET')?.trim();
    if (!secreto || secreto.length < 24) {
      this.logger.warn(
        'PDF_SIGNING_SECRET no está definido o es corto (<24 chars). Configúralo en .env antes de producción.',
      );
      return 'SIGAH_ITD_DEV_FALLBACK_SECRET_CAMBIAR_EN_ENV_2026';
    }
    return secreto;
  }

  private serializarCanonico(objeto: Record<string, any>): string {
    const llavesOrdenadas = Object.keys(objeto || {}).sort();
    const limpio: Record<string, any> = {};
    for (const k of llavesOrdenadas) {
      limpio[k] = objeto[k];
    }
    return JSON.stringify(limpio);
  }

  private calcularHmacSha256(cadenaOriginal: string): string {
    return crypto
      .createHmac('sha256', this.obtenerSecretoFirma())
      .update(cadenaOriginal, 'utf8')
      .digest('hex')
      .toUpperCase();
  }

  private compararHashesTiempoConstante(hashRecibido: string, hashAlmacenado: string): boolean {
    const a = Buffer.from(hashRecibido.trim().toUpperCase(), 'utf8');
    const b = Buffer.from(hashAlmacenado.trim().toUpperCase(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  /**
   * Firma y persiste un documento oficial antes de renderizar el PDF en el cliente.
   */
  async firmarYRegistrarDocumento(
    dto: FirmarDocumentoOficialDTO,
    emisor: { idUsuario: string; nombreCompleto: string },
    ipEmision: string,
  ) {
    const folioLimpio = dto.folio.trim().toUpperCase();
    const existente = await this.docRepo.findOne({ where: { folio: folioLimpio } });
    if (existente) {
      throw new ConflictException(
        `El folio oficial ${folioLimpio} ya fue sellado anteriormente. Genera un folio nuevo.`,
      );
    }

    const fechaIso = new Date().toISOString();
    const resumenSeguro = dto.resumenPublico || {};
    const formatoIso = dto.codigoFormatoIso.trim().toUpperCase();
    const referencia = dto.referenciaExpediente?.trim().toUpperCase() || 'GLOBAL';

    const cadenaOriginal = [
      '||3.0',
      'TECNM-ITD',
      formatoIso,
      folioLimpio,
      referencia,
      fechaIso,
      this.serializarCanonico(resumenSeguro),
      '||',
    ].join('|');

    const hashFirmaHmac = this.calcularHmacSha256(cadenaOriginal);

    const entidad = this.docRepo.create({
      folio: folioLimpio,
      codigoFormatoIso: formatoIso,
      tituloDocumento: dto.tituloDocumento.trim().toUpperCase(),
      referenciaExpediente: referencia,
      hashFirmaHmac,
      cadenaOriginal,
      resumenPublico: resumenSeguro,
      estatus: 'VIGENTE',
      emitidoPorId: emisor.idUsuario,
      emitidoPorNombre: emisor.nombreCompleto,
      ipEmision,
    });

    const guardado = await this.docRepo.save(entidad);

    const urlBasePublica = (
      this.configService.get<string>('FRONTEND_PUBLIC_URL') ||
      'http://localhost:4200'
    ).replace(/\/$/, '');

    return {
      idDocumentoEmitido: guardado.idDocumentoEmitido,
      folio: guardado.folio,
      codigoFormatoIso: guardado.codigoFormatoIso,
      hashFirmaHmac: guardado.hashFirmaHmac,
      cadenaOriginal: guardado.cadenaOriginal,
      fechaEmision: guardado.fechaEmision,
      estatus: guardado.estatus,
      urlVerificacionQr: `${urlBasePublica}/verificar/${encodeURIComponent(guardado.folio)}/${guardado.hashFirmaHmac}`,
    };
  }

  /**
   * Verificación Pública E2E estricta para el código QR.
   */
  async verificarDocumentoPublico(folio: string, hashRecibido: string) {
    const folioLimpio = decodeURIComponent(folio || '').trim().toUpperCase();
    const hashLimpio = decodeURIComponent(hashRecibido || '').trim().toUpperCase();

    if (!folioLimpio || !/^[A-F0-9]{64}$/.test(hashLimpio)) {
      throw new NotFoundException({
        codigo: 'DOCUMENTO_NO_ENCONTRADO',
        valido: false,
        mensaje:
          'El código QR no corresponde a un documento oficial emitido por el Instituto Tecnológico de Durango o fue alterado.',
      });
    }

    const doc = await this.docRepo.findOne({ where: { folio: folioLimpio } });
    if (!doc) {
      throw new NotFoundException({
        codigo: 'DOCUMENTO_NO_ENCONTRADO',
        valido: false,
        mensaje:
          'No existe ningún documento oficial registrado con el folio proporcionado.',
      });
    }

    // 1. Validamos que el hash del QR coincida en tiempo constante con el persistido
    const coincideAlmacenado = this.compararHashesTiempoConstante(
      hashLimpio,
      doc.hashFirmaHmac,
    );

    // 2. Recalculamos la firma HMAC desde la cadena original para detectar manipulación directa en BD
    const hashRecalculado = this.calcularHmacSha256(doc.cadenaOriginal);
    const integridadInternaOk = this.compararHashesTiempoConstante(
      doc.hashFirmaHmac,
      hashRecalculado,
    );

    if (!coincideAlmacenado || !integridadInternaOk) {
      throw new NotFoundException({
        codigo: 'SELLO_CRIPTOGRAFICO_ALTERADO',
        valido: false,
        mensaje:
          'El sello criptográfico del documento no coincide con el registro oficial. Posible alteración.',
      });
    }

    // 3. Si el documento existió pero fue revocado por Jefatura/Admin, devolvemos 409 Conflict
    if (doc.estatus === 'REVOCADO') {
      throw new ConflictException({
        codigo: 'DOCUMENTO_REVOCADO',
        valido: false,
        folio: doc.folio,
        codigoFormatoIso: doc.codigoFormatoIso,
        tituloDocumento: doc.tituloDocumento,
        fechaEmision: doc.fechaEmision,
        fechaRevocacion: doc.fechaRevocacion,
        motivoRevocacion: doc.motivoRevocacion,
        mensaje:
          'Este documento fue emitido originalmente por el ITD, pero se encuentra REVOCADO y sin validez oficial vigente.',
      });
    }

    return {
      valido: true,
      estatus: 'VIGENTE',
      veredicto: 'DOCUMENTO OFICIAL AUTÉNTICO Y VIGENTE',
      institucion:
        'Tecnológico Nacional de México • Instituto Tecnológico de Durango',
      dependencia: 'Departamento de Servicios Escolares',
      documento: {
        folio: doc.folio,
        codigoFormatoIso: doc.codigoFormatoIso,
        tituloDocumento: doc.tituloDocumento,
        fechaEmision: doc.fechaEmision,
        autoridadEmisora: doc.emitidoPorNombre,
        selloCriptograficoSha256: doc.hashFirmaHmac,
        resumenPublico: doc.resumenPublico,
      },
    };
  }

  /**
   * Revoca un documento emitido sin eliminarlo de PostgreSQL (trazabilidad histórica).
   */
  async revocarDocumento(
    folio: string,
    dto: RevocarDocumentoOficialDTO,
    responsableNombre: string,
  ) {
    const folioLimpio = folio.trim().toUpperCase();
    const doc = await this.docRepo.findOne({ where: { folio: folioLimpio } });

    if (!doc) {
      throw new NotFoundException(
        `No existe ningún documento emitido con el folio ${folioLimpio}.`,
      );
    }

    if (doc.estatus === 'REVOCADO') {
      throw new BadRequestException(
        `El documento ${folioLimpio} ya había sido revocado el ${doc.fechaRevocacion?.toISOString()}.`,
      );
    }

    doc.estatus = 'REVOCADO';
    doc.motivoRevocacion = dto.motivoRevocacion.trim();
    doc.revocadoPorNombre = responsableNombre;
    doc.fechaRevocacion = new Date();

    const actualizado = await this.docRepo.save(doc);
    this.logger.warn(
      `Documento oficial ${actualizado.folio} REVOCADO por ${responsableNombre}. Motivo: ${actualizado.motivoRevocacion}`,
    );

    return {
      folio: actualizado.folio,
      estatus: actualizado.estatus,
      fechaRevocacion: actualizado.fechaRevocacion,
      motivoRevocacion: actualizado.motivoRevocacion,
    };
  }

  async listarDocumentosEmitidos(limite: number = 50) {
    const tope = Math.min(Math.max(1, limite), 200);
    return this.docRepo.find({
      order: { fechaEmision: 'DESC' },
      take: tope,
      select: {
        idDocumentoEmitido: true,
        folio: true,
        codigoFormatoIso: true,
        tituloDocumento: true,
        referenciaExpediente: true,
        estatus: true,
        emitidoPorNombre: true,
        fechaEmision: true,
        fechaRevocacion: true,
        motivoRevocacion: true,
      },
    });
  }
}