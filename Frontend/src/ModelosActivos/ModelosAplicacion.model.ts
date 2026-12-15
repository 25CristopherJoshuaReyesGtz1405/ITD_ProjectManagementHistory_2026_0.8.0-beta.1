/**
 * SISTEMA INTEGRAL DE GESTIÓN DE ARCHIVOS HISTÓRICOS (SIGAH v3.0)
 * Modelos de Datos Relacionales y Forenses (100% Sincronizados con NestJS + TypeORM + BullMQ)
 */

// ==========================================
// 1. TIPOS GLOBALES Y WRAPPERS HTTP
// ==========================================
export type RolUsuario = 'Administrador' | 'Jefatura' | 'Titulacion' | 'Ventanilla' | 'Capturista' | 'Auditor';
export type GeneroPersona = 'M' | 'F' | 'O';

export interface RespuestaApi<T = any> {
  status: 'success' | 'procesando' | 'error';
  message?: string;
  mensaje?: string;
  total?: number;
  totalEncontrados?: number;
  jobId?: string;
  data: T;
}

// ==========================================
// 2. ESQUEMA: CONFIGURACIÓN (10 CATÁLOGOS)
// ==========================================
export interface CatalogoCarrera {
  idCarrera: number;
  clave: string;
  nombre: string;
  activo: boolean;
}

export interface CatalogoNivelAcademico {
  idNivel: number;
  nombre: string;
}

export interface CatalogoEstatusExpediente {
  idEstatus: number;
  nombre: string;
}

export interface CatalogoEstadoConservacion {
  idEstado: number;
  nombre: string;
}

export interface CatalogoEstatusPrestamo {
  idEstatusPrestamo: number;
  nombre: string;
}

export interface CatalogoMotivoPrestamo {
  idMotivo: number;
  nombre: string;
}

export interface CatalogoRolUsuario {
  idRol: number;
  nombre: RolUsuario | string;
}

export interface CatalogoTipoArchivo {
  idTipoArchivo: number;
  nombre: string;
}

// Semillas Maestras en Memoria (Espejo de ConfiguracionSeederService)
export const CATALOGO_ROLES_ITD: CatalogoRolUsuario[] = [
  /*{ idRol: 1, nombre: 'ADMIN' },
  { idRol: 2, nombre: 'JEFATURA' },
  { idRol: 3, nombre: 'TITULACION' },
  { idRol: 4, nombre: 'VENTANILLA' },*/

  { idRol: 1, nombre: 'Administrador' },
  { idRol: 2, nombre: 'Ventanilla' },
  { idRol: 3, nombre: 'Titulacion' }, 

];

export const CATALOGO_NIVELES_ITD: CatalogoNivelAcademico[] = [
  { idNivel: 1, nombre: 'Preparatoria' },
  { idNivel: 2, nombre: 'Licenciatura' },
  { idNivel: 3, nombre: 'Maestría' },
  { idNivel: 4, nombre: 'Doctorado' },
];

export const CATALOGO_ESTATUS_EXPEDIENTE_ITD: CatalogoEstatusExpediente[] = [
  { idEstatus: 1, nombre: 'Activo en Archivo Trámite' },
  { idEstatus: 2, nombre: 'Transferido a Archivo Concentración' },
  { idEstatus: 3, nombre: 'Baja Definitiva' },
];

export const CATALOGO_ESTATUS_PRESTAMO_ITD: CatalogoEstatusPrestamo[] = [
  { idEstatusPrestamo: 1, nombre: 'SOLICITADO' },
  { idEstatusPrestamo: 2, nombre: 'RECHAZADO' },
  { idEstatusPrestamo: 3, nombre: 'VENCIDO' },
  { idEstatusPrestamo: 4, nombre: 'EN CUSTODIA' },
  { idEstatusPrestamo: 5, nombre: 'DEVUELTO' },
];

export const CATALOGO_MOTIVOS_PRESTAMO_ITD: CatalogoMotivoPrestamo[] = [
  { idMotivo: 1, nombre: 'Consulta en Ventanilla / Cotejo' },
  { idMotivo: 2, nombre: 'Trámite de Titulación' },
  { idMotivo: 3, nombre: 'Validación de Servicio Social' },
  { idMotivo: 4, nombre: 'Digitalización / Escaneo Forense' },
  { idMotivo: 5, nombre: 'Auditoría de Jefatura' },
];

