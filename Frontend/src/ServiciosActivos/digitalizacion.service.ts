import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import {
  AcervoDocumentalExpediente,
  RespuestaApi
} from '../ModelosActivos/ModelosAplicacion.model';

export interface RespuestaEncoladoDigitalizacion {
  status: 'procesando' | 'success';
  mensaje: string;
  jobId: string;
}

export interface SolicitudSubidaDigitalDTO {
  idExpediente: string;
  idTipoArchivo: number;
  observaciones?: string;
  archivo: File;
}

export interface ResultadoOcrPreviewPdf {
  nombreArchivo: string;
  pesoBytes: number;
  paginasLeidas: number;
  caracteresExtraidos: number;
  palabrasDetectadas: number;
  metodoUsado: 'CAPA_TEXTO_PDF' | 'OCR_OPTICO_TESSERACT' | 'SOLO_IMAGEN_SIN_MOTOR_OCR';
  requiereOcrOptico: boolean;
  textoExtraido: string;
  vistaPrevia: string;
  matriculasDetectadas: string[];
  curpsDetectadas: string[];
  tipoDocumentoSugerido: {
    idTipoArchivo: number;
    nombre: string;
    confianza: 'ALTA' | 'MEDIA' | 'BAJA';
    origen?: 'TEXTO_OCR' | 'NOMBRE_ARCHIVO';
  } | null;
  diagnosticoOcr?: string;
}

export interface TextoOcrArchivoBoveda {
  idArchivo: string;
  nombreOriginal: string;
  tipoDocumento: string;
  hashSha256: string;
  caracteresExtraidos: number;
  palabrasDetectadas: number;
  contenidoTexto: string;
}

export interface EstadoTrabajoBullMq {
  jobId: string;
  estado: 'waiting' | 'active' | 'completed' | 'failed' | 'COMPLETADO_O_PURGADO' | string;
  resultado?: {
    idArchivo?: string;
    hashSha256?: string;
    ocr?: { paginasLeidas: number; caracteresExtraidos: number; metodoOcr: string };
  } | null;
  error?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class DigitalizacionService {
  private http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/api/v3/archivo-fisico/digitalizacion`;

  /**
   * POST /api/v3/archivo-fisico/digitalizacion/digitalizar
   * Envía un PDF (subido o ensamblado desde el escáner de cámara) a la cola BullMQ (202 Accepted).
   */
  subirDocumentoDigital(payload: SolicitudSubidaDigitalDTO): Observable<RespuestaEncoladoDigitalizacion> {
    const formData = new FormData();
    formData.append('idExpediente', payload.idExpediente);
    formData.append('idTipoArchivo', String(payload.idTipoArchivo));
    if (payload.observaciones?.trim()) {
      formData.append('observaciones', payload.observaciones.trim());
    }
    formData.append('archivo', payload.archivo, payload.archivo.name);

    return this.http.post<RespuestaEncoladoDigitalizacion>(
      `${this.API_URL}/digitalizar`,
      formData
    );
  }

  /**
   * GET /api/v3/archivo-fisico/digitalizacion/expediente/:numeroControl/documentos
   * Recupera todos los documentos digitalizados asociados a un Número de Control.
   */
  listarDocumentosPorNumControl(numeroControl: string): Observable<AcervoDocumentalExpediente> {
    const controlLimpio = numeroControl.trim().toUpperCase();
    return this.http
      .get<RespuestaApi<AcervoDocumentalExpediente>>(
        `${this.API_URL}/expediente/${controlLimpio}/documentos`
      )
      .pipe(map(res => res.data));
  }

  /**
   * GET /api/v3/archivo-fisico/digitalizacion/visor/:idExpediente/:nombreArchivo
   * Obtiene el binario del PDF desde la Bóveda Caliente Local para previsualización segura.
   */
  obtenerPdfBovedaLocal(idExpediente: string, nombreArchivo: string): Observable<Blob> {
    const idSeguro = encodeURIComponent(idExpediente.trim());
    const nombreSeguro = encodeURIComponent(nombreArchivo.trim());
    return this.http.get(`${this.API_URL}/visor/${idSeguro}/${nombreSeguro}`, {
      responseType: 'blob'
    });
  }

  /**
   * Construye la ruta directa del visor proxy del backend.
   */
  construirUrlVisorLocal(idExpediente: string, nombreArchivo: string): string {
    return `${this.API_URL}/visor/${encodeURIComponent(idExpediente)}/${encodeURIComponent(nombreArchivo)}`;
  }

  /**
   * POST /api/v3/archivo-fisico/digitalizacion/escanear-ocr-preview
   * Extrae automáticamente los caracteres del PDF al seleccionarlo o soltarlo.
   */
  escanearOcrPreviewPdf(archivo: File): Observable<ResultadoOcrPreviewPdf> {
    const formData = new FormData();
    formData.append('archivo', archivo, archivo.name);
    return this.http
      .post<RespuestaApi<ResultadoOcrPreviewPdf>>(
        `${this.API_URL}/escanear-ocr-preview`,
        formData,
      )
      .pipe(map((res) => res.data));
  }

  /**
   * GET /api/v3/archivo-fisico/digitalizacion/archivo/:idArchivo/ocr
   * Recupera el texto OCR indexado en PostgreSQL para un documento ya en bóveda.
   */
  obtenerTextoOcrArchivo(idArchivo: string): Observable<TextoOcrArchivoBoveda> {
    return this.http
      .get<RespuestaApi<TextoOcrArchivoBoveda>>(
        `${this.API_URL}/archivo/${encodeURIComponent(idArchivo)}/ocr`,
      )
      .pipe(map((res) => res.data));
  }

  /**
   * GET /api/v3/archivo-fisico/digitalizacion/trabajos/:jobId/estado
   * Consulta el estado real del Worker BullMQ.
   */
  consultarEstadoTrabajoBullMq(jobId: string): Observable<EstadoTrabajoBullMq> {
    return this.http
      .get<RespuestaApi<EstadoTrabajoBullMq>>(
        `${this.API_URL}/trabajos/${encodeURIComponent(jobId)}/estado`,
      )
      .pipe(map((res) => res.data));
  }
}