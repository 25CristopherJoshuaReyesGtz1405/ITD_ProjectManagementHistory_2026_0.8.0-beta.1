import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map, catchError, switchMap } from 'rxjs/operators';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import { Expediente } from '../ModelosActivos/ModelosAplicacion.model';

// =========================================================================
// INTERFACES DE RESPUESTA SEGURA (PROXY BACKEND -> VERIFICAMEX RENAPO)
// =========================================================================
export interface CambioSaneamientoBD {
  campo: string;
  anterior: string;
  nuevo: string;
}

export interface RespuestaValidacionRenapoDTO {
  estatus: 'VERIFICADO_RENAPO' | 'ERROR';
  desdeCacheDiario?: boolean;
  curpValidada: string;
  registroRenapo?: {
    curp: string;
    nombres: string;
    primerApellido: string;
    segundoApellido: string;
    sexo: string;
    fechaNacimiento: string;
    nacionalidad: string;
    entidad: string;
    claveEntidad: string;
    docProbatorio: number;
    docProbatorioDesc: string;
    statusCurp: string;
    statusCurpDesc: string;
    datosDocProbatorio?: {
      entidadRegistro?: string;
      tomo?: number;
      claveMunicipioRegistro?: number;
      anioReg?: number;
      foja?: number;
      numActa?: number;
      libro?: number;
    };
  };
  personaActualizada?: {
    curp: string;
    nombre: string;
    primerApellido: string;
    segundoApellido: string;
  };
  cambiosAplicadosEnBd?: CambioSaneamientoBD[];
  actaAcreditadaAutomaticamente?: boolean;
  mensaje: string;
  tokensConsumidosEnPeticion: number;
  modo: 'SANDBOX_PROTECCION_TOKENS' | 'PRODUCCION_VERIFICAMEX';
  fechaVerificacion: string;
}

export enum EstadoTitulacionFSM {
  PASO_1_REGISTRO = '1_REGISTRO_INICIAL',
  PASO_3_TRIAGE_DOCS = '3_REVISION_DOCUMENTAL',
  PASO_4_PAGO_EXAMEN = '4_PENDIENTE_PAGO_1920',
  PASO_5_CARTA_NO_INCONVENIENCIA = '5_AUTORIZACION_PROTOCOLARIA',
  PASO_6_EXAMEN_PROGRAMADO = '6_EXAMEN_PROGRAMADO',
  PASO_7_FIRMAS_ACTA = '7_PENDIENTE_FIRMA_SINODAL',
  PASO_8_TRAMITE_SEP = '8_EN_TRAMITE_SEP_CEDULA',
  FINALIZADO_ENTREGADO = '9_TITULO_ENTREGADO'
}

export interface FirmaSinodalItem {
  idFirma: string;
  rolSinodal: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL';
  selloCriptografico: string;
  ipOrigen: string;
  fechaFirma: Date | string;
  sinodal?: {
    idUsuario: string;
    nombreCompleto: string;
    email: string;
  };
}

export interface MetadatosProtocoloTecNM {
  numeroActa: string;
  folioTituloProfesional: string;
  observacionesLibro: string;
  // Fase 1: Fiscalización y No Adeudo
  fechaTerminoBachillerato?: string;
  fechaIngresoItd?: string;
  cicloLegalValido?: boolean;
  noAdeudoLaboratorios?: boolean;
  noAdeudoBiblioteca?: boolean;
  noAdeudoFinanzas?: boolean;
  // Fase 2: Proyecto y Formatos TecNM-AC-PO-006
  modalidadTitulacion?: 'RESIDENCIA_PROFESIONAL' | 'INNOVACION_TECNOLOGICA' | 'TESIS_TESINA' | 'EGEL_CENEVAL';
  tituloProyecto?: string;
  claveInformeTecnico?: string;
  promedioGeneral?: number;
  egelSobresaliente?: boolean;
  candidatoMencionHonorifica?: boolean;
  folioLiberacion006_04?: string;
  folioSolicitud006_01?: string;
  folioNoInconveniencia006_02?: string;
  derechosPagados?: boolean;
  // Fase 3: Jurado Sinodal, Agenda y Libro de Actas
  presidenteNombre?: string;
  presidenteId?: string,
  secretarioNombre?: string;
  secretarioId: string;
  vocalNombre?: string;
  vocalId: string; 
  suplenteNombre?: string;
  suplenteId: string; 
  fechaExamenProtocolario?: string;
  horaExamenProtocolario?: string;
  salaExamen?: string;
  folioAvisoSinodales006_03?: string;
  libroActasNumero?: string;
  fojaActaNumero?: string;
  folioPrestamoLibroOtp?: string;
}

