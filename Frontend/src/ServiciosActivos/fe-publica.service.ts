import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';

export interface SolicitudFirmaDocumentoDTO {
  folio: string;
  codigoFormatoIso: string;
  tituloDocumento: string;
  referenciaExpediente?: string;
  resumenPublico?: Record<string, string | number | boolean>;
}

export interface RespuestaFirmaDocumento {
  idDocumentoEmitido: string;
  folio: string;
  codigoFormatoIso: string;
  hashFirmaHmac: string;
  cadenaOriginal: string;
  fechaEmision: string;
  estatus: 'VIGENTE' | 'REVOCADO';
  urlVerificacionQr: string;
}

export interface DocumentoEmitidoListadoItem {
  idDocumentoEmitido: string;
  folio: string;
  codigoFormatoIso: string;
  tituloDocumento: string;
  referenciaExpediente: string | null;
  estatus: 'VIGENTE' | 'REVOCADO';
  emitidoPorNombre: string;
  fechaEmision: string;
  fechaRevocacion: string | null;
  motivoRevocacion: string | null;
}

export interface ResultadoVerificacionQrPublica {
  valido: boolean;
  estatus: 'VIGENTE';
  veredicto: string;
  institucion: string;
  dependencia: string;
  documento: {
    folio: string;
    codigoFormatoIso: string;
    tituloDocumento: string;
    fechaEmision: string;
    autoridadEmisora: string;
    selloCriptograficoSha256: string;
    resumenPublico: Record<string, string | number | boolean>;
  };
}

@Injectable({
  providedIn: 'root'
})
export class FePublicaService {
  private readonly http = inject(HttpClient);
  private readonly API_BASE = `${environment.apiUrl.replace(/\/$/, '')}/api/v3`;

  /**
   * Solicita al servidor la firma criptográfica HMAC-SHA256 y su registro inmutable en PostgreSQL.
   */
  firmarDocumentoOficial(
    dto: SolicitudFirmaDocumentoDTO
  ): Observable<RespuestaFirmaDocumento> {
    return this.http
      .post<{ status: string; mensaje: string; data: RespuestaFirmaDocumento }>(
        `${this.API_BASE}/documentos-emitidos/firmar`,
        dto
      )
      .pipe(map(res => res.data));
  }

  /**
   * Consulta pública (sin JWT) para validar un código QR escaneado.
   */
  verificarDocumentoPorQr(
    folio: string,
    hashFirmaHmac: string
  ): Observable<ResultadoVerificacionQrPublica> {
    const f = encodeURIComponent(folio.trim().toUpperCase());
    const h = encodeURIComponent(hashFirmaHmac.trim().toUpperCase());
    return this.http
      .get<{ status: string; data: ResultadoVerificacionQrPublica }>(
        `${this.API_BASE}/publico/verificar/${f}/${h}`
      )
      .pipe(map(res => res.data));
  }

  /**
   * Lista documentos emitidos para supervisión de Jefatura / Admin.
   */
  listarDocumentosEmitidos(
    limite: number = 50
  ): Observable<DocumentoEmitidoListadoItem[]> {
    return this.http
      .get<{ status: string; data: DocumentoEmitidoListadoItem[] }>(
        `${this.API_BASE}/documentos-emitidos`,
        { params: { limite: String(limite) } }
      )
      .pipe(map(res => res.data || []));
  }

  /**
   * Revoca un documento emitido sin eliminarlo de la base de datos.
   */
  revocarDocumentoEmitido(
    folio: string,
    motivoRevocacion: string
  ): Observable<{
    folio: string;
    estatus: 'REVOCADO';
    fechaRevocacion: string;
    motivoRevocacion: string;
  }> {
    const f = encodeURIComponent(folio.trim().toUpperCase());
    return this.http
      .patch<{ status: string; mensaje: string; data: any }>(
        `${this.API_BASE}/documentos-emitidos/${f}/revocar`,
        { motivoRevocacion: motivoRevocacion.trim() }
      )
      .pipe(map(res => res.data));
  }
}