export const CATALOGO_ESTADO_CONSERVACION_ITD: CatalogoEstadoConservacion[] = [
  { idEstado: 1, nombre: 'BUENO' },
  { idEstado: 2, nombre: 'REGULAR' },
  { idEstado: 3, nombre: 'DETERIORADO' },
  { idEstado: 4, nombre: 'INCOMPLETO' },
];

export const CATALOGO_TIPOS_ARCHIVO_ITD: CatalogoTipoArchivo[] = [
  { idTipoArchivo: 1, nombre: 'Acta de Nacimiento' },
  { idTipoArchivo: 2, nombre: 'Certificado de Bachillerato' },
  { idTipoArchivo: 3, nombre: 'Certificado de Licenciatura / Kardex' },
  { idTipoArchivo: 4, nombre: 'Título Profesional' },
  { idTipoArchivo: 5, nombre: 'Constancia de Servicio Social' },
  { idTipoArchivo: 6, nombre: 'Expediente Integral / Otro' },
];

export const CATALOGO_CARRERAS_ITD: CatalogoCarrera[] = [
  { idCarrera: 1, clave: 'ISC',  nombre: 'Ingeniería en Sistemas Computacionales', activo: true },
  { idCarrera: 2, clave: 'IIA',  nombre: 'Ingeniería en Inteligencia Artificial', activo: true },
  { idCarrera: 3, clave: 'II',   nombre: 'Ingeniería en Informática', activo: true },
  { idCarrera: 4, clave: 'TICS', nombre: 'Ingeniería en Tecnologías De La Información y Comunicación', activo: true },
  { idCarrera: 5, clave: 'IBQ',  nombre: 'Ingeniería en Bioquímica', activo: true },
  { idCarrera: 6, clave: 'IQ',   nombre: 'Ingeniería en Química', activo: true },
  { idCarrera: 7, clave: 'IE',   nombre: 'Ingeniería en Eléctrica', activo: true },
  { idCarrera: 8, clave: 'IEC',  nombre: 'Ingeniería en Electrónica', activo: true },
  { idCarrera: 9, clave: 'IBM',  nombre: 'Ingeniería en Biomédica', activo: true },
  { idCarrera: 10, clave: 'IS',  nombre: 'Ingeniería en Semiconductores', activo: true },
  { idCarrera: 11, clave: 'IIND', nombre: 'Ingeniería en Industrial', activo: true },
  { idCarrera: 12, clave: 'IM',  nombre: 'Ingeniería en Mecánica', activo: true },
  { idCarrera: 13, clave: 'IMC', nombre: 'Ingeniería en Mecatrónica', activo: true },
  { idCarrera: 14, clave: 'ARQ', nombre: 'Arquitectura', activo: true },
  { idCarrera: 15, clave: 'IC',  nombre: 'Ingeniería Civil', activo: true },
  { idCarrera: 16, clave: 'LA',  nombre: 'Licenciatura en Administración', activo: true },
  { idCarrera: 17, clave: 'IGE', nombre: 'Ingeniería en Gestión Empresarial', activo: true },
  { idCarrera: 18, clave: 'IL',  nombre: 'Ingeniería en Logística', activo: true },
];

// ==========================================
// 3. ESQUEMA: IDENTIDAD (`identidad.persona` y `identidad.usuario`)
// ==========================================
export interface Persona {
  idPersona: string;
  curp: string;
  rfc?: string | null;
  nombre: string;
  primerApellido: string;
  segundoApellido?: string | null;
  genero?: GeneroPersona | null;
  fechaCreacion?: string | Date;
  fechaActualizacion?: string | Date;
  fechaBaja?: string | Date | null;
  version?: number;
}

export interface CrearPersonaDTO {
  curp: string;
  rfc?: string;
  nombre: string;
  primerApellido: string;
  segundoApellido?: string;
  genero?: GeneroPersona;
}

export type ActualizarPersonaDTO = Partial<CrearPersonaDTO>;

export interface Usuario {
  idUsuario: string;
  uidFirebase: string;
  email: string;
  nombreCompleto: string;
  rol: CatalogoRolUsuario | RolUsuario | any;
  departamento: string;
  trustScore: number;
  ultimoAcceso?: string | Date;
  fechaCreacion?: string | Date;
  fechaBaja?: string | Date | null;
}

export interface PerfilUsuarioDTO {
  usuarioActual: {
    idUsuario?: string;
    uid: string;
    email: string;
    nombreCompleto: string;
    rol: RolUsuario;
    departamento: string;
    trustScore: number;
    activo: boolean;
  };
  rol: RolUsuario;
  personaActual: Persona | null;
}

