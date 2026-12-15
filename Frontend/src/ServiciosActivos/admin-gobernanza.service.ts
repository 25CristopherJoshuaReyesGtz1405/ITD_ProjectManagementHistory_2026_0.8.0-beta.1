import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { map, tap, catchError } from 'rxjs/operators';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import { EstadoTitulacionFSM } from './titulacion.service';

import { getApps } from 'firebase/app';

// ============================================================================
// INTERFACES Y MODELOS DE GOBERNANZA ADMINISTRATIVA
// ============================================================================

export interface RadiografiaEjecutivaGlobal {
  metaInstitucional60k: {
    metaObjetivo: number;
    expedientesActuales: number;
    porcentajeCompletitud: number;
    expedientesRestantes: number;
  };
  bovedaYSeguridadCriptografica: {
    totalDocumentosDigitalizados: number;
    documentosSelladosSha256: number;
    documentosPendientesSellado: number;
    documentosEnBovedaFriaZip: number;
    porcentajeIntegridadSha256: number;
  };
  aduanaFisicaSla: {
    totalCarpetasFueraDeBoveda: number;
    enCustodiaDentroDeSla: number;
    excedidosSla48Horas: number;
    esperandoConfirmacionOtp: number;
  };
  embudoTitulacion: {
    fase1Fiscalizacion: number;
    fase2NoInconveniencia: number;
    fase3SinodoYActas: number;
    finalizadosEntregados: number;
    totalTramites: number;
  };
  gobernanzaOperativa: {
    operadoresActivos: number;
    ticketsSoportePendientes: number;
    incidentesCiberseguridadRecientes: number;
    cacheRamLru: {
      totalLlavesEnRam: number;
      sesionesVigentesCache: number;
      sesionesExpiradasPendientes: number;
      ttlMinutos: number;
    };
  };
  demografiaCarreras: { carrera: string; total: number }[];
  historiaPorGeneracion: { generacion: string; total: number }[];
}

export interface ResultadoBarridoSha256 {
  totalInspeccionados: number;
  selladosNuevos: number;
  verificadosIntactos: number;
  anomaliasCriticas: number;
  detalleAnomalias: {
    numControl: string;
    nombreOriginal: string;
    problema: string;
  }[];
  timestampAuditoria: string;
}

export interface OperadorInstitucionalItem {
  idUsuario: string;
  uidFirebase: string;
  email: string;
  nombreCompleto: string;
  rol: 'ADMIN' | 'JEFATURA' | 'TITULACION' | 'VENTANILLA' | 'SERVICIO_SOCIAL' | string;
  idRol: number;
  departamento: string;
  trustScore: number;
  activo: boolean;
  fechaBaja?: string | Date | null;
  ultimoAcceso?: string | Date | null;
  fechaCreacion: string | Date;
  carpetasEnCustodiaActual: number;
}

export interface PrestamoGlobalAdminItem {
  idPrestamo: string;
  folio: string;
  fechaCreacion: string;
  fechaSalida?: string;
  fechaRetorno?: string;
  observacionesSalida?: string;
  observacionesRetorno?: string;
  horasTranscurridas: number;
  excedeSla48Horas: boolean;
  estatusPrestamo: {
    idEstatusPrestamo: number;
    nombre: string;
  };
  motivo?: {
    idMotivo: number;
    nombre: string;
  };
  expediente: {
    idExpediente: string;
    numControl: string;
    persona?: {
      nombre: string;
      primerApellido: string;
      segundoApellido?: string;
      curp?: string;
    };
    carrera?: {
      idCarrera: number;
      clave: string;
      nombre: string;
    } | string;
  };
  usuarioSolicitante?: {
    idUsuario: string;
    nombreCompleto: string;
    email: string;
    departamento?: string;
  };
  usuarioAutoriza?: {
    idUsuario: string;
    nombreCompleto: string;
    email: string;
  };
}

