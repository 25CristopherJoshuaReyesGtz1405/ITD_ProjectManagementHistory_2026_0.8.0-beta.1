import { validarCurpMatematicaUi } from './validador-curp-mx.util';

export const REGEX_SIGAH_ZOD = {
  // Matrículas ITD / TecNM / Históricas (ej. 22041100, C22040000, B86040099, 98041234)
  MATRICULA: /^[A-Z]{0,2}\d{6,10}$/,
  // Nombres y apellidos en español (letras con acentos, Ñ, espacios, punto y apóstrofe)
  NOMBRE_PERSONA: /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'.\-\s]{2,100}$/,
  // RFC oficial SAT (Persona Física 13 o Moral 12)
  RFC_MX: /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/,
  // Generación académica YYYY-YYYY
  GENERACION: /^(\d{4})-(\d{4})$/,
  // Folio digital institucional (ej. FD-22041100)
  FOLIO_DIGITAL: /^[A-Z0-9\-_]{4,30}$/,
  // Código OTP exacto de 6 dígitos
  OTP_6_DIGITOS: /^\d{6}$/,
} as const;

export const LIMITES_SIGAH_ZOD = {
  NOMBRE_MIN: 2,
  NOMBRE_MAX: 100,
  APELLIDOS_MIN: 2,
  APELLIDOS_MAX: 120,
  OBSERVACIONES_MAX: 500,
  OBSERVACIONES_DANO_MIN: 5,
  DOCUMENTO_ALTERNO_MIN: 4,
  DOCUMENTO_ALTERNO_MAX: 60,
  INSTITUCION_ORIGEN_MIN: 3,
  INSTITUCION_ORIGEN_MAX: 120,
  ANIO_MIN_HISTORICO: 1948, // Fundación del Instituto Tecnológico de Durango
} as const;

export type SeccionModalExpediente = 'IDENTIDAD' | 'TRAYECTORIA' | 'TITULACION';

export interface ResultadoValidacionModal {
  valido: boolean;
  errores: string[];
  campoFoco?: string;
  seccionFoco?: SeccionModalExpediente;
}

export function validarMatriculaSigah(raw: string): string | null {
  const mat = String(raw || '').trim().toUpperCase();
  if (!mat) return 'La matrícula / número de control es obligatoria.';
  if (!REGEX_SIGAH_ZOD.MATRICULA.test(mat)) {
    return 'Formato de matrícula inválido (6 a 10 dígitos, opcional prefijo de 1–2 letras, ej. 22041100 o C22040000).';
  }
  return null;
}

export function validarNombrePersonaSigah(raw: string, etiqueta = 'Nombre(s)'): string | null {
  const limpio = String(raw || '').trim();
  if (limpio.length < LIMITES_SIGAH_ZOD.NOMBRE_MIN) {
    return `${etiqueta} debe contener al menos ${LIMITES_SIGAH_ZOD.NOMBRE_MIN} caracteres.`;
  }
  if (limpio.length > LIMITES_SIGAH_ZOD.APELLIDOS_MAX) {
    return `${etiqueta} excede el máximo permitido (${LIMITES_SIGAH_ZOD.APELLIDOS_MAX} caracteres).`;
  }
  if (!REGEX_SIGAH_ZOD.NOMBRE_PERSONA.test(limpio)) {
    return `${etiqueta} solo admite letras y espacios (sin números ni símbolos especiales).`;
  }
  return null;
}

export function validarRfcOpcionalSigah(raw: string): string | null {
  const rfc = String(raw || '').trim().toUpperCase();
  if (!rfc) return null;
  if (!REGEX_SIGAH_ZOD.RFC_MX.test(rfc)) {
    return 'RFC inválido: debe cumplir el formato SAT de 12 o 13 caracteres (ej. AAAA000000XXX).';
  }
  return null;
}

export function validarGeneracionOpcionalSigah(raw: string): string | null {
  const gen = String(raw || '').trim();
  if (!gen) return null;
  const match = gen.match(REGEX_SIGAH_ZOD.GENERACION);
  if (!match) {
    return 'Generación inválida: utiliza el formato AAAA-AAAA (ej. 2022-2026).';
  }
  const inicio = Number(match[1]);
  const fin = Number(match[2]);
  const anioMax = new Date().getFullYear() + 10;
  if (inicio < LIMITES_SIGAH_ZOD.ANIO_MIN_HISTORICO || fin > anioMax || fin < inicio) {
    return `Rango de generación fuera de límites institucionales (${LIMITES_SIGAH_ZOD.ANIO_MIN_HISTORICO}–${anioMax} y año fin ≥ inicio).`;
  }
  return null;
}

export function validarFechaEgresoOpcionalSigah(raw: string): string | null {
  const valor = String(raw || '').trim();
  if (!valor) return null;
  const fecha = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime())) {
    return 'Fecha de egreso inválida.';
  }
  const anio = fecha.getUTCFullYear();
  const anioMax = new Date().getFullYear() + 1;
  if (anio < LIMITES_SIGAH_ZOD.ANIO_MIN_HISTORICO || anio > anioMax) {
    return `La fecha de egreso debe estar entre ${LIMITES_SIGAH_ZOD.ANIO_MIN_HISTORICO} y ${anioMax}.`;
  }
  return null;
}