// ==========================================
// 4. ESQUEMA: ACADÉMICO (`academico.expediente`, `titulacion`, `expediente_auditoria`)
// ==========================================
export interface Titulacion {
  idTitulacion?: string;
  tieneActaNacimiento: boolean;
  tieneCertificadoPrepa: boolean;
  tieneCertificadoLicenciatura: boolean;
  tieneTitulo: boolean;
  tieneCedula: boolean;
  inglesB1: boolean;
  actividadesComplementarias: boolean;
  servicioSocial: boolean;
  residenciaProfesional: boolean;
  fechaTitulacion?: string | Date | null;
  fechaActualizacion?: string | Date;
  fechaBaja?: string | Date | null;
}

export interface ArchivoDigital {
  idArchivo: string;
  nombreOriginal: string;
  rutaLocal: string;
  pesoBytes: string;
  hashSha256?: string;
  contenidoTexto?: string;
  tipoArchivo?: CatalogoTipoArchivo;
  usuarioSubio?: Partial<Usuario>;
  fechaCreacion: string | Date;
  fechaBaja?: string | Date | null;
  urlVisor?: string;
}

export interface UbicacionTopografica {
  idUbicacion?: string;
  edificio?: string;
  estante?: string;
  caja: string;
  carpeta: string;
  estadoConservacion?: CatalogoEstadoConservacion | string | any;
  observacionesFisicas?: string;
  fechaActualizacion?: string | Date;
  fechaBaja?: string | Date | null;
}

export interface ExpedienteAuditoria {
  idAuditoria: string;
  tipoAccion: string;
  detallesCambio: Record<string, any>;
  ipOrigen?: string;
  fechaAccion: string | Date;
  usuarioAccion?: Partial<Usuario>;
}

export interface Expediente {
  idExpediente: string;
  numControl: string;
  folioDigital?: string;
  generacion?: string;
  modalidad?: string;
  fechaEgreso?: string | Date;

  // Relaciones de TypeORM (ExpedienteEntity)
  persona?: Persona;
  carrera?: CatalogoCarrera | string | any;
  nivelAcademico?: CatalogoNivelAcademico | string | any;
  estatus?: CatalogoEstatusExpediente | string | any;
  titulacion?: Titulacion;
  ubicacionFisica?: UbicacionTopografica;
  archivosDigitales?: ArchivoDigital[];
  prestamos?: Prestamo[];
  historialAuditoria?: ExpedienteAuditoria[];

  // Propiedades normalizadas para compatibilidad visual en componentes UI
  ubicacion?: UbicacionTopografica;
  nivel?: string;
  archivos?: ArchivoDigital[];
  bloqueadoHistorico?: boolean;

  fechaCreacion?: string | Date;
  fechaActualizacion?: string | Date;
  fechaBaja?: string | Date | null;

  observaciones?: string; // <-- Nueva válvula de escape operativa
}

export interface historial_auditoria{

  numControl: string; 
      alertasSeguridad: [], // Si hubo intentos de hacking a este expediente
      cadenaCustodiaFisica:
      {}
        folio: string,
        fechaSalida: string | Date,
        motivo: string,
        estatus: string,
        entregadoPor: string,
        recibidoPor: string
}

export interface CrearExpedienteDTO {
  numControl: string;
  idPersona: string;
  idCarrera: number;
  idNivel: number;
  idEstatus: number;
  folioDigital?: string;
  generacion?: string;
  modalidad?: string;
}

export interface BuscarExpedienteDTO {
  termino?: string;
  id_carrera?: number;
}

export interface ActualizarExpedienteDTO {
  idEstatus?: number;
  fechaEgreso?: string;
  folioDigital?: string;
  idNivelAcademico?: number;
}

// ==========================================
// 5. ESQUEMA: ARCHIVO FÍSICO (`archivo_fisico.prestamo` y `digitalizacion`)
// ==========================================
export interface Prestamo {
  idPrestamo: string;                         // UUID v4 en PostgreSQL
  folio: string;                              // Ej: PR-2026-4821

  // Relaciones de TypeORM (PrestamoEntity)
  expediente?: Expediente;
  usuarioSolicitante?: Usuario;
  usuarioAutoriza?: Usuario;
  motivo?: CatalogoMotivoPrestamo;
  estatusPrestamo?: CatalogoEstatusPrestamo;
  estadoConservacionRetorno?: CatalogoEstadoConservacion;