export interface ConvenioB2BItem {
  emailEnlaceTecnico: string;
  nombreContactoTecnico: string;
  idConvenio: string;
  nombreEmpresa: string;
  folioOficioLegal: string;
  apiKeyHash: string;
  limiteDiarioPeticiones: number;
  activo: boolean;
  motivoBloqueo?: string | null;
  fechaVencimiento: string | Date;
  fechaCreacion: string | Date;
}

export interface RespuestaCreacionConvenioB2B {
  convenio: ConvenioB2BItem;
  apiKeyPlanaMostrarUnaSolaVez: string;
  advertenciaZeroTrust: string;
}

export interface SinodalCatAdminItem {
  idSinodal: string;
  gradoAcademico: string;
  nombreCompleto: string;
  departamento: string;
  claveEmpleado?: string;
  activo: boolean;
  fechaRegistro: string | Date;
}

// ============================================================================
// MODELOS DE TICKETS Y CONVERSACIÓN EN TIEMPO REAL CON VENTANILLA / TITULACIÓN
// ============================================================================

export interface MensajeTicketSoporteItem {
  idMensaje: string;
  contenido: string;
  esAdminOSistema: boolean;
  esMensajeAutomatico: boolean;
  nombreAutor: string;
  rolAutor: string;
  fechaEnvio: string | Date;
}

export interface TicketSoporteRealItem {
  idTicket: string;
  folio: string; // Ej. SOP-2026-0109
  asunto: string;
  categoria: string;
  prioridad: 'ALTA' | 'MEDIA' | 'BAJA' | string;
  estatus: 'ABIERTO' | 'EN_PROCESO' | 'RESUELTO' | string;
  numControlRelacionado?: string;
  nombreSolicitante: string;
  emailSolicitante: string;
  rolSolicitante: string;
  fechaCreacion: string | Date;
  fechaActualizacion?: string | Date;
  totalMensajes: number;
  mensajes: MensajeTicketSoporteItem[];
}

export interface EstadoSaludInfraestructuraAdmin {
  colasBullMq: {
    digitalizacionOcrQueue: {
      waiting: number;
      active: number;
      completed: number;
      failed: number;
      delayed: number;
    };
    titulacionRpaSepQueue: {
      waiting: number;
      active: number;
      completed: number;
      failed: number;
      delayed: number;
    };
  };
  bovedaNubeGoogleDrive: {
    enlaceOauthServiceAccountActivo: boolean;
    rootFolderIdConfigurado: boolean;
  };
  cacheLruRam: {
    totalLlavesEnRam: number;
    sesionesVigentesCache: number;
    sesionesExpiradasPendientes: number;
    ttlMinutos: number;
  };
}

export interface EventoForenseGlobalItem {
  idAuditoria: string;
  numControl: string;
  tipoAccion: string;
  responsable: string;
  ipOrigen: string;
  fechaAccion: string | Date;
  detallesCambio: Record<string, any>;
}

export interface AlertaCiberseguridadItem {
  idAlerta: string;
  ipOrigen: string;
  endpointAtacado: string;
  tipoAlerta: string;
  detallesTecnicos: string;
  fechaIncidente: string | Date;
  usuarioSospechoso?: {
    idUsuario: string;
    nombreCompleto: string;
    email: string;
  } | null;
}

export interface BitacoraGlobalYSeguridadResponse {
  eventosForenses: EventoForenseGlobalItem[];
  alertasCiberseguridad: AlertaCiberseguridadItem[];
}

export interface MovimientoFinopsRenapoItem {
  idConsumo: string;
  numControl: string;
  curpEnmascarada: string | null;
  tipoEvento: 'CONSULTA_VERIFICAMEX' | 'LIBERACION_CANDADO_ADMIN' | 'RECARGA_BOLSA_ADMIN';
  costoTokens: number;
  tokensRecargados: number;
  resultadoApi: string;
  ejecutadoPorNombre: string;
  observaciones: string | null;
  fechaRegistro: string;
}

