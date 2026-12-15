export interface CatalogoCarreraMin {
  idCarrera: number;
  clave: string;
  nombre: string;
}

export interface FilaExcelNormalizada {
  hoja: string;
  filaNumero: number;
  numControl: string;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  especialidadRaw: string;
  idCarreraResuelta: number | null;
  nombreCarreraResuelta: string | null;
  idNivel: number; // 1=Preparatoria, 2=Licenciatura
  idEstatus: number; // 1=Activo, 2=Concentración, 3=Baja Definitiva
  motivoClasificacion: 'ACTIVO' | 'BAJA_DEFINITIVA' | 'BAJA_EXAMEN_ESPECIAL' | 'TRASLADO';
  generacion: string | null;
  numControlBachillerato: string | null;
  datosAdicionalesRaw: string | null;
  observacionesConsolidadas: string | null;
  advertencias: string[];
  errores: string[];
}

const ALIAS_CARRERAS_HISTORICAS: Array<{ patron: RegExp; clave: string }> = [
  { patron: /\b(sistemas|isc|computacionales)\b/, clave: 'ISC' },
  { patron: /\b(inteligencia artificial|iia)\b/, clave: 'IIA' },
  { patron: /\b(informatica|lic\.?\s*en\s*informatica|ii)\b/, clave: 'II' },
  { patron: /\b(tics?|tecnologias de la informacion)\b/, clave: 'TICS' },
  { patron: /\b(bioquimica|ibq)\b/, clave: 'IBQ' },
  { patron: /\b(quimica|iq)\b/, clave: 'IQ' },
  { patron: /\b(electrica|ie)\b/, clave: 'IE' },
  { patron: /\b(electronica|iec)\b/, clave: 'IEC' },
  { patron: /\b(biomedica|ibm)\b/, clave: 'IBM' },
  { patron: /\b(semiconductores|is)\b/, clave: 'IS' },
  { patron: /\b(industrial|iind|produccion)\b/, clave: 'IIND' },
  { patron: /\b(mecatronica|imc)\b/, clave: 'IMC' },
  { patron: /\b(mecanica|im)\b/, clave: 'IM' },
  { patron: /\b(arquitectura|arq)\b/, clave: 'ARQ' },
  { patron: /\b(civil|ic)\b/, clave: 'IC' },
  { patron: /\b(administracion|empresas|lae|la)\b/, clave: 'LA' },
  { patron: /\b(gestion empresarial|ige)\b/, clave: 'IGE' },
  { patron: /\b(logistica|il)\b/, clave: 'IL' },
];

export function normalizarTextoSinAcentos(texto: unknown): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function capitalizarNombreInstitucional(texto: unknown): string {
  const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim();
  if (!limpio) return '';
  return limpio
    .toLowerCase()
    .split(' ')
    .map((p) => (p.length > 0 ? p[0].toUpperCase() + p.slice(1) : ''))
    .join(' ');
}

export function inferirGeneracionDesdeControl(numControl: string): string | null {
  const digitos = numControl.replace(/\D/g, '');
  if (digitos.length < 4) return null;
  const anioCorto = parseInt(digitos.slice(0, 2), 10);
  if (Number.isNaN(anioCorto)) return null;
  const anioInicio = anioCorto <= 30 ? 2000 + anioCorto : 1900 + anioCorto;
  if (anioInicio < 1948 || anioInicio > 2030) return null;
  return `${anioInicio}-${anioInicio + 4}`;
}