  // Tiempos y Observaciones
  fechaSalida?: string | Date | null;
  fechaVencimiento?: string | Date | null;
  fechaRetorno?: string | Date | null;
  observacionesSalida?: string | null;
  observacionesRetorno?: string | null;

  // Zero-Trust MFA (OTP)
  otpHashed?: string | null;
  otpExpiracion?: string | Date | null;

  // Auditoría
  fechaCreacion?: string | Date;
  fechaActualizacion?: string | Date;
  fechaBaja?: string | Date | null;
}

export interface SolicitarPrestamoDTO {
  idExpediente: string;
  idMotivo: number;
  observacionesSalida?: string;
}

export interface EntregarExpedienteDTO {
  folio: string;
  otp: string;
}

export interface RegenerarOtpDTO {
  folio: string;
}

export interface DevolverExpedienteDTO {
  folio: string;
  idEstadoConservacionRetorno: number;
  observacionesRetorno?: string;
}

export interface RespuestaSolicitudPrestamo {
  folio: string;
  mensaje: string;
  otp: string;
  expira: string | Date;
}

export interface RespuestaEntregaPrestamo {
  mensaje: string;
  folio: string;
  fechaSalida: string | Date;
  estadoActual: string;
}

export interface RespuestaDevolucionPrestamo {
  mensaje: string;
  folio: string;
  fechaRetorno: string | Date;
  estadoActual: string;
}

export interface RespuestaAcervoDocumental {
  expediente: {
    idInterno: string;
    numeroControl: string;
  };
  totalDocumentos: number;
  documentos: ArchivoDigital[];
}

// ==========================================
// 6. INTELIGENCIA DE NEGOCIOS (BI), OCR Y AUDITORÍA FORENSE
// ==========================================
export interface ResultadoBusquedaOcr {
  terminoBuscado: string;
  coincidenciasEncontradas: number;
  resultados: {
    alumno: string;
    documentoEncontrado: string;
    idArchivo: string;
  }[];
}

export interface EstadisticasDemograficas {
  resumenGlobal: {
    totalExpedientesActivos: number;
  };
  demografia: {
    porCarrera: { carrera: string; total: number }[];
  };
  historiaAcademica: {
    porGeneracion: { generacion: string; total: number }[];
    porAnioEgreso: { anio: number; total: number }[];
  };
}

export interface ReporteAuditoriaIntegridad {
  numeroControl: string;
  idInternoOculto: string;
  fechaAuditoria: string | Date;
  totalArchivosAuditados: number;
  veredictoGlobal: 'INTEGRO' | 'PELIGRO_CRITICO' | 'SIN_ARCHIVOS';
  reporte: {
    idArchivo: string;
    documento: string;
    estatus: 'SELLADO_INICIAL' | 'INTEGRO' | 'CORRUPTO_O_ALTERADO' | 'DESAPARECIDO';
    hash?: string;
    hashEsperado?: string;
    hashEncontrado?: string;
    mensaje: string;
  }[];
}

export interface AnaliticaTrayectoria {
  identidad: {
    numeroControl: string;
    generacion: string;
    estatusActual: string;
  };
  saludDocumental: {
    documentosEnBoveda: number;
    clasificacion: string;
  };
  actividadFisica: {
    prestamosActivosEnCurso: number;
    alertaPrestamo: string;
  };
  antiguedad: {
    diasEnSistema: number;
    fechaApertura: string | Date;
  };
}

export interface HistorialForenseExpediente {
  numeroControl: string;
  totalEventosRegistrados: number;
  lineaDeTiempo: {
    idEvento: string;
    fecha: string | Date;
    accion: string;
    responsable: string;
    ip: string;
    detalles: Record<string, any>;
  }[];
}

// =========================================================
// MODELOS DEL ACERVO Y BÓVEDA DIGITAL (DIGITALIZACIÓN)
// =========================================================

export interface TipoArchivo {
  idTipoArchivo: number;
  nombre: string;
  extensionRequerida?: string;
  pesoMaximoMb?: number;
  obligatorioTitulacion?: boolean;
}

export interface AcervoDocumentalExpediente {
  idExpediente: string;
  numControl: string;
  documentos: ArchivoDigital[];
  totalDocumentos?: number;
  pesoTotalBoveda?: string | number;
  ultimaSincronizacion?: Date | string;
}