export interface ResumenFinopsRenapoReal {
  bolsaTotalContratada: number;
  tokensConsumidosHistorico: number;
  tokensConsumidosHoy: number;
  tokensDisponibles: number;
  porcentajeDisponible: number;
  nivelAlerta: 'OPTIMO' | 'PREVENTIVA' | 'CRITICA';
  historialReciente: MovimientoFinopsRenapoItem[];
}

@Injectable({
  providedIn: 'root'
})
export class AdminGobernanzaService {
  private http = inject(HttpClient);
  private readonly API_ADMIN = `${environment.apiUrl}/api/v3/admin/gobernanza`;

  // Estado reactivo compartido entre los paneles del Administrador
  private radiografiaSubject$ = new BehaviorSubject<RadiografiaEjecutivaGlobal | null>(null);
  public radiografiaEnVivo$ = this.radiografiaSubject$.asObservable();

  // ==========================================================================
  // 1. TELEMETRÍA EJECUTIVA 360° (META 60,000 EXPEDIENTES, SLA Y EMBUDO FSM)
  // ==========================================================================
  obtenerRadiografiaEjecutiva(): Observable<RadiografiaEjecutivaGlobal> {
    return this.http.get<{ status: string; data: RadiografiaEjecutivaGlobal }>(
      `${this.API_ADMIN}/radiografia-ejecutiva`
    ).pipe(
      map(res => res.data),
      tap(data => this.radiografiaSubject$.next(data)),
      catchError(() => of(this.generarRadiografiaFallback()))
    );
  }

  // ==========================================================================
  // 2. BARRIDO MASIVO DE SELLADO Y AUDITORÍA CRIPTOGRÁFICA SHA-256
  // ==========================================================================
  ejecutarBarridoSha256Masivo(): Observable<{ mensaje: string; data: ResultadoBarridoSha256 }> {
    return this.http.post<{ status: string; mensaje: string; data: ResultadoBarridoSha256 }>(
      `${this.API_ADMIN}/boveda/barrido-sha256`,
      {}
    );
  }

  respaldarExpedienteEnGoogleDrive(numControl: string): Observable<{
    mensaje: string;
    data: {
      numControl: string;
      idCarpetaDrive: string;
      totalRespaldados: number;
      archivos: { nombre: string; idDrive: string; urlVisor?: string | null }[];
    };
  }> {
    const mat = encodeURIComponent(numControl.trim().toUpperCase());
    return this.http.post<any>(`${this.API_ADMIN}/boveda/${mat}/respaldar-drive`, {});
  }

  // ==========================================================================
  // 3. GOBIERNO DE OPERADORES ZERO-TRUST Y PURGA DE CACHÉ LRU EN RAM
  // ==========================================================================
  listarOperadoresInstitucionales(): Observable<OperadorInstitucionalItem[]> {
    return this.http.get<{ status: string; data: OperadorInstitucionalItem[] }>(
      `${this.API_ADMIN}/operadores`
    ).pipe(
      map(res => res.data || []),
      catchError(() => of([]))
    );
  }

  cambiarEstadoORolOperador(
    idUsuario: string,
    dto: {
      rolNombre?: string;
      trustScore?: number;
      activo?: boolean;
      departamento?: string;
    }
  ): Observable<{ mensaje: string; data: any }> {
    return this.http.patch<{ status: string; mensaje: string; data: any }>(
      `${this.API_ADMIN}/operadores/${encodeURIComponent(idUsuario)}`,
      dto
    );
  }

  purgarCacheRamLru(): Observable<{ mensaje: string }> {
    return this.http.post<{ status: string; mensaje: string }>(
      `${this.API_ADMIN}/cache-lru/purgar`,
      {}
    );
  }

