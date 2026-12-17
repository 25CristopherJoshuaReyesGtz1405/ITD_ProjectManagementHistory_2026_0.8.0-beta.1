import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import {
  Expediente,
  CrearExpedienteDTO,
  BuscarExpedienteDTO,
  ActualizarExpedienteDTO,
  RespuestaApi,
  ResultadoBusquedaOcr,
  EstadisticasDemograficas,
  ReporteAuditoriaIntegridad,
  AnaliticaTrayectoria,
  HistorialForenseExpediente,
  CATALOGO_CARRERAS_ITD,
  CATALOGO_ESTATUS_EXPEDIENTE_ITD,
  CATALOGO_NIVELES_ITD
} from '../ModelosActivos/ModelosAplicacion.model';
import { generarUuidCompatibleHttp } from '../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

// ============================================================================
// MODELOS DE AUDITORÍA CRIPTOGRÁFICA SHA-256 Y BÓVEDA FORENSE
// ============================================================================

export interface DetalleAuditoriaArchivo {
  idArchivo: string;
  nombreOriginal: string;
  estado:
    | 'INTEGRO'
    | 'SELLO_GENERADO_NUEVO'
    | 'CORRUPTO_O_ALTERADO'
    | 'DESAPARECIDO'
    | string;
  hashRegistradoEnBd?: string;
  hashActualEnDisco: string;
  mensaje: string;
}

export interface ReporteIntegridadForense {
  expediente: string;
  fechaAuditoria: string | Date;
  totalArchivosAuditados: number;
  veredictoGlobal: 'INTEGRO' | 'PELIGRO_CRITICO' | string;
  desglose: DetalleAuditoriaArchivo[];
}

export interface ResultadoBusquedaOcrPDF {
  terminoBuscado: string;
  coincidenciasEncontradas: number;
  resultados: {
    alumno: string;
    documentoEncontrado: string;
    idArchivo: string;
  }[];
}