export function validarAperturaRapidaExpediente(datos: {
  matricula: string;
  nombre: string;
  apellidos: string;
  idCarrera: number;
  modalidad: string;
  observaciones?: string;
  mostrarMotivoTraslado: boolean;
  motivoIngreso?: string;
  tecnologicoOrigen?: string;
}): ResultadoValidacionModal {
  const errores: string[] = [];

  const errMat = validarMatriculaSigah(datos.matricula);
  if (errMat) errores.push(errMat);

  const errNom = validarNombrePersonaSigah(datos.nombre, 'Nombre(s)');
  if (errNom) errores.push(errNom);

  const errApe = validarNombrePersonaSigah(datos.apellidos, 'Apellidos');
  if (errApe) errores.push(errApe);

  if (!Number.isInteger(Number(datos.idCarrera)) || Number(datos.idCarrera) <= 0) {
    errores.push('Selecciona una carrera institucional válida.');
  }

  if (!['PRESENCIAL', 'VIRTUAL', 'A DISTANCIA'].includes(String(datos.modalidad || '').toUpperCase())) {
    errores.push('La modalidad educativa seleccionada no es válida.');
  }

  if (datos.observaciones && datos.observaciones.trim().length > LIMITES_SIGAH_ZOD.OBSERVACIONES_MAX) {
    errores.push(`Las observaciones no pueden exceder ${LIMITES_SIGAH_ZOD.OBSERVACIONES_MAX} caracteres.`);
  }

  if (datos.mostrarMotivoTraslado) {
    if (!String(datos.motivoIngreso || '').trim()) {
      errores.push('Selecciona el motivo de ingreso para matrículas de procedencia externa.');
    }
    const origen = String(datos.tecnologicoOrigen || '').trim();
    if (origen.length < LIMITES_SIGAH_ZOD.INSTITUCION_ORIGEN_MIN) {
      errores.push('Indica la institución de origen (mínimo 3 caracteres).');
    }
  }

  return { valido: errores.length === 0, errores };
}

export function validarEvolucionExpediente(datos: {
  nombre: string;
  apellidos: string;
  origenIdentidad: 'NACIONAL_CON_CURP' | 'HISTORICO_SIN_CURP' | 'EXTRANJERO';
  curpOficial: string;
  documentoAlterno?: string;
  rfc?: string;
  genero: string;
  folioDigital?: string;
  generacion?: string;
  fechaEgreso?: string;
  observaciones?: string;
  idNivel: number;
  idEstatus: number;
}): ResultadoValidacionModal {
  const errores: string[] = [];
  let seccionFoco: SeccionModalExpediente | undefined;

  const registrar = (mensaje: string | null, seccion: SeccionModalExpediente) => {
    if (!mensaje) return;
    errores.push(mensaje);
    if (!seccionFoco) seccionFoco = seccion;
  };

  // --- Pestaña 1: IDENTIDAD ---
  registrar(validarNombrePersonaSigah(datos.nombre, 'Nombre(s)'), 'IDENTIDAD');
  registrar(validarNombrePersonaSigah(datos.apellidos, 'Apellidos'), 'IDENTIDAD');

  if (datos.origenIdentidad === 'NACIONAL_CON_CURP' && String(datos.curpOficial || '').trim().length > 0) {
    const diagCurp = validarCurpMatematicaUi(datos.curpOficial);
    if (!diagCurp.valida) {
      registrar(diagCurp.motivo || 'CURP inválida.', 'IDENTIDAD');
    }
  }

  if (datos.origenIdentidad === 'EXTRANJERO') {
    const docAlt = String(datos.documentoAlterno || '').trim();
    if (docAlt.length < LIMITES_SIGAH_ZOD.DOCUMENTO_ALTERNO_MIN) {
      registrar(
        'Para identidad extranjera debes capturar Pasaporte o documento migratorio (mínimo 4 caracteres).',
        'IDENTIDAD',
      );
    }
  }

  registrar(validarRfcOpcionalSigah(datos.rfc || ''), 'IDENTIDAD');

  if (!['M', 'F', 'O'].includes(String(datos.genero || '').toUpperCase())) {
    registrar('El género debe ser M, F u O.', 'IDENTIDAD');
  }

  // --- Pestaña 2: TRAYECTORIA ---
  const folio = String(datos.folioDigital || '').trim().toUpperCase();
  if (folio && !REGEX_SIGAH_ZOD.FOLIO_DIGITAL.test(folio)) {
    registrar('Folio digital inválido (4 a 30 caracteres alfanuméricos o guiones).', 'TRAYECTORIA');
  }

  registrar(validarGeneracionOpcionalSigah(datos.generacion || ''), 'TRAYECTORIA');
  registrar(validarFechaEgresoOpcionalSigah(datos.fechaEgreso || ''), 'TRAYECTORIA');

  if (datos.observaciones && datos.observaciones.trim().length > LIMITES_SIGAH_ZOD.OBSERVACIONES_MAX) {
    registrar(`Las observaciones no pueden exceder ${LIMITES_SIGAH_ZOD.OBSERVACIONES_MAX} caracteres.`, 'TRAYECTORIA');
  }

  if (!Number.isInteger(Number(datos.idNivel)) || Number(datos.idNivel) <= 0) {
    registrar('Nivel académico inválido.', 'TRAYECTORIA');
  }

  if (!Number.isInteger(Number(datos.idEstatus)) || Number(datos.idEstatus) <= 0) {
    registrar('Estatus del expediente inválido.', 'TRAYECTORIA');
  }

  return { valido: errores.length === 0, errores, seccionFoco };
}