  // ==========================================================================
  // 4. ADUANA FÍSICA SUPREMA: PRÉSTAMOS GLOBALES, NO REPUDIO Y RELEVO FORZOSO
  // ==========================================================================
  listarPrestamosActivosGlobal(): Observable<PrestamoGlobalAdminItem[]> {
    return this.http.get<{ status: string; data: PrestamoGlobalAdminItem[] }>(
      `${this.API_ADMIN}/prestamos/activos-global`
    ).pipe(
      map(res => res.data || []),
      catchError(() => of([]))
    );
  }

  asignarCustodiaDirectaConNoRepudio(dto: {
    numControl: string;
    idUsuarioOperadorDestino: string;
    idMotivo?: number;
    observacionesJefatura?: string;
  }): Observable<{
    mensaje: string;
    data: {
      folio: string;
      numControl: string;
      operadorAsignado: string;
      otpGenerado: string;
      expira: string;
    };
  }> {
    return this.http.post<any>(
      `${this.API_ADMIN}/prestamos/asignar-no-repudio`,
      dto
    );
  }

  ejecutarRelevoCustodiaForzosa(
    folioPrestamo: string,
    dto: {
      tipoAccion: 'DEVOLVER_BOVEDA' | 'TRANSFERIR_OPERADOR';
      motivoForense: string;
      idEstadoConservacionRetorno?: number;
      idNuevoUsuarioCustodio?: string;
    }
  ): Observable<{ mensaje: string; data: any }> {
    return this.http.post<any>(
      `${this.API_ADMIN}/prestamos/${encodeURIComponent(folioPrestamo.trim())}/relevo-forzoso`,
      dto
    );
  }

  // ==========================================================================
  // 5. ARBITRAJE SUPREMO DEL GRAFO FSM DE TITULACIÓN Y CANDADO FINOPS RENAPO
  // ==========================================================================
  forzarTransicionFsmTitulacion(
    idTramite: string,
    dto: {
      estadoDestino: EstadoTitulacionFSM;
      justificacionLegal: string;
      folioOficioAutorizacion?: string;
      metadatosOverride?: Record<string, any>;
    }
  ): Observable<{ mensaje: string; data: any }> {
    return this.http.patch<any>(
      `${this.API_ADMIN}/titulacion/${encodeURIComponent(idTramite)}/forzar-fsm`,
      dto
    );
  }

  liberarCandadoDiarioRenapo(numControl: string): Observable<{ mensaje: string; data: any }> {
    const mat = encodeURIComponent(numControl.trim().toUpperCase());
    return this.http.post<any>(
      `${this.API_ADMIN}/titulacion/${mat}/liberar-candado-renapo`,
      {}
    );
  }

  // ==========================================================================
  // 6. CATÁLOGO DE SINODALES Y SANEAMIENTO JURÍDICO DE IDENTIDAD
  // ==========================================================================
  listarSinodalesAdmin(): Observable<SinodalCatAdminItem[]> {
    return this.http.get<{ status: string; data: SinodalCatAdminItem[] }>(
      `${this.API_ADMIN}/sinodales`
    ).pipe(
      map(res => res.data || []),
      catchError(() => of([]))
    );
  }

  actualizarSinodalAdmin(
    idSinodal: string,
    dto: {
      gradoAcademico?: string;
      nombreCompleto?: string;
      departamento?: string;
      claveEmpleado?: string;
      activo?: boolean;
    }
  ): Observable<{ mensaje: string; data: SinodalCatAdminItem }> {
    return this.http.patch<any>(
      `${this.API_ADMIN}/sinodales/${encodeURIComponent(idSinodal)}`,
      dto
    );
  }

  rectificarIdentidadPersona(dto: {
    numControl: string;
    curpOficial: string;
    nombre: string;
    primerApellido: string;
    segundoApellido?: string;
    motivoRectificacion: string;
  }): Observable<{ mensaje: string; data: any }> {
    return this.http.patch<any>(`${this.API_ADMIN}/identidad/rectificar`, dto);
  }