export function resolverCarreraHistorica(
  especialidadRaw: string,
  catalogo: CatalogoCarreraMin[],
): { idCarrera: number | null; nombre: string | null; esSoloBachillerato: boolean } {
  const norm = normalizarTextoSinAcentos(especialidadRaw).toLowerCase();
  if (!norm) {
    return { idCarrera: null, nombre: null, esSoloBachillerato: false };
  }

  if (/\bbachillerato\b|\bpreparatoria\b|\btecnico\b/.test(norm) && !/\bing/.test(norm)) {
    return {
      idCarrera: catalogo[0]?.idCarrera ?? 1,
      nombre: 'Bachillerato Tecnológico ITD (Histórico)',
      esSoloBachillerato: true,
    };
  }

  // 1. Coincidencia exacta por clave o nombre normalizado
  const exacta = catalogo.find((c) => {
    const claveNorm = normalizarTextoSinAcentos(c.clave).toLowerCase();
    const nomNorm = normalizarTextoSinAcentos(c.nombre).toLowerCase();
    return norm === claveNorm || norm === nomNorm || nomNorm.includes(norm);
  });
  if (exacta) {
    return { idCarrera: exacta.idCarrera, nombre: exacta.nombre, esSoloBachillerato: false };
  }

  // 2. Coincidencia por alias históricos (planes antiguos del ITD)
  for (const regla of ALIAS_CARRERAS_HISTORICAS) {
    if (regla.patron.test(norm)) {
      const match = catalogo.find((c) => c.clave.toUpperCase() === regla.clave);
      if (match) {
        return { idCarrera: match.idCarrera, nombre: match.nombre, esSoloBachillerato: false };
      }
    }
  }

  return { idCarrera: null, nombre: null, esSoloBachillerato: false };
}

/**
 * Extrae el valor de una fila tolerando variaciones en los encabezados del Excel
 * (acentos, puntos, paréntesis, mayúsculas/minúsculas).
 */