export interface TramiteTitulacionItem {
  idTramite: string;
  idUsuarioSolicitante: string;
  folio: string;
  estatusActual: EstadoTitulacionFSM | string;
  progresoPorcentaje: number;
  documentosValidados: boolean;
  pagosConciliados?: MetadatosProtocoloTecNM;
  datosHistoricosSep?: {
    verificadoPorRPA?: boolean;
    fechaVerificacionSEP?: string;
    cedulaValidada?: string;
  };
  firmasSinodo?: FirmaSinodalItem[];
  expediente?: Expediente & {
    titulacion?: {
      tieneActaNacimiento: boolean;
      tieneCertificadoPrepa: boolean;
      tieneCertificadoLicenciatura: boolean;
      tieneTitulo: boolean;
      tieneCedula: boolean;
      inglesB1: boolean;
      actividadesComplementarias: boolean;
      servicioSocial: boolean;
      residenciaProfesional: boolean;
      fechaTitulacion?: string;
    };
  };
  fechaCreacion: Date | string;
  fechaActualizacion: Date | string;
  version?: number;
}

export interface SinodalCatalogoItem {
  idSinodal: string;
  gradoAcademico: string;
  nombreCompleto: string;
  departamento: string;
  activo?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class TitulacionFrontendService {
  private http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/api/v3/academico/titulacion`;

  private readonly STORAGE_FINOPS_KEY = 'sigah_verificamex_finops_log_v1';

  /**
   * Asocia un Título Histórico y Cédula Profesional directamente al Trámite de Titulación
   * existente del alumno o crea el vínculo con su Expediente en PostgreSQL al 100%.
   */
  asociarTituloHistoricoConExpediente(params: {
    idTramiteExistente?: string;
    idExpediente?: string;
    numControl: string;
    libroNumero: string;
    fojaNumero: string;
    folioTitulo: string;
    cedulaProfesional: string;
    presidenteNombre?: string;
    secretarioNombre?: string;
    vocalNombre?: string;
  }): Observable<TramiteTitulacionItem> {
    const metadataLibroYTitulo = {
      libroActasNumero: params.libroNumero,
      fojaActaNumero: params.fojaNumero,
      numeroActa: params.fojaNumero,
      folioTituloProfesional: params.folioTitulo,
      folioAvisoSinodales006_03: params.folioTitulo,
      cedulaProfesionalSep: params.cedulaProfesional,
      presidenteNombre: params.presidenteNombre || 'Jurado Histórico ITD',
      secretarioNombre: params.secretarioNombre || 'Secretaría de Actas ITD',
      vocalNombre: params.vocalNombre || 'Vocalía Académica ITD',
      fechaExamenProtocolario: new Date().toISOString().split('T')[0],
      esRegistroHistoricoDirecto: true,
      derechosPagados: true
    };

    // 1. Si el número de control ya cuenta con un Trámite de Titulación en BD, lo actualizamos directo a 100%
    if (params.idTramiteExistente) {
      return this.avanzarFaseFSM(
        params.idTramiteExistente,
        EstadoTitulacionFSM.FINALIZADO_ENTREGADO,
        metadataLibroYTitulo
      ).pipe(
        switchMap(tramiteActualizado => {
          if (params.cedulaProfesional) {
            return this.encolarValidacionCedulaSEP(
              tramiteActualizado.idTramite,
              params.cedulaProfesional
            ).pipe(
              map(() => tramiteActualizado),
              catchError(() => of(tramiteActualizado))
            );
          }
          return of(tramiteActualizado);
        })
      );
    }

    // 2. Si el alumno existe en Expedientes pero aún no tenía fila en Trámites de Titulación,
    // creamos el vínculo inicial con su matrícula/idExpediente y lo promovemos a FINALIZADO_ENTREGADO
    return this.http
      .post<any>(`${this.API_URL}/iniciar`, {
        numControl: params.numControl,
        idExpediente: params.idExpediente
      })
      .pipe(
        map(res => (res?.data ? res.data : res) as TramiteTitulacionItem),
        switchMap((nuevoTramite: { idTramite: string; }) =>
          this.avanzarFaseFSM(
            nuevoTramite.idTramite,
            EstadoTitulacionFSM.FINALIZADO_ENTREGADO,
            metadataLibroYTitulo
          )
        )
      );
  }

  listarTramitesActivos(): Observable<TramiteTitulacionItem[]> {
    return this.http.get<{ status: string; data: TramiteTitulacionItem[] }>(`${this.API_URL}/tramites`).pipe(
      map(res => res?.data || []),
      catchError(() => of([]))
    );
  }

  iniciarTramiteGatekeeper(numControl: string): Observable<TramiteTitulacionItem> {
    return this.http
      .post<{ status: string; data: TramiteTitulacionItem }>(
        `${this.API_URL}/iniciar/${encodeURIComponent(numControl.trim())}`,
        {}
      )
      .pipe(map(res => res.data));
  }

  actualizarRequisitosFase1(numControl: string, payload: any): Observable<any> {
    return this.http.patch(
      `${this.API_URL}/expediente/${encodeURIComponent(numControl.trim())}/requisitos`,
      payload
    );
  }

  avanzarFaseFSM(
    idTramite: string,
    estadoDestino: EstadoTitulacionFSM,
    metadatosFase?: Partial<MetadatosProtocoloTecNM>
  ): Observable<TramiteTitulacionItem> {
    return this.http
      .patch<{ status: string; data: TramiteTitulacionItem }>(
        `${this.API_URL}/tramite/${idTramite}/avanzar-fsm`,
        { estadoDestino, metadatosFase }
      )
      .pipe(map(res => res.data));
  }

  estamparFirmaSinodalSmartContract(
    idTramite: string,
    payload: {
      rolSinodal: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL';
      pinFirmaPlano: string;
      idUsuarioSinodal?: string;
    }
  ): Observable<{ quorumCompletado: boolean; selloEmitido: string }> {
    return this.http
      .post<{ status: string; data: { quorumCompletado: boolean; selloEmitido: string } }>(
        `${this.API_URL}/tramite/${idTramite}/firmar-acta`,
        payload
      )
      .pipe(map(res => res.data));
  }

  encolarValidacionCedulaSEP(idTramite: string, cedula: string): Observable<any> {
    return this.http.post(`${this.API_URL}/tramite/${idTramite}/validar-cedula-sep`, { cedula });
  }

  /**
   * Obtiene el contador local FinOps para mostrar en la UI cuántos tokens quedan
   * de la capa gratuita de 100 tokens (3 tokens por consulta real).
   */
  obtenerEstadoFinOpsVerificamex(): {
    tokensIniciales: number;
    tokensConsumidos: number;
    tokensRestantes: number;
    consultasRestantes: number;
    registroPorMatriculaDia: Record<string, { fechaIso: string; curp: string; respuesta: RespuestaValidacionRenapoDTO }>;
  } {
    const raw = localStorage.getItem(this.STORAGE_FINOPS_KEY);
    let data = {
      tokensConsumidos: 0,
      registroPorMatriculaDia: {} as Record<string, { fechaIso: string; curp: string; respuesta: RespuestaValidacionRenapoDTO }>
    };

    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {}
    }

    const tokensRestantes = Math.max(0, 100 - (data.tokensConsumidos || 0));
    return {
      tokensIniciales: 100,
      tokensConsumidos: data.tokensConsumidos || 0,
      tokensRestantes,
      consultasRestantes: Math.floor(tokensRestantes / 3),
      registroPorMatriculaDia: data.registroPorMatriculaDia || {}
    };
  }

  /**
   * Verifica si el expediente ya fue consultado el día de hoy (YYYY-MM-DD)
   * para bloquear llamadas repetidas durante pruebas de estrés.
   */
  yaConsultoCurpHoy(numControl: string): {
    consultadoHoy: boolean;
    registroPrevio?: { fechaIso: string; curp: string; respuesta: RespuestaValidacionRenapoDTO };
  } {
    const hoy = new Date().toISOString().split('T')[0];
    const estado = this.obtenerEstadoFinOpsVerificamex();
    const llave = `${(numControl || '').trim().toUpperCase()}_${hoy}`;
    const previo = estado.registroPorMatriculaDia[llave];
    return { consultadoHoy: Boolean(previo), registroPrevio: previo };
  }

  /**
   * Actualiza la bitácora FinOps tras recibir respuesta del Backend NestJS.
   */
  private registrarConsumoTokenVerificamex(
    numControl: string,
    curp: string,
    respuesta: RespuestaValidacionRenapoDTO,
    descontarTokensReales: boolean
  ): void {
    const hoy = new Date().toISOString().split('T')[0];
    const estado = this.obtenerEstadoFinOpsVerificamex();
    const llave = `${(numControl || '').trim().toUpperCase()}_${hoy}`;

    estado.registroPorMatriculaDia[llave] = {
      fechaIso: new Date().toISOString(),
      curp: curp.trim().toUpperCase(),
      respuesta
    };

    const nuevoConsumo = descontarTokensReales
      ? Math.min(100, estado.tokensConsumidos + 3)
      : estado.tokensConsumidos;

    localStorage.setItem(
      this.STORAGE_FINOPS_KEY,
      JSON.stringify({
        tokensConsumidos: nuevoConsumo,
        registroPorMatriculaDia: estado.registroPorMatriculaDia
      })
    );
  }

  /**
   * Función 100% Segura:
   * - No recibe ni envía API Keys desde el navegador.
   * - Viaja autenticada únicamente con el JWT institucional hacia NestJS.
   * - NestJS lee process.env.VERIFICAMEX_API_KEY en el servidor, consulta RENAPO y actualiza PostgreSQL.
   */
  validarCurpVerificamex(
    numControl: string,
    curp: string,
    usarApiRealVerificamex: boolean = false
  ): Observable<RespuestaValidacionRenapoDTO> {
    const matriculaLimpia = (numControl || '').trim().toUpperCase();
    const curpLimpia = (curp || '').trim().toUpperCase();

    // 1. Escudo local de 1 consulta diaria por expediente (0 tráfico de red si ya se validó hoy)
    const verificacionDia = this.yaConsultoCurpHoy(matriculaLimpia);
    if (verificacionDia.consultadoHoy && verificacionDia.registroPrevio) {
      return of({
        ...verificacionDia.registroPrevio.respuesta,
        desdeCacheDiario: true
      });
    }

    // 2. Petición limpia hacia nuestro propio Backend en NestJS
    return this.http
      .post<RespuestaValidacionRenapoDTO>(`${this.API_URL}/validar-curp-renapo`, {
        numControl: matriculaLimpia,
        curp: curpLimpia,
        usarApiReal: usarApiRealVerificamex
      })
      .pipe(
        map(res => {
          const descontar = Number(res?.tokensConsumidosEnPeticion) > 0 && !res?.desdeCacheDiario;
          this.registrarConsumoTokenVerificamex(matriculaLimpia, curpLimpia, res, descontar);
          return res;
        })
      );
  }

  private readonly STORAGE_SINODALES_KEY = 'sigah_catalogo_sinodales_v1';

  private obtenerSemillaSinodalesLocal(): SinodalCatalogoItem[] {
    const raw = localStorage.getItem(this.STORAGE_SINODALES_KEY);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {}
    }
    const base: SinodalCatalogoItem[] = [
      { idSinodal: 'SIN-01', gradoAcademico: 'Dr.', nombreCompleto: 'Marco Antonio Gurrola', departamento: 'Sistemas y Computación' },
      { idSinodal: 'SIN-02', gradoAcademico: 'M.C.', nombreCompleto: 'Claudia Elena Vázquez', departamento: 'Sistemas y Computación' },
      { idSinodal: 'SIN-03', gradoAcademico: 'Ing.', nombreCompleto: 'Roberto Carlos Salinas', departamento: 'Ingeniería y Logística' },
      { idSinodal: 'SIN-04', gradoAcademico: 'M.I.', nombreCompleto: 'Fernando Hernández', departamento: 'Sistemas y Computación' },
      { idSinodal: 'SIN-05', gradoAcademico: 'Dra.', nombreCompleto: 'Niltza Iracema González García', departamento: 'Servicios Escolares / Titulación' },
      { idSinodal: 'SIN-06', gradoAcademico: 'Dra.', nombreCompleto: 'Mayela Lechuga Nevárez', departamento: 'Gestión y Transformación Digital' }
    ];
    localStorage.setItem(this.STORAGE_SINODALES_KEY, JSON.stringify(base));
    return base;
  }

  listarCatalogoSinodales(): Observable<SinodalCatalogoItem[]> {
    return this.http.get<any>(`${this.API_URL}/catalogo-sinodales`).pipe(
      map(res => {
        const lista = Array.isArray(res) ? res : res?.data || [];
        if (lista.length > 0) {
          localStorage.setItem(this.STORAGE_SINODALES_KEY, JSON.stringify(lista));
          return lista;
        }
        return this.obtenerSemillaSinodalesLocal();
      }),
      catchError(() => of(this.obtenerSemillaSinodalesLocal()))
    );
  }

  registrarNuevoSinodal(dto: {
    gradoAcademico: string;
    nombreCompleto: string;
    departamento: string;
  }): Observable<SinodalCatalogoItem> {
    return this.http.post<any>(`${this.API_URL}/catalogo-sinodales`, dto).pipe(
      map(res => res?.data || res),
      catchError(() => {
        const actual = this.obtenerSemillaSinodalesLocal();
        const nuevo: SinodalCatalogoItem = {
          idSinodal: `SIN-${Date.now().toString().slice(-4)}`,
          gradoAcademico: dto.gradoAcademico,
          nombreCompleto: dto.nombreCompleto.trim(),
          departamento: dto.departamento.trim() || 'Academia Institucional ITD'
        };
        actual.unshift(nuevo);
        localStorage.setItem(this.STORAGE_SINODALES_KEY, JSON.stringify(actual));
        return of(nuevo);
      })
    );
  }

}