  // ==========================================================================
  // 7. GOBIERNO DE CONVENIOS B2B Y GENERACIÓN DE LLAVES API ZERO-TRUST
  // ==========================================================================
  listarConveniosB2B(): Observable<ConvenioB2BItem[]> {
    return this.http.get<{ status: string; data: ConvenioB2BItem[] }>(
      `${this.API_ADMIN}/convenios-b2b`
    ).pipe(
      map(res => res.data || []),
      catchError(() => of([]))
    );
  }

  
  actualizarConvenioB2B(
    idConvenio: string,
    body: { nuevaCuotaDiaria?: number; activo?: boolean }
  ): Observable<{ mensaje: string; data: ConvenioB2BItem }> {
    return this.http.patch<any>(
      `${this.API_ADMIN}/convenios-b2b/${encodeURIComponent(idConvenio)}`,
      body
    );
  }

  // ==========================================================================
  // 8. ORQUESTADOR BULLMQ, GOOGLE DRIVE Y BITÁCORA FORENSE GLOBAL
  // ==========================================================================
  obtenerSaludInfraestructura(): Observable<EstadoSaludInfraestructuraAdmin> {
    return this.http.get<{ status: string; data: EstadoSaludInfraestructuraAdmin }>(
      `${this.API_ADMIN}/infraestructura/salud`
    ).pipe(
      map(res => res.data),
      catchError(() =>
        of({
          colasBullMq: {
            digitalizacionOcrQueue: { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 },
            titulacionRpaSepQueue: { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 }
          },
          bovedaNubeGoogleDrive: {
            enlaceOauthServiceAccountActivo: true,
            rootFolderIdConfigurado: true
          },
          cacheLruRam: {
            totalLlavesEnRam: 1,
            sesionesVigentesCache: 1,
            sesionesExpiradasPendientes: 0,
            ttlMinutos: 15
          }
        })
      )
    );
  }

  reintentarTrabajosFallidosBullMq(): Observable<{ mensaje: string; data: { totalReintentados: number } }> {
    return this.http.post<any>(
      `${this.API_ADMIN}/infraestructura/bullmq-reintentar`,
      {}
    );
  }

  obtenerBitacoraGlobalYAlertas(): Observable<BitacoraGlobalYSeguridadResponse> {
    return this.http.get<{ status: string; data: BitacoraGlobalYSeguridadResponse }>(
      `${this.API_ADMIN}/auditoria/bitacora-global`
    ).pipe(
      map(res => res.data),
      catchError(() => of({ eventosForenses: [], alertasCiberseguridad: [] }))
    );
  }

  private generarRadiografiaFallback(): RadiografiaEjecutivaGlobal {
    return {
      metaInstitucional60k: {
        metaObjetivo: 60000,
        expedientesActuales: 0,
        porcentajeCompletitud: 0,
        expedientesRestantes: 60000
      },
      bovedaYSeguridadCriptografica: {
        totalDocumentosDigitalizados: 0,
        documentosSelladosSha256: 0,
        documentosPendientesSellado: 0,
        documentosEnBovedaFriaZip: 0,
        porcentajeIntegridadSha256: 100
      },
      aduanaFisicaSla: {
        totalCarpetasFueraDeBoveda: 0,
        enCustodiaDentroDeSla: 0,
        excedidosSla48Horas: 0,
        esperandoConfirmacionOtp: 0
      },
      embudoTitulacion: {
        fase1Fiscalizacion: 0,
        fase2NoInconveniencia: 0,
        fase3SinodoYActas: 0,
        finalizadosEntregados: 0,
        totalTramites: 0
      },
      gobernanzaOperativa: {
        operadoresActivos: 1,
        ticketsSoportePendientes: 0,
        incidentesCiberseguridadRecientes: 0,
        cacheRamLru: {
          totalLlavesEnRam: 1,
          sesionesVigentesCache: 1,
          sesionesExpiradasPendientes: 0,
          ttlMinutos: 15
        }
      },
      demografiaCarreras: [],
      historiaPorGeneracion: []
    };
  }