export function leerColumnaTolerante(
  filaCruda: Record<string, unknown>,
  patrones: RegExp[],
): string {
  for (const [llave, valor] of Object.entries(filaCruda)) {
    const llaveNorm = normalizarTextoSinAcentos(llave)
      .toLowerCase()
      .replace(/[.:()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (patrones.some((p) => p.test(llaveNorm))) {
      const txt = String(valor ?? '').trim();
      if (txt) return txt;
    }
  }
  return '';
}

export function clasificarFilaHistoricaExcel(
  filaCruda: Record<string, unknown>,
  hoja: string,
  filaNumero: number,
  catalogoCarreras: CatalogoCarreraMin[],
  idCarreraFallback = 1,
): FilaExcelNormalizada {
  const advertencias: string[] = [];
  const errores: string[] = [];

  const numControl = leerColumnaTolerante(filaCruda, [
    /^no\s*de\s*control$/,
    /^num(ero)?\s*de\s*control$/,
    /^matricula$/,
    /^control$/,
  ])
    .toUpperCase()
    .replace(/\s+/g, '');

  const primerApellido = capitalizarNombreInstitucional(
    leerColumnaTolerante(filaCruda, [/^apellido\s*paterno$/, /^primer\s*apellido$/, /^paterno$/]),
  );
  const segundoApellidoRaw = capitalizarNombreInstitucional(
    leerColumnaTolerante(filaCruda, [/^apellido\s*materno$/, /^segundo\s*apellido$/, /^materno$/]),
  );
  const nombre = capitalizarNombreInstitucional(
    leerColumnaTolerante(filaCruda, [/^nombre\s*s?$/, /^nombres?$/]),
  );
  const especialidadRaw = leerColumnaTolerante(filaCruda, [/^especialidad$/, /^carrera$/, /^programa$/]);
  const numControlBachillerato =
    leerColumnaTolerante(filaCruda, [
      /control\s*anterior/,
      /bachillerato/,
      /matricula\s*anterior/,
    ])
      .toUpperCase()
      .replace(/\s+/g, '') || null;
  const datosAdicionalesRaw =
    leerColumnaTolerante(filaCruda, [
      /^datos\s*adicionales$/,
      /^observaciones$/,
      /^notas$/,
      /^estatus$/,
    ]) || null;

  // Validaciones duras (rechazan fila)
  if (!numControl || numControl.length < 4 || numControl.length > 20) {
    errores.push('Número de control ausente o longitud inválida (4 a 20 caracteres).');
  }
  if (!nombre) {
    errores.push('Nombre(s) vacío.');
  }
  if (!primerApellido) {
    errores.push('Apellido paterno vacío.');
  }

  // Resolución de carrera / nivel
  const carreraMatch = resolverCarreraHistorica(especialidadRaw, catalogoCarreras);
  let idCarreraResuelta = carreraMatch.idCarrera;
  let nombreCarreraResuelta = carreraMatch.nombre;
  const idNivel = carreraMatch.esSoloBachillerato ? 1 : 2;

  if (!idCarreraResuelta) {
    idCarreraResuelta = idCarreraFallback;
    nombreCarreraResuelta =
      catalogoCarreras.find((c) => c.idCarrera === idCarreraFallback)?.nombre ?? 'Por asignar';
    advertencias.push(
      especialidadRaw
        ? `Especialidad "${especialidadRaw}" no reconocida exactamente; asignada a carrera base con nota.`
        : 'Sin especialidad capturada; asignada a carrera base para saneamiento posterior.',
    );
  }

  // Clasificación semántica de Datos Adicionales (Bajas / Examen Especial / Traslados)
  const adicionalNorm = normalizarTextoSinAcentos(datosAdicionalesRaw || '').toLowerCase();
  let idEstatus = 1; // Activo en Archivo Trámite
  let motivoClasificacion: FilaExcelNormalizada['motivoClasificacion'] = 'ACTIVO';

  if (/baja\s*(por\s*)?examen\s*especial|examen\s*especial/.test(adicionalNorm)) {
    idEstatus = 3; // Baja Definitiva
    motivoClasificacion = 'BAJA_EXAMEN_ESPECIAL';
  } else if (/\bbaja(\s*definitiva|\s*temporal|\s*academica)?\b/.test(adicionalNorm)) {
    idEstatus = 3;
    motivoClasificacion = 'BAJA_DEFINITIVA';
  } else if (/\b(traslado|movilidad|cambio\s*de\s*especialidad|equivalencia|convalidacion)\b/.test(adicionalNorm)) {
    motivoClasificacion = 'TRASLADO';
  }

  // Consolidación estructurada de observaciones (trazable para búsquedas y saneamiento)
  const etiquetasObs: string[] = [`[EXCEL_HOJA:${hoja}]`];
  if (numControlBachillerato) {
    etiquetasObs.push(`[BACHILLERATO:${numControlBachillerato}]`);
  }
  if (carreraMatch.esSoloBachillerato || !carreraMatch.idCarrera) {
    if (especialidadRaw) etiquetasObs.push(`[ESPECIALIDAD_ORIG:${especialidadRaw}]`);
  }
  if (motivoClasificacion === 'BAJA_EXAMEN_ESPECIAL') {
    etiquetasObs.push('[BAJA_EXAMEN_ESPECIAL]');
  } else if (motivoClasificacion === 'BAJA_DEFINITIVA') {
    etiquetasObs.push('[BAJA_HISTORICA]');
  } else if (motivoClasificacion === 'TRASLADO') {
    etiquetasObs.push('[TRASLADO_HISTORICO]');
  }
  if (datosAdicionalesRaw) {
    etiquetasObs.push(datosAdicionalesRaw);
  }

  return {
    hoja,
    filaNumero,
    numControl,
    nombre,
    primerApellido,
    segundoApellido: segundoApellidoRaw || null,
    especialidadRaw,
    idCarreraResuelta,
    nombreCarreraResuelta,
    idNivel,
    idEstatus,
    motivoClasificacion,
    generacion: inferirGeneracionDesdeControl(numControl),
    numControlBachillerato,
    datosAdicionalesRaw,
    observacionesConsolidadas: etiquetasObs.join(' • '),
    advertencias,
    errores,
  };
}