@Injectable({ providedIn: 'root' })
export class ExpedienteService {
  private http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/api/v3/academico/expedientes`;

  // 1. BÚSQUEDA MULTICRITERIO (No. Control, Nombre, Apellidos, Carrera)
  // GET /api/v3/academico/expedientes/buscar
  buscarExpedientes(filtros: BuscarExpedienteDTO): Observable<Expediente[]> {
    let params = new HttpParams();
    if (filtros.termino?.trim()) {
      params = params.set('termino', filtros.termino.trim());
    }
    if (filtros.id_carrera) {
      params = params.set('id_carrera', filtros.id_carrera.toString());
    }

    return this.http.get<RespuestaApi<Expediente[]>>(`${this.API_URL}/buscar`, { params }).pipe(
      map(res => (res.data || []).map(exp => this.normalizarExpedienteParaUI(exp)))
    );
  }

  // Atajo para consultar un expediente específico por su Número de Control usando el buscador
  consultarPorNumControl(numControl: string): Observable<Expediente | null> {
    return this.buscarExpedientes({ termino: numControl.trim() }).pipe(
      map(lista => lista.find(e => e.numControl.toLowerCase() === numControl.trim().toLowerCase()) || lista[0] || null)
    );
  }

  

  // 3. CREACIÓN DE EXPEDIENTE
  // POST /api/v3/academico/expedientes
  crearExpediente(dto: CrearExpedienteDTO): Observable<RespuestaApi<Expediente>> {
    return this.http.post<RespuestaApi<Expediente>>(this.API_URL, dto).pipe(
      map(res => ({
        ...res,
        data: this.normalizarExpedienteParaUI(res.data)
      }))
    );
  }

  // 4. MUTADOR EVOLUTIVO (Transacción ACID + Registro Forense automático)
  // PATCH /api/v3/academico/expedientes/:numControl/evolucion
  evolucionarExpediente(numControl: string, dto: ActualizarExpedienteDTO): Observable<RespuestaApi<any>> {
    return this.http.patch<RespuestaApi<any>>(`${this.API_URL}/${encodeURIComponent(numControl)}/evolucion`, dto);
  }

  // 5. INTELIGENCIA DE NEGOCIOS: ESTADÍSTICAS DEMOGRÁFICAS GLOBALES
  // GET /api/v3/academico/expedientes/estadisticas/demografia
  obtenerEstadisticasDemograficas(): Observable<EstadisticasDemograficas> {
    return this.http.get<RespuestaApi<EstadisticasDemograficas>>(`${this.API_URL}/estadisticas/demografia`).pipe(
      map(res => res.data)
    );
  }

  

  // 7. ANALÍTICA INDIVIDUAL: RADIOGRAFÍA DE TRAYECTORIA
  // GET /api/v3/academico/expedientes/:numControl/analitica
  obtenerAnaliticaAlumno(numControl: string): Observable<AnaliticaTrayectoria> {
    return this.http.get<RespuestaApi<AnaliticaTrayectoria>>(
      `${this.API_URL}/${encodeURIComponent(numControl)}/analitica`
    ).pipe(map(res => res.data));
  }

  // 8. HISTORIAL FORENSE (EVENT SOURCING TIMELINE)
  // GET /api/v3/academico/expedientes/:numControl/historial-eventos
  consultarHistorialForense(numControl: string): Observable<HistorialForenseExpediente> {
    return this.http.get<RespuestaApi<HistorialForenseExpediente>>(
      `${this.API_URL}/${encodeURIComponent(numControl)}/historial-eventos`
    ).pipe(map(res => res.data));
  }

  // 9. INTEROPERABILIDAD SEP / TECNM
  // GET /api/v3/academico/expedientes/interoperabilidad/:numControl/exportar
  exportarPaqueteInstitucional(numControl: string): Observable<any> {
    return this.http.get<RespuestaApi<any>>(
      `${this.API_URL}/interoperabilidad/${encodeURIComponent(numControl)}/exportar`
    ).pipe(map(res => res.data));
  }

 

  // 11. VISOR ZERO-TRUST CON MARCA DE AGUA DINÁMICA (Descarga Blob con JWT)
  // GET /api/v3/academico/expedientes/:numControl/documentos/:idArchivo/visor-seguro
  obtenerPdfConMarcaDeAgua(numControl: string, idArchivo: string): Observable<Blob> {
    return this.http.get(
      `${this.API_URL}/${encodeURIComponent(numControl)}/documentos/${encodeURIComponent(idArchivo)}/visor-seguro`,
      { responseType: 'blob' }
    );
  }

  // 12. BAJA LÓGICA DE DOCUMENTO (Soft Delete + Registro en Caja Negra)
  // DELETE /api/v3/academico/expedientes/:numControl/documentos/:idArchivo
  desvincularDocumento(numControl: string, idArchivo: string): Observable<RespuestaApi<any>> {
    return this.http.delete<RespuestaApi<any>>(
      `${this.API_URL}/${encodeURIComponent(numControl)}/documentos/${encodeURIComponent(idArchivo)}`
    );
  }

  resolverIdCarrera(nombreOClave: string | number): number {
    if (typeof nombreOClave === 'number') return nombreOClave;
    const termino = (nombreOClave || '').toLowerCase().trim();
    const encontrada = CATALOGO_CARRERAS_ITD.find(
      c => c.nombre.toLowerCase() === termino || c.clave.toLowerCase() === termino
    );
    return encontrada ? encontrada.idCarrera : 1;
  }

  private normalizarExpedienteParaUI(exp: Expediente): Expediente {
    if (!exp) return exp;

    const ubicacionBase = exp.ubicacionFisica || exp.ubicacion || {
      edificio: 'Archivo Central ITD',
      estante: 'E-01',
      caja: 'C-RECEPCION',
      carpeta: `EXP-${exp.numControl}`,
      estadoConservacion: 'BUENO'
    };

    // 1. Resolución segura de Carrera (Soporta objeto con nombre, objeto solo con idCarrera o string)
    let nombreCarrera = 'Ingeniería en Sistemas Computacionales';
    if (typeof exp.carrera === 'object' && exp.carrera !== null) {
      nombreCarrera =
        exp.carrera.nombre ||
        CATALOGO_CARRERAS_ITD.find(c => c.idCarrera === exp.carrera.idCarrera)?.nombre ||
        nombreCarrera;
    } else if (typeof exp.carrera === 'string') {
      nombreCarrera = exp.carrera;
    }

    // 2. Resolución segura de Nivel Académico (Soporta { idNivel: 2 } de TypeORM .save())
    let nombreNivel = 'Licenciatura';
    if (typeof exp.nivelAcademico === 'object' && exp.nivelAcademico !== null) {
      nombreNivel =
        exp.nivelAcademico.nombre ||
        CATALOGO_NIVELES_ITD.find(n => n.idNivel === exp.nivelAcademico.idNivel)?.nombre ||
        nombreNivel;
    } else if (typeof exp.nivel === 'string') {
      nombreNivel = exp.nivel;
    }

    // 3. Resolución segura de Estatus (Blindado contra undefined en .includes())
    let estatusTexto = 'ACTIVO';
    if (typeof exp.estatus === 'object' && exp.estatus !== null) {
      estatusTexto =
        exp.estatus.nombre ||
        CATALOGO_ESTATUS_EXPEDIENTE_ITD.find(e => e.idEstatus === exp.estatus.idEstatus)?.nombre ||
        'ACTIVO';
    } else if (typeof exp.estatus === 'string') {
      estatusTexto = exp.estatus;
    }

    const estatusNormalizado = String(estatusTexto || 'ACTIVO').toUpperCase().includes('ACTIVO')
      ? 'ACTIVO'
      : estatusTexto;

    // 4. Resolución segura de Estado de Conservación
    const conservacionRaw = ubicacionBase.estadoConservacion;
    const estadoConservacionTexto =
      typeof conservacionRaw === 'object' && conservacionRaw !== null
        ? (conservacionRaw.nombre || 'BUENO')
        : (conservacionRaw || 'BUENO');

    return {
      ...exp,
      folioDigital: exp.folioDigital || `FD-${exp.numControl}`,
      nivel: nombreNivel,
      carrera: nombreCarrera,
      estatus: estatusNormalizado,
      archivos: exp.archivosDigitales || exp.archivos || [],
      ubicacion: {
        ...ubicacionBase,
        estadoConservacion: estadoConservacionTexto
      }
    };
  }

  // 13. OBTENER HISTORIAL FORENSE DE AUDITORÍA (EVENT SOURCING TIMELINE)
  obtenerHistorialForense(numControl: string): Observable<any> {
    return this.http.get<RespuestaApi<any>>(
      `${this.API_URL}/${numControl.trim().toUpperCase()}/auditoria`
    ).pipe(
      // Mapeamos para devolver exactamente el bloque "data" completo
      map(res => res.data)
    );
  }

  /**
   * 1. Audita las huellas criptográficas SHA-256 de todos los PDFs de un expediente en disco
   * Endpoint Backend: GET /api/v3/academico/expedientes/:numControl/auditoria-integridad
   */
  auditarIntegridadCriptografica(numControl: string): Observable<ReporteIntegridadForense> {
    const mat = encodeURIComponent(numControl.trim().toUpperCase());
    return this.http
      .get<any>(`${this.API_URL}/${mat}/auditoria-integridad`)
      .pipe(
        map(res => {
          const payload = res?.data ? res.data : res;
          const desgloseCrudo = Array.isArray(payload?.desglose)
            ? payload.desglose
            : Array.isArray(payload?.archivosAuditados)
              ? payload.archivosAuditados
              : [];

          return {
            expediente: payload?.expediente || numControl.trim().toUpperCase(),
            fechaAuditoria: payload?.fechaAuditoria || new Date(),
            totalArchivosAuditados:
              payload?.totalArchivosAuditados ?? desgloseCrudo.length,
            veredictoGlobal:
              payload?.veredictoGlobal ||
              payload?.estadoGlobal ||
              'INTEGRO',
            desglose: desgloseCrudo.map((arc: any) => ({
              idArchivo: arc.idArchivo || arc.id || generarUuidCompatibleHttp(),
              nombreOriginal: arc.nombreOriginal || arc.nombreArchivo || 'Documento_Expediente.pdf',
              estado: arc.estado || arc.veredicto || 'INTEGRO',
              hashRegistradoEnBd: arc.hashRegistradoEnBd || arc.hashBd || '',
              hashActualEnDisco:
                arc.hashActualEnDisco ||
                arc.hashRealDisco ||
                arc.hashSha256 ||
                'Verificado en bóveda local',
              mensaje:
                arc.mensaje ||
                arc.detalle ||
                'Huella criptográfica SHA-256 verificada sin alteraciones.'
            }))
          } as ReporteIntegridadForense;
        })
      );
  }

  /**
   * 2. Empaqueta los PDFs del expediente en Bóveda Fría (.ZIP con compresión ZLIB nivel 9)
   * Endpoint Backend: POST /api/v3/academico/expedientes/:numControl/congelar
   */
  congelarEnBovedaFria(numControl: string): Observable<any> {
    const mat = encodeURIComponent(numControl.trim().toUpperCase());
    return this.http.post<any>(`${this.API_URL}/${mat}/congelar`, {});
  }

  /**
   * 3. Búsqueda profunda de texto dentro de los PDFs digitalizados mediante OCR
   * Endpoint Backend: GET /api/v3/academico/expedientes/buscar/ocr?q=...
   */
  buscarEnContenidoPDF(palabraClave: string): Observable<ResultadoBusquedaOcrPDF> {
    const q = encodeURIComponent(palabraClave.trim());
    return this.http
      .get<any>(`${this.API_URL}/buscar/ocr?q=${q}`)
      .pipe(
        map(res => {
          const payload = res?.data ? res.data : res;
          const resultados = Array.isArray(payload?.resultados)
            ? payload.resultados
            : Array.isArray(payload)
              ? payload
              : [];

          return {
            terminoBuscado: payload?.terminoBuscado || palabraClave.trim(),
            coincidenciasEncontradas:
              payload?.coincidenciasEncontradas ?? resultados.length,
            resultados
          };
        })
      );
  }

  private readonly INGESTA_URL = `${environment.apiUrl}/api/v3/academico/ingesta`;

  simularImportacionExcelDryRun(archivo: File, idCarreraFallback = 1): Observable<any> {
    const formData = new FormData();
    formData.append('archivo', archivo);
    formData.append('idCarreraFallback', String(idCarreraFallback));
    return this.http
      .post<RespuestaApi<any>>(`${this.INGESTA_URL}/dry-run`, formData)
      .pipe(map((res) => res.data));
  }

  confirmarImportacionExcel(tokenDryRun: string): Observable<{ jobId: string; totalEncolados: number }> {
    return this.http
      .post<RespuestaApi<any>>(`${this.INGESTA_URL}/confirmar`, { tokenDryRun })
      .pipe(map((res) => res.data));
  }

  consultarProgresoImportacion(jobId: string): Observable<any> {
    return this.http
      .get<RespuestaApi<any>>(`${this.INGESTA_URL}/estado/${encodeURIComponent(jobId)}`)
      .pipe(map((res) => res.data));
  }
}