  private readonly API_SOPORTE = `${environment.apiUrl}/api/v3/soporte`; 


  crearOActualizarOperador(dto: {
    email: string;
    nombreCompleto: string;
    rolNombre: string;
    departamento?: string;
    trustScore?: number;
    passwordTemporal?: string;
    enviarCorreoBienvenida?: boolean;
  }): Observable<{
    mensaje: string;
    data: {
      operador: any;
      uidFirebaseEnlazado: string;
      creadoNuevoEnFirebase: boolean;
      passwordTemporalAsignada: string | null;
      correoBienvenidaEncolado?: boolean;
    };
  }> {
    return this.http.post<any>(`${this.API_ADMIN}/operadores`, dto);
  }

  crearConvenioB2B(dto: {
    nombreEmpresa: string;
    folioOficioLegal: string;
    limiteDiarioPeticiones: number;
    fechaVencimiento: string;
    emailEnlaceTecnico?: string;
    nombreContactoTecnico?: string;
  }): Observable<{
    mensaje: string;
    data: {
      convenio: ConvenioB2BItem;
      apiKeyPlanaMostrarUnaSolaVez: string;
      kitCorreoEncolado?: boolean;
    };
  }> {
    return this.http.post<any>(`${this.API_ADMIN}/convenios-b2b`, dto);
  }

  rotarApiKeyConvenioB2B(
    idConvenio: string,
    dto: {
      motivoRotacion: string;
      emailDestino?: string;
      nombreContacto?: string;
    }
  ): Observable<{
    mensaje: string;
    data: {
      idConvenio: string;
      folioOficioLegal: string;
      nombreEmpresa: string;
      apiKeyPlanaMostrarUnaSolaVez: string;
      kitCorreoEncolado: boolean;
      emailNotificado: string | null;
      fechaRotacion: string;
    };
  }> {
    return this.http.post<any>(
      `${this.API_ADMIN}/convenios-b2b/${encodeURIComponent(idConvenio)}/rotar-llave`,
      dto
    );
  }

  obtenerResumenFinopsRenapo(): Observable<ResumenFinopsRenapoReal> {
    return this.http
      .get<{ status: string; data: ResumenFinopsRenapoReal }>(
        `${this.API_ADMIN}/finops/renapo/resumen`
      )
      .pipe(map(res => res.data));
  }

  emitirComunicadoGlobal(dto: {
    destinatario: string;
    prioridad: 'ALTA' | 'NORMAL';
    titulo: string;
    mensaje: string;
  }): Observable<{
    mensaje: string;
    data: {
      totalDestinatariosNotificados: number;
      destinatariosResumen: string[];
      titulo: string;
      prioridad: 'ALTA' | 'NORMAL';
      fechaEmision: string;
    };
  }> {
    return this.http.post<any>(`${this.API_ADMIN}/comunicados`, dto);
  }


  listarTicketsSoporteGlobal(): Observable<TicketSoporteRealItem[]> {
    return this.http.get<any>(`${this.API_SOPORTE}/admin/tickets`).pipe(
      map(res => {
        const crudos = Array.isArray(res?.data) ? res.data : [];
        return crudos.map((tk: any) => this.normalizarTicketSoporte(tk));
      })
    );
  }

  obtenerDetalleTicketSoporte(idTicket: string): Observable<TicketSoporteRealItem | null> {
    return this.http
      .get<any>(`${this.API_SOPORTE}/tickets/${encodeURIComponent(idTicket)}`)
      .pipe(
        map(res => (res?.data ? this.normalizarTicketSoporte(res.data) : null))
      );
  }

  enviarMensajeTicketAdmin(idTicket: string, texto: string): Observable<any> {
    return this.http.post<any>(
      `${this.API_SOPORTE}/tickets/${encodeURIComponent(idTicket)}/mensajes`,
      { texto: texto.trim() }
    );
  }

  cambiarEstatusTicketAdmin(
    idTicket: string,
    nuevoEstado: 'ABIERTO' | 'EN_ATENCION' | 'RESUELTO'
  ): Observable<any> {
    return this.http.patch<any>(
      `${this.API_SOPORTE}/tickets/${encodeURIComponent(idTicket)}/estado`,
      { estado: nuevoEstado }
    );
  }

  private normalizarTicketSoporte(tk: any): TicketSoporteRealItem {
    // Relación real en TicketSoporteEntity: `usuarioReporta`
    const reportante = tk.usuarioReporta || {};
    const mensajesCrudos = Array.isArray(tk.mensajes) ? tk.mensajes : [];

    const mensajesNormalizados: MensajeTicketSoporteItem[] = mensajesCrudos
      .map((m: any, idx: number) => {
        const emisor = m.usuarioEmisor || {};
        const autorCodigo = String(m.autor || '').toUpperCase();
        const rolEmisor = String(emisor.rol?.nombre || '').toUpperCase();

        const nombreAutor =
          m.nombreAutor ||
          emisor.nombreCompleto ||
          reportante.nombreCompleto ||
          'Operador de Estación';

        const esMensajeAutomatico =
          nombreAutor.toUpperCase().includes('MESA DE INGENIER');

        const esAdminOSistema =
          esMensajeAutomatico ||
          autorCodigo === 'ADMIN_SISTEMA' ||
          rolEmisor.includes('ADMIN') ||
          rolEmisor.includes('JEFATURA');

        return {
          idMensaje: m.idMensaje || m.id || `msg-${idx}`,
          contenido: m.texto || m.contenido || '',
          esAdminOSistema,
          esMensajeAutomatico,
          nombreAutor,
          rolAutor: rolEmisor || (esAdminOSistema ? 'ADMIN' : 'VENTANILLA'),
          // Columna real en MensajeSoporteEntity: `fecha`
          fechaEnvio: m.fecha || m.fechaEnvio || tk.fechaCreacion || new Date()
        };
      })
      .sort(
        (a: MensajeTicketSoporteItem, b: MensajeTicketSoporteItem) =>
          new Date(a.fechaEnvio).getTime() - new Date(b.fechaEnvio).getTime()
      );

    const primerMsgOperador = mensajesNormalizados.find(m => !m.esAdminOSistema);
    const nombreSolicitante =
      reportante.nombreCompleto ||
      primerMsgOperador?.nombreAutor ||
      'Operador de Estación';

    const rolSolicitante =
      reportante.rol?.nombre ||
      primerMsgOperador?.rolAutor ||
      'VENTANILLA';

    const estadoRaw = String(tk.estado || tk.estatus || 'ABIERTO').toUpperCase();

    return {
      idTicket: tk.idTicket,
      folio: tk.folio,
      asunto: tk.asunto,
      categoria: tk.categoria || 'SOPORTE_OPERATIVO',
      prioridad: String(tk.prioridad || 'MEDIA').toUpperCase(),
      estatus:
        estadoRaw === 'RESUELTO'
          ? 'RESUELTO'
          : estadoRaw === 'EN_ATENCION'
            ? 'EN_ATENCION'
            : 'ABIERTO',
      numControlRelacionado: tk.numControl || '',
      nombreSolicitante,
      emailSolicitante: reportante.email || '',
      rolSolicitante,
      fechaCreacion: tk.fechaCreacion || new Date(),
      fechaActualizacion: tk.fechaActualizacion || tk.fechaCreacion || new Date(),
      totalMensajes: mensajesNormalizados.length,
      mensajes: mensajesNormalizados
    };
  }
}