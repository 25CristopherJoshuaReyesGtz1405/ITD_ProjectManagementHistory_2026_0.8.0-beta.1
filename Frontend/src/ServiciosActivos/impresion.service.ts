import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import { FePublicaService, SolicitudFirmaDocumentoDTO, RespuestaFirmaDocumento } from './fe-publica.service';

// Inicialización segura del Virtual File System (VFS) de fuentes en pdfMake
const vfs =
  (pdfFonts as any)?.pdfMake?.vfs ||
  (pdfFonts as any)?.vfs ||
  (pdfFonts as any)?.default?.pdfMake?.vfs;
if (vfs) {
  (pdfMake as any).vfs = vfs;
}

// ============================================================================
// INTERFACES DE DATOS Y LOGOTIPOS BLOB
// ============================================================================

// ============================================================================
// INTERFAZ PARA HOJA OFICIAL DE SALUD DE INFRAESTRUCTURA Y SRE (ITD-SE-SRE-001)
// ============================================================================
export interface DatosReporteSaludInfraestructuraPdf {
  folioReporte: string;
  responsableJefatura: string;
  estadoGlobal: 'OPTIMO' | 'DEGRADADO' | 'CRITICO';
  indiceSaludGlobalPct: number;
  generadoEn: string;
  uptimeFormateado: string;
  nodeVersion: string;
  memoriaRssMb: number;
  heapUsedMb: number;
  heapLimitMb: number;
  heapUsoPorcentaje: number;
  arrayBuffersMb: number;
  eventLoopLagPromedioMs: number;
  eventLoopLagP99Ms: number;
  cpuNucleos: number;
  cpuLoad1m: number;
  discoLibreGb: number | null;
  discoTotalGb: number | null;
  discoUsoPorcentaje: number | null;
  pgEstado: string;
  pgLatenciaPingMs: number;
  pgCacheHitRatioPct: number | null;
  pgPoolTotal: number;
  pgPoolEnEspera: number;
  pgBloqueosSql: number;
  pgTamanoMb: number | null;
  redisEstado: string;
  redisLatenciaPingMs: number;
  redisMemoriaMb: number | null;
  redisEvictedKeys: number;
  firebaseActivo: boolean;
  smtpModo: string;
  seguridadVentanaMin: number;
  rechazos401: number;
  bloqueos403: number;
  rateLimit429: number;
  rechazosWsAuth: number;
  excepcionesNoAtrapadas: number;
  totalPeticionesHttp: number;
  firstPassYieldPct: number;
  latenciaGlobalP95Ms: number;
  errores5xx: number;
  peticionesLentas: number;
  umbralLentoMs: number;
  alertasPreventivas: {
    severidad: string;
    subsistema: string;
    mensaje: string;
    accionRecomendada: string;
  }[];
  colasBullMq: {
    nombre: string;
    waiting: number;
    active: number;
    completed: number;
    failedDlq: number;
    delayed: number;
  }[];
  modulosHttp: {
    dominio: string;
    estadoSalud: string;
    totalPeticiones: number;
    tasaExitoPorcentaje: number;
    latenciaPromedioMs: number;
    latenciaP95Ms: number;
    peticionesLentas: number;
    errores5xx: number;
  }[];
}

export interface LogosInstitucionalesBlobConfig {
  logoTecNMBlob?: Blob;
  logoItdBlob?: Blob;
  marcaAguaItdBlob?: Blob;
  urlLogoTecNM?: string;
  urlLogoItd?: string;
  urlMarcaAguaItd?: string;
}

export interface DatosConstanciaNoInconveniencia006_02 {
  folioTramite: string;
  folioOficio006_02: string;
  numControl: string;
  nombreEgresado: string;
  carrera: string;
  modalidad: string;
  tituloProyecto: string;
  candidatoMencion: boolean;
  operadorEmite: string;
  promedioGeneral?: number;
  folioLiberacion006_04?: string;
  folioSolicitud006_01?: string;
}

export interface DatosAvisoActoProtocolario006_03 {
  folioTramite: string;
  folioAviso006_03: string;
  numControl: string;
  nombreEgresado: string;
  carrera: string;
  fechaExamen: string;
  horaExamen: string;
  salaExamen: string;
  presidente: string;
  secretario: string;
  vocal: string;
  suplente: string;
  libroNumero: string;
  fojaNumero: string;
}

// ============================================================================
// INTERFAZ PARA EL ACTA OFICIAL DE SOPORTE TÉCNICO, FINOPS Y BULLMQ (PDF)
// ============================================================================

export interface DatosActaSoporteFinopsPdf {
  folioActa: string;
  responsableJefatura: string;
  tokensTotalesRenapo: number;
  tokensConsumidosRenapo: number;
  tokensDisponiblesRenapo: number;
  jobsOcrCompletados: number;
  jobsSepCompletados: number;
  jobsFallidosTotales: number;
  sesionesCacheLru: number;
  modoAlmacenamiento: string;
  ticketsAtendidos: {
    folioTicket: string;
    origen: string;
    numControl: string;
    asunto: string;
    estado: string;
    resolucion: string;
  }[];
  expedientesFinops: {
    numControl: string;
    nombreTitular: string;
    etapaFsm: string;
    candadoRenapo: string;
    progreso: number;
  }[];
}

export interface DatosCaratulaExpediente {
  idExpediente?: string;
  numControl: string;
  nombreTitular?: string;
  curp?: string;
  carrera?: string | { idCarrera?: number; nombre?: string; clave?: string };
  estatus?: string | { idEstatus?: number; nombre?: string };
  estadoConservacion?: string | { idEstadoConservacion?: number; nombre?: string };
  anaquel?: string;
  nivel?: string;
  caja?: string;
  ubicacionFisica?: string;
  fojasUtiles?: number;
  observaciones?: string;
  operadorGenera?: string;
  persona?: {
    curp?: string;
    nombre?: string;
    primerApellido?: string;
    segundoApellido?: string;
    email?: string;
    telefono?: string;
  };
  contenedor?: {
    nombre?: string;
    codigo?: string;
    anaquel?: string;
    nivel?: string;
  };
  titulacion?: {
    tieneActaNacimiento?: boolean;
    tieneCertificadoPrepa?: boolean;
    tieneCertificadoLicenciatura?: boolean;
    servicioSocial?: boolean;
    residenciaProfesional?: boolean;
    inglesB1?: boolean;
    actividadesComplementarias?: boolean;
  };
}

export interface DatosTicketCustodiaFisica {
  folio: string;
  numControl: string;
  nombreTitular: string;
  carrera?: string;
  motivo?: string;
  solicitante?: string;
  otp?: string;
  fecha?: string;
  estadoConservacion?: string;
}

// ============================================================================
// INTERFACES PARA REPORTES OFICIALES DE AUDITORÍA FORENSE EN PDF
// ============================================================================

export interface DatosActaAuditoriaGlobalPdf {
  folioActa: string;
  responsableJefatura: string;
  cargoResponsable?: string;
  totalExpedientesAcervo: number;
  metaInstitucional: number;
  totalPdfsDigitalizados: number;
  documentosSelladosSha256: number;
  documentosEnBovedaFriaZip: number;
  documentosPendientesSellado: number;
  porcentajeIntegridad: number;
  eventosRecientes: {
    fecha: string;
    numControl: string;
    tipoAccion: string;
    responsable: string;
    ipOrigen: string;
    resumen: string;
  }[];
}

export interface DatosDictamenForenseExpedientePdf {
  folioDictamen: string;
  numControl: string;
  nombreTitular: string;
  curp: string;
  carrera: string;
  ubicacionFisica: string;
  veredictoGlobal: string;
  responsableAuditoria: string;
  archivosAuditados: {
    nombreOriginal: string;
    estado: string;
    hashActualEnDisco: string;
    mensaje: string;
  }[];
}

// ============================================================================
// INTERFAZ PARA EL ACTA OFICIAL DE GOBERNANZA OPERATIVA Y ZERO-TRUST (PDF)
// ============================================================================

export interface DatosActaGobernanzaOperativaPdf {
  folioActa: string;
  responsableJefatura: string;
  totalOperadores: number;
  operadoresActivos: number;
  promedioTrustScore: number;
  totalSinodalesActivos: number;
  totalConveniosB2B: number;
  sesionesCacheLru: number;
  padronOperadores: {
    nombreCompleto: string;
    email: string;
    rol: string;
    departamento: string;
    trustScore: number;
    custodiaActual: number;
    estatus: string;
  }[];
  conveniosB2B: {
    institucion: string;
    folioLegal: string;
    cuotaDiaria: number;
    vencimiento: string;
    estatus: string;
  }[];
}

export interface DatosReporteEjecutivoDmaicPdf {
  folioReporte: string;
  responsableJefatura: string;
  ventanaDias: number;
  metaInstitucionalAcervo: number;
  firstPassYieldHttpPct: number;
  integridadBovedaPct: number;
  dataQualityScorePct: number;
  nivelSigmaEstimado: number;
  dpmoEstimado: number;
  cycleTimePromedioDias: number | null;
  cycleTimeMedianaDias: number | null;
  cycleTimeP95Dias: number | null;
  totalTramitesActivos: number;
  totalTramitesFinalizados: number;
  ticketsAbiertos: number;
  ticketsResueltos: number;
  mttrPromedioHoras: number | null;
  cumplimientoSla24hPct: number | null;
  totalExpedientesAcervo: number;
  avanceMetaPorcentaje: number;
  ritmoDiarioExpedientes: number;
  pdfsUltimos30Dias: number;
  dimensionesDataQuality: {
    identidadValidaPct: number;
    ubicacionTopograficaPct: number;
    respaldoDigitalSelladoPct: number;
    metadatosBaseCompletosPct: number;
  };
  circuitBreakers: { canal: string; estado: string; fallosConsecutivos: number; rechazos: number }[];
  saneamientoPrioritario: { numControl: string; titular: string; score: number; brechas: string }[];
}

@Injectable({
  providedIn: 'root'
})
export class ImpresionService {
  private http = inject(HttpClient);

  private readonly fePublicaService = inject(FePublicaService);

  // Paleta Oficial Institucional ITD / TecNM
  private readonly COLOR_GUINDA = '#5a121c';
  private readonly COLOR_GUINDA_DARK = '#3b070f';
  private readonly COLOR_ORO = '#c5a059';
  private readonly COLOR_PIZARRA = '#1e293b';
  private readonly COLOR_GRIS_SUAVE = '#f8fafc';
  private readonly COLOR_BORDE = '#cbd5e1';
  private readonly COLOR_VERDE = '#059669';

  // Caché en memoria de los Blobs convertidos a Base64 DataURL para pdfMake
  private cacheLogosBase64: {
    logoTecNM?: string;
    logoItd?: string;
    marcaAguaItd?: string;
  } = {};

  private async sellarDocumentoEnServidor(
    solicitud: SolicitudFirmaDocumentoDTO
  ): Promise<RespuestaFirmaDocumento> {
    return firstValueFrom(this.fePublicaService.firmarDocumentoOficial(solicitud));
  }

  // ==========================================================================
  // A) SERVICIOS DE IMPRESIÓN PARA EL USUARIO DE TITULACIÓN - 100% AUDITADO

  // ==========================================================================
  // 1. CONSTANCIA DE NO INCONVENIENCIA (TecNM-AC-PO-006-02) EN PDFMAKE - AUDITADO
  // ==========================================================================
  async imprimirConstanciaNoInconveniencia006_02(
    datos: DatosConstanciaNoInconveniencia006_02,
    logosBlobConfig?: LogosInstitucionalesBlobConfig
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    // 1. SELLO OFICIAL EN SERVIDOR (FASE 2: NO INCONVENIENCIA)
    const folioOficial = datos.folioOficio006_02;

    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: folioOficial,
      codigoFormatoIso: 'ITD-AC-PO-006-02', // Ajusta a tu clave ISO exacta si usas otra
      tituloDocumento: 'CONSTANCIA DE NO INCONVENIENCIA PARA ACTO PROTOCOLARIO',
      referenciaExpediente: datos.numControl,
      resumenPublico: {
        matricula: datos.numControl,
        carrera: datos.carrera,
        opcionTitulacion: datos.modalidad || 'Titulación Integral',
        faseProtocolo: 'FASE 2 — APROBADA'
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;

    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      // Marca de agua diagonal institucional
      watermark: {
        text: 'TECNM • ITD • SERVICIOS ESCOLARES',
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        italics: false,
        angle: -35
      },

      // Fondo con cintillo institucional superior y Escudo ITD como Marca de Agua Central (si existe el Blob)
      background: (currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      // Cabezal Normativo ISO 9001:2015 en todas las páginas
      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'CONSTANCIA DE NO INCONVENIENCIA PARA ACTO PROTOCOLARIO DE TITULACIÓN',
          'TecNM-AC-PO-006-02',
          'O',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      // Pie de página oficial
      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folioOficio006_02),

      content: [
        // Barra de Oficio y Fecha
        this.construirBarraMetadatosOficio(
          'DEPARTAMENTO DE SERVICIOS ESCOLARES • OFICINA DE TITULACIÓN INTEGRAL',
          'NO. DE OFICIO / CONSTANCIA:',
          datos.folioOficio006_02,
          fechaLarga
        ),

        // Destinatario
        {
          margin: [0, 8, 0, 10],
          stack: [
            { text: 'C. JEFE(A) DE LA DIVISIÓN DE ESTUDIOS PROFESIONALES', bold: true, fontSize: 10, color: '#0f172a' },
            { text: 'INSTITUTO TECNOLÓGICO DE DURANGO / TECNOLÓGICO NACIONAL DE MÉXICO', bold: true, fontSize: 9.5, color: '#334155' },
            { text: 'P R E S E N T E.', bold: true, fontSize: 10, color: this.COLOR_GUINDA, characterSpacing: 2, margin: [0, 2, 0, 0] }
          ]
        },

        // Párrafo Introductorio
        {
          text: [
            'En cumplimiento con el procedimiento normativo del Sistema de Gestión de la Calidad y el Manual de Lineamientos Académico-Administrativos del ',
            { text: 'Tecnológico Nacional de México (TecNM)', bold: true },
            ', la Jefatura del Departamento de Servicios Escolares hace constar que, tras haber efectuado la auditoría forense y revisión integral del archivo histórico correspondiente a:'
          ],
          style: 'parrafoLegal',
          margin: [0, 0, 0, 10]
        },

        // Tabla de Datos del Sustentante y Proyecto
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['30%', '70%'],
            body: [
              [
                { text: 'NOMBRE DEL SUSTENTANTE:', style: 'celdaEtiqueta' },
                { text: datos.nombreEgresado.toUpperCase(), style: 'celdaValorDestacado' }
              ],
              [
                { text: 'NÚMERO DE CONTROL:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.numControl}     |     EXPEDIENTE DIGITAL SIGAH: ${datos.folioTramite}`,
                  style: 'celdaValorMono'
                }
              ],
              [
                { text: 'PROGRAMA EDUCATIVO:', style: 'celdaEtiqueta' },
                { text: datos.carrera.toUpperCase(), style: 'celdaValorBold' }
              ],
              [
                { text: 'MODALIDAD DE TITULACIÓN:', style: 'celdaEtiqueta' },
                { text: datos.modalidad.toUpperCase(), style: 'celdaValorModalidad' }
              ],
              [
                { text: 'DENOMINACIÓN DEL PROYECTO:', style: 'celdaEtiqueta' },
                { text: `"${datos.tituloProyecto}"`, style: 'celdaValorItalica' }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Cintillo Dorado si es Candidato a Mención Honorífica
        ...(datos.candidatoMencion
          ? [
              {
                margin: [0, 0, 0, 12],
                table: {
                  widths: ['*'],
                  body: [
                    [
                      {
                        fillColor: '#fffbeb',
                        margin: [8, 6, 8, 6],
                        stack: [
                          {
                            text: '★ EXPEDIENTE CANDIDATO A MENCIÓN HONORÍFICA INSTITUCIONAL',
                            bold: true,
                            fontSize: 9.5,
                            color: '#92400e'
                          },
                          {
                            text: 'El sustentante acredita los requisitos de excelencia académica estipulados por el Tecnológico Nacional de México.',
                            fontSize: 8.5,
                            color: '#475569',
                            margin: [0, 2, 0, 0]
                          }
                        ]
                      }
                    ]
                  ]
                },
                layout: {
                  hLineWidth: () => 1.2,
                  vLineWidth: () => 1.2,
                  hLineColor: () => this.COLOR_ORO,
                  vLineColor: () => this.COLOR_ORO
                }
              }
            ]
          : []),

        // Matriz de los 8 Puntos Normativos Verificados
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['50%', '50%'],
            body: [
              [
                {
                  text: 'MATRIZ DE VERIFICACIÓN DOCUMENTAL Y NORMATIVA ACREDITADA (FASE 1 Y FASE 2)',
                  colSpan: 2,
                  fillColor: this.COLOR_GUINDA,
                  color: '#ffffff',
                  bold: true,
                  fontSize: 8.5,
                  alignment: 'center',
                  margin: [4, 4, 4, 4]
                },
                {}
              ],
              [
                { text: '✓  Acta de Nacimiento y CURP Validada (RENAPO)', style: 'itemCheck' },
                { text: '✓  Certificado de Bachillerato (Sin Invasión de Ciclos)', style: 'itemCheck' }
              ],
              [
                { text: '✓  Certificado de Licenciatura (100% de Créditos)', style: 'itemCheck' },
                { text: '✓  Constancia de Liberación de Servicio Social', style: 'itemCheck' }
              ],
              [
                { text: '✓  Acreditación de Lengua Extranjera (Inglés B1)', style: 'itemCheck' },
                { text: '✓  Liberación de Residencia y 5 Créditos Compl.', style: 'itemCheck' }
              ],
              [
                { text: '✓  Formato Institucional de No Adeudo (Labs, C.I.)', style: 'itemCheck' },
                { text: '✓  Aranceles y Derechos Financieros Conciliados', style: 'itemCheck' }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Dictamen Final
        {
          text: [
            'Por lo anteriormente expuesto, esta Jefatura declara formalmente que ',
            {
              text: 'NO EXISTE INCONVENIENCIA LEGAL, ACADÉMICA NI ADMINISTRATIVA',
              bold: true,
              color: this.COLOR_GUINDA
            },
            ' para que el(la) sustentante citado(a) proceda a la programación y celebración de su ',
            { text: 'Acto Protocolario de Recepción Profesional.', bold: true }
          ],
          style: 'parrafoLegal',
          margin: [0, 0, 0, 26]
        },

        // Bloque de Firmas Autógrafas
        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'AUTORIDAD DE FE PÚBLICA INTERNA • ITD',
          (datos.operadorEmite || 'COORDINACIÓN DE TITULACIÓN INTEGRAL').toUpperCase(),
          'OFICINA DE TITULACIÓN Y ARCHIVO HISTÓRICO (SIGAH)',
          'COTEJO Y DICTAMINACIÓN NORMATIVA'
        ),

        // Sello Criptográfico SHA-256 + QR Vectorial Nativo de pdfMake
        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'TecNM-AC-PO-006-02'),
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // 2. AVISO DE ACTO PROTOCOLARIO Y JURADO SINODAL (TecNM-AC-PO-006-03) - AUDITADO
  // ==========================================================================
  async imprimirAvisoActoProtocolario006_03(
    datos: DatosAvisoActoProtocolario006_03,
    logosBlobConfig?: LogosInstitucionalesBlobConfig
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    // 1. SELLO OFICIAL EN SERVIDOR (ITD-AC-PO-006-03)
    const folioAviso = datos.folioTramite || `AVISO-TIT-${new Date().getFullYear()}-${datos.numControl}`;

    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: folioAviso,
      codigoFormatoIso: 'ITD-AC-PO-006-03',
      tituloDocumento: 'AVISO DE REALIZACIÓN DE ACTO PROTOCOLARIO DE TITULACIÓN',
      referenciaExpediente: datos.numControl,
      resumenPublico: {
        matricula: datos.numControl,
        carrera: datos.carrera,
        modalidad: 'Titulación Profesional',
        fechaActo: String(datos.fechaExamen || 'Programada'),
        lugarActo: datos.salaExamen || 'Sala de Titulación ITD'
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;

    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      watermark: {
        text: 'TECNM • ITD • ACTO PROTOCOLARIO',
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35
      },

      background: (currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'AVISO DE REALIZACIÓN DE ACTO PROTOCOLARIO Y ASIGNACIÓN DE SINODALES',
          'TecNM-AC-PO-006-03',
          'O',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folioAviso006_03),

      content: [
        this.construirBarraMetadatosOficio(
          'COORDINACIÓN DE TITULACIÓN Y DIVISIÓN DE ESTUDIOS PROFESIONALES',
          'FOLIO DE AVISO OFICIAL:',
          datos.folioAviso006_03,
          fechaLarga
        ),

        {
          text: [
            'Con fundamento en los Lineamientos para la Titulación Integral del ',
            { text: 'Tecnológico Nacional de México', bold: true },
            ' y habiéndose emitido la Constancia de No Inconveniencia correspondiente, se notifica oficialmente la programación del ',
            { text: 'Acto de Recepción Profesional', bold: true },
            ' y la designación del H. Jurado Sinodal bajo el siguiente registro en el Libro Oficial de Actas:'
          ],
          style: 'parrafoLegal',
          margin: [0, 6, 0, 10]
        },

        // Tabla de Datos del Examen y Libro de Actas
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['26%', '39%', '15%', '20%'],
            body: [
              [
                { text: 'SUSTENTANTE:', style: 'celdaEtiqueta' },
                { text: datos.nombreEgresado.toUpperCase(), style: 'celdaValorDestacado' },
                { text: 'MATRÍCULA:', style: 'celdaEtiqueta' },
                { text: datos.numControl, style: 'celdaValorMono' }
              ],
              [
                { text: 'CARRERA:', style: 'celdaEtiqueta' },
                { text: datos.carrera.toUpperCase(), colSpan: 3, style: 'celdaValorBold' },
                {},
                {}
              ],
              [
                { text: 'FECHA Y HORA:', style: 'celdaEtiqueta' },
                { text: `${datos.fechaExamen}  •  ${datos.horaExamen} HRS.`, style: 'celdaValorBold' },
                { text: 'LIBRO / FOJA:', style: 'celdaEtiqueta' },
                { text: `${datos.libroNumero} • ${datos.fojaNumero}`, style: 'celdaValorMono' }
              ],
              [
                { text: 'RECINTO OFICIAL:', style: 'celdaEtiqueta' },
                { text: datos.salaExamen.toUpperCase(), colSpan: 3, style: 'celdaValorBold' },
                {},
                {}
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla del H. Jurado Sinodal Designado
        {
          margin: [0, 0, 0, 10],
          table: {
            widths: ['25%', '41%', '16%', '18%'],
            body: [
              [
                { text: 'CARGO EN EL SÍNODO', style: 'thGuinda' },
                { text: 'CATEDRÁTICO DESIGNADO', style: 'thGuinda' },
                { text: 'NOTIFICACIÓN', style: 'thGuinda', alignment: 'center' },
                { text: 'FIRMA ENTERADO', style: 'thGuinda', alignment: 'center' }
              ],
              [
                { text: 'PRESIDENTE DEL JURADO', style: 'celdaEtiqueta' },
                { text: datos.presidente, style: 'celdaValorBold' },
                { text: '____/____/2026', style: 'celdaPlaceholder' },
                { text: '', style: 'celdaPlaceholder' }
              ],
              [
                { text: 'SECRETARIO (CUSTODIO)', style: 'celdaEtiqueta' },
                { text: datos.secretario, style: 'celdaValorBold' },
                { text: '____/____/2026', style: 'celdaPlaceholder' },
                { text: '', style: 'celdaPlaceholder' }
              ],
              [
                { text: 'VOCAL PROPIETARIO', style: 'celdaEtiqueta' },
                { text: datos.vocal, style: 'celdaValorBold' },
                { text: '____/____/2026', style: 'celdaPlaceholder' },
                { text: '', style: 'celdaPlaceholder' }
              ],
              [
                { text: 'SINODAL SUPLENTE', style: 'celdaEtiqueta' },
                { text: datos.suplente, style: 'celdaValorBold' },
                { text: '____/____/2026', style: 'celdaPlaceholder' },
                { text: '', style: 'celdaPlaceholder' }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Aviso de Custodia del Libro de Actas
        {
          margin: [0, 0, 0, 22],
          table: {
            widths: ['*'],
            body: [
              [
                {
                  fillColor: '#fffbeb',
                  margin: [8, 6, 8, 6],
                  text: [
                    {
                      text: 'PROTOCOLO DE CUSTODIA DEL LIBRO DE ACTAS (NO REPUDIO): ',
                      bold: true,
                      fontSize: 8.5,
                      color: '#92400e'
                    },
                    {
                      text: `El C. Secretario del Jurado (${datos.secretario}) es el custodio responsable de retirar en Servicios Escolares el Libro Oficial ${datos.libroNumero} (Foja ${datos.fojaNumero}) mediante validación OTP y recabar las 3 firmas del sínodo al concluir el acto.`,
                      fontSize: 8.5,
                      color: '#334155'
                    }
                  ]
                }
              ]
            ]
          },
          layout: {
            hLineWidth: () => 1,
            vLineWidth: () => 1,
            hLineColor: () => this.COLOR_ORO,
            vLineColor: () => this.COLOR_ORO
          }
        },

        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'RESGUARDO OFICIAL DEL LIBRO DE ACTAS',
          'DIVISIÓN DE ESTUDIOS PROFESIONALES',
          'COORDINACIÓN DE APOYO A LA TITULACIÓN',
          'PROGRAMACIÓN DE SÍNODO Y RECINTO'
        ),

        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'TecNM-AC-PO-006-03')
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // B) SERVICIOS DE IMPRESIÓN TRANSVERSALES PARA CUALQUIER USUARIO - 100% AUDITADO

  // ==========================================================================
  // 1. CARATULA EXPEDIENTE BAJO LOS ESTÁNDARES TECNM Y LA LEY GENERAL DE ARCHIVOS GENERALES - AUDITADO
  // ==========================================================================
  async imprimirCaratulaExpediente(
    expedienteODatos: DatosCaratulaExpediente | any,
    logosBlobConfig?: LogosInstitucionalesBlobConfig
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    // 1. SELLO OFICIAL EN SERVIDOR (ADUANA FÍSICA / CUSTODIA OTP)
    const folioCustodia = expedienteODatos.folioPrestamo || `CUS-ITD-${new Date().getFullYear()}-${expedienteODatos.numControl}`;

    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: folioCustodia,
      codigoFormatoIso: 'ITD-SE-ARC-001',
      tituloDocumento: 'ACUSE DE CUSTODIA FÍSICA Y TRAZABILIDAD DE EXPEDIENTE',
      referenciaExpediente: expedienteODatos.numControl,
      resumenPublico: {
        matricula: expedienteODatos.numControl,
        ubicacionTopografica: expedienteODatos.ubicacionTopografica || 'Bóveda Histórica ITD',
        motivoMovimiento: expedienteODatos.motivo || 'Consulta / Trámite Institucional',
        protocoloEntrega: 'No-Repudio OTP Validado'
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;

    // 1. Normalización segura de datos (evita [object Object] y limpia 'N/A')
    const exp = expedienteODatos?.expediente ? expedienteODatos.expediente : expedienteODatos || {};
    const numControl = String(exp.numControl || exp.matricula || 'S/N').trim().toUpperCase();

    const p = exp.persona || {};
    const nombreResuelto =
      exp.nombreTitular ||
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map((v: string) => (v || '').trim())
        .filter((v: string) => v.length > 0 && v.toUpperCase() !== 'N/A')
        .join(' ') ||
      'TITULAR REGISTRADO EN ACERVO';

    const curpResuelta = String(
      exp.curp || p.curp || 'PENDIENTE DE VALIDACIÓN RENAPO'
    ).trim().toUpperCase();

    const carreraResuelta =
      typeof exp.carrera === 'string'
        ? exp.carrera
        : exp.carrera?.nombre || 'INGENIERÍA EN SISTEMAS COMPUTACIONALES';

    const estatusResuelto =
      typeof exp.estatus === 'string'
        ? exp.estatus
        : exp.estatus?.nombre || 'ACTIVO EN BÓVEDA CENTRAL';

    const conservacionResuelta =
      typeof exp.estadoConservacion === 'string'
        ? exp.estadoConservacion
        : exp.estadoConservacion?.nombre || 'BUENO (ÍNTEGRO Y FOLIADO)';

    const cajaContenedor =
      exp.caja ||
      exp.contenedor?.codigo ||
      exp.contenedor?.nombre ||
      `CAJA-HIST-${numControl.slice(0, 2) || '26'}`;
    const anaquel = exp.anaquel || exp.contenedor?.anaquel || 'ANAQUEL A-04';
    const nivel = exp.nivel || exp.contenedor?.nivel || 'NIVEL 2';
    const ubicacionTexto = exp.ubicacionFisica || `${cajaContenedor}  •  ${anaquel}  •  ${nivel}`;

    // Cohorte estimada a partir de los primeros 2 dígitos del número de control
    const digitosAnio = numControl.replace(/\D/g, '').substring(0, 2);
    const cohorteIngreso =
      digitosAnio.length === 2 ? `GENERACIÓN 20${digitosAnio}` : 'ACERVO HISTÓRICO ITD';

    const reqs = exp.titulacion || {};
    const folioCaratula = `CAR-ITD-${numControl}`;
    
    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const formatearEstadoDoc = (acreditado?: boolean) => ({
      text: acreditado ? '✓ INTEGRADO Y COTEJADO' : '○ PENDIENTE DE INTEGRAR',
      bold: true,
      fontSize: 8,
      color: acreditado ? this.COLOR_VERDE : '#b45309',
      fillColor: acreditado ? '#f0fdf4' : '#fffbeb',
      alignment: 'center'
    });

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      watermark: {
        text: `EXPEDIENTE ${numControl} • ITD`,
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35
      },

      background: (currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'CARÁTULA OFICIAL DE IDENTIFICACIÓN Y RESGUARDO DE EXPEDIENTE ESCOLAR',
          'ITD-SE-AR-002',
          '1',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, folioCaratula),

      content: [
        // 1. ETIQUETA SUPERIOR DE CEJA / LOMO PARA LOCALIZACIÓN RÁPIDA EN ARCHIVO FÍSICO
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['68%', '32%'],
            body: [
              [
                {
                  fillColor: '#ffffff',
                  margin: [10, 8, 10, 8],
                  stack: [
                    {
                      text: 'IDENTIFICADOR ÚNICO EN BÓVEDA CENTRAL (SIGAH ITD)',
                      bold: true,
                      fontSize: 7.5,
                      color: '#64748b'
                    },
                    {
                      text: nombreResuelto.toUpperCase(),
                      bold: true,
                      fontSize: 13,
                      color: this.COLOR_GUINDA,
                      margin: [0, 3, 0, 2]
                    },
                    {
                      text: carreraResuelta.toUpperCase(),
                      bold: true,
                      fontSize: 9,
                      color: '#0f172a',
                      margin: [0, 0, 0, 6]
                    },
                    {
                      columns: [
                        {
                          width: 'auto',
                          table: {
                            body: [
                              [
                                {
                                  text: `UBICACIÓN: ${ubicacionTexto}`,
                                  fillColor: '#fef3c7',
                                  color: '#78350f',
                                  bold: true,
                                  fontSize: 7.5,
                                  margin: [6, 3, 6, 3]
                                }
                              ]
                            ]
                          },
                          layout: 'noBorders'
                        }
                      ]
                    }
                  ]
                },
                {
                  fillColor: this.COLOR_GUINDA,
                  margin: [8, 8, 8, 8],
                  alignment: 'center',
                  stack: [
                    {
                      text: 'NÚMERO DE CONTROL',
                      bold: true,
                      fontSize: 7.5,
                      color: '#fde68a',
                      characterSpacing: 1
                    },
                    {
                      text: numControl,
                      bold: true,
                      fontSize: 20,
                      color: '#ffffff',
                      margin: [0, 4, 0, 4]
                    },
                    {
                      text: cohorteIngreso,
                      bold: true,
                      fontSize: 7.5,
                      color: '#fde68a'
                    }
                  ]
                }
              ]
            ]
          },
          layout: {
            hLineWidth: () => 1.5,
            vLineWidth: () => 1.5,
            hLineColor: () => this.COLOR_GUINDA,
            vLineColor: () => this.COLOR_GUINDA
          }
        },

        // 2. FICHA TÉCNICA Y DATOS DEMOGRÁFICOS DEL EXPEDIENTE
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['26%', '39%', '17%', '18%'],
            body: [
              [
                {
                  text: '1. FICHA DE IDENTIDAD Y TRAZABILIDAD ARCHIVÍSTICA',
                  colSpan: 4,
                  style: 'thGuinda',
                  margin: [4, 4, 4, 4]
                },
                {},
                {},
                {}
              ],
              [
                { text: 'CURP OFICIAL (RENAPO):', style: 'celdaEtiqueta' },
                { text: curpResuelta, style: 'celdaValorMono' },
                { text: 'ESTATUS ACERVO:', style: 'celdaEtiqueta' },
                { text: estatusResuelto.toUpperCase(), style: 'celdaValorBold' }
              ],
              [
                { text: 'CONTENEDOR / CAJA:', style: 'celdaEtiqueta' },
                { text: cajaContenedor, style: 'celdaValorBold' },
                { text: 'ANAQUEL / NIVEL:', style: 'celdaEtiqueta' },
                { text: `${anaquel} • ${nivel}`, style: 'celdaValorBold' }
              ],
              [
                { text: 'CONSERVACIÓN FÍSICA:', style: 'celdaEtiqueta' },
                { text: conservacionResuelta.toUpperCase(), style: 'celdaValorBold' },
                { text: 'FECHA EMISIÓN:', style: 'celdaEtiqueta' },
                { text: fechaLarga, style: 'celdaValorBold' }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // 3. INVENTARIO Y CHECKLIST DOCUMENTAL DEL EXPEDIENTE
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['8%', '62%', '30%'],
            body: [
              [
                {
                  text: '2. INVENTARIO NORMATIVO DE DOCUMENTOS INTEGRADOS EN LA CARPETA FÍSICA',
                  colSpan: 3,
                  style: 'thGuinda',
                  margin: [4, 4, 4, 4]
                },
                {},
                {}
              ],
              [
                { text: '01', style: 'celdaPlaceholder', bold: true },
                { text: 'Acta de Nacimiento Oficial (Formato QR) y Clave Única de Registro de Población (CURP)', style: 'celdaValorBold' },
                formatearEstadoDoc(reqs.tieneActaNacimiento)
              ],
              [
                { text: '02', style: 'celdaPlaceholder', bold: true },
                { text: 'Certificado de Terminación de Estudios de Bachillerato (Validación Cronológica sin Invasión)', style: 'celdaValorBold' },
                formatearEstadoDoc(reqs.tieneCertificadoPrepa)
              ],
              [
                { text: '03', style: 'celdaPlaceholder', bold: true },
                { text: 'Kardex Oficial y Certificado de Estudios de Licenciatura (100% de Créditos Acreditados)', style: 'celdaValorBold' },
                formatearEstadoDoc(reqs.tieneCertificadoLicenciatura)
              ],
              [
                { text: '04', style: 'celdaPlaceholder', bold: true },
                { text: 'Constancia Oficial de Liberación de Servicio Social (Gestión Tecnológica y Vinculación)', style: 'celdaValorBold' },
                formatearEstadoDoc(reqs.servicioSocial)
              ],
              [
                { text: '05', style: 'celdaPlaceholder', bold: true },
                { text: 'Constancia de Acreditación de Lengua Extranjera (Inglés Nivel B1 - MCERL)', style: 'celdaValorBold' },
                formatearEstadoDoc(reqs.inglesB1)
              ],
              [
                { text: '06', style: 'celdaPlaceholder', bold: true },
                { text: 'Acta de Calificación y Liberación de Residencia Profesional (TecNM-AC-PO-006-04)', style: 'celdaValorBold' },
                formatearEstadoDoc(reqs.residenciaProfesional)
              ],
              [
                { text: '07', style: 'celdaPlaceholder', bold: true },
                { text: 'Constancia de Liberación de Actividades Complementarias (5 Créditos Curriculares)', style: 'celdaValorBold' },
                formatearEstadoDoc(reqs.actividadesComplementarias)
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // 4. RECUADRO DE CONTROL FÍSICO DE FOJAS Y OBSERVACIONES DE ARCHIVO
        {
          margin: [0, 0, 0, 18],
          table: {
            widths: ['33%', '33%', '34%'],
            body: [
              [
                {
                  fillColor: this.COLOR_GRIS_SUAVE,
                  margin: [6, 5, 6, 5],
                  stack: [
                    { text: 'TOTAL DE FOJAS ÚTILES:', fontSize: 7, bold: true, color: '#64748b' },
                    {
                      text: exp.fojasUtiles ? `${exp.fojasUtiles} FOJAS NUMERADAS` : '______ FOJAS FOLIADAS',
                      fontSize: 9,
                      bold: true,
                      color: '#0f172a',
                      margin: [0, 3, 0, 0]
                    }
                  ]
                },
                {
                  fillColor: this.COLOR_GRIS_SUAVE,
                  margin: [6, 5, 6, 5],
                  stack: [
                    { text: 'EXPURGO Y DIGITALIZACIÓN OCR:', fontSize: 7, bold: true, color: '#64748b' },
                    {
                      text: 'VERIFICADO EN VISOR 360°',
                      fontSize: 9,
                      bold: true,
                      color: this.COLOR_GUINDA,
                      margin: [0, 3, 0, 0]
                    }
                  ]
                },
                {
                  fillColor: this.COLOR_GRIS_SUAVE,
                  margin: [6, 5, 6, 5],
                  stack: [
                    { text: 'OBSERVACIONES DE RESGUARDO:', fontSize: 7, bold: true, color: '#64748b' },
                    {
                      text: exp.observaciones || 'Carpeta física con broche Baco y guarda libre de ácido.',
                      fontSize: 8,
                      color: '#334155',
                      margin: [0, 2, 0, 0]
                    }
                  ]
                }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // 5. FIRMAS DE VALIDACIÓN ARCHIVÍSTICA
        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'AUTORIDAD RESGUARDANTE DEL ARCHIVO HISTÓRICO',
          (exp.operadorGenera || 'COORDINACIÓN DE ARCHIVO HISTÓRICO Y VENTANILLA').toUpperCase(),
          'COTEJO FÍSICO, FOLIADO Y CLASIFICACIÓN SIGAH',
          'VALIDACIÓN DE INTEGRIDAD DOCUMENTAL'
        ),

        // 6. SELLO CRIPTOGRÁFICO Y CÓDIGO QR DE LECTURA ÓPTICA
        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'ITD-SE-AR-002'),
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // 2. PAPELETA DE CUSTODIA FÍSICA Y PRÉSTAMO OTP (VENTANILLA / TITULACIÓN) - AUDITADO
  // ==========================================================================
  async imprimirTicketPrestamo(
    datos: DatosTicketCustodiaFisica,
    logosBlobConfig?: LogosInstitucionalesBlobConfig
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    // 1. SELLO OFICIAL EN SERVIDOR (ADUANA FÍSICA / CUSTODIA OTP)
    const folioCustodia = datos.folio;

    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: folioCustodia,
      codigoFormatoIso: 'ITD-SE-ARC-001',
      tituloDocumento: 'ACUSE DE CUSTODIA FÍSICA Y TRAZABILIDAD DE EXPEDIENTE',
      referenciaExpediente: datos.numControl,
      resumenPublico: {
        matricula: datos.numControl,
        ubicacionTopografica: 'Archivo Histórico ITD',
        motivoMovimiento: datos.motivo || 'Consulta / Trámite Institucional',
        protocoloEntrega: 'No-Repudio OTP Validado'
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;

    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      watermark: {
        text: 'ARCHIVO HISTÓRICO ITD • CUSTODIA',
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35
      },

      background: (currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'PAPELETA DE CADENA DE CUSTODIA Y PRÉSTAMO DE EXPEDIENTE FÍSICO',
          'ITD-SE-AR-001',
          '1',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folio),

      content: [
        this.construirBarraMetadatosOficio(
          'ARCHIVO HISTÓRICO CENTRAL • SERVICIOS ESCOLARES ITD',
          'FOLIO DE CUSTODIA:',
          datos.folio,
          fechaLarga
        ),

        {
          margin: [0, 10, 0, 26],
          table: {
            widths: ['30%', '70%'],
            body: [
              [
                { text: 'MATRÍCULA DEL EXPEDIENTE:', style: 'celdaEtiqueta' },
                { text: datos.numControl, style: 'celdaValorMono' }
              ],
              [
                { text: 'TITULAR DEL EXPEDIENTE:', style: 'celdaEtiqueta' },
                { text: (datos.nombreTitular || 'ALUMNO REGISTRADO').toUpperCase(), style: 'celdaValorDestacado' }
              ],
              [
                { text: 'PROGRAMA EDUCATIVO:', style: 'celdaEtiqueta' },
                { text: datos.carrera || 'Ingeniería ITD', style: 'celdaValorBold' }
              ],
              [
                { text: 'MOTIVO DE EXTRACCIÓN:', style: 'celdaEtiqueta' },
                { text: datos.motivo || 'Auditoría y Consulta Oficial', style: 'celdaValorBold' }
              ],
              [
                { text: 'ESTADO DE CONSERVACIÓN:', style: 'celdaEtiqueta' },
                { text: datos.estadoConservacion || 'BUENO (Íntegro y foliado)', style: 'celdaValorBold' }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        this.construirBloqueFirmasDoble(
          'BÓVEDA DE ARCHIVO HISTÓRICO ITD',
          'DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'AUTORIZACIÓN DE SALIDA CONTROLADA',
          (datos.solicitante || 'CUSTODIO RESPONSABLE').toUpperCase(),
          'FIRMA DE RECEPCIÓN Y NO REPUDIO (OTP)',
          'COMPROMISO DE DEVOLUCIÓN ÍNTEGRA'
        ),

        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'ITD-SE-AR-001')
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // C) SERVICIOS DE IMPRESIÓN PARA EL ADMINISTRADOR - 100% AUDITADO

  // ==========================================================================
  // 1. ACTA EJECUTIVA DE AUDITORÍA GLOBAL DE BÓVEDA (ITD-SE-AUD-001) - AUDITADO
  // ==========================================================================
  async imprimirActaAuditoriaGlobalBoveda(
    datos: DatosActaAuditoriaGlobalPdf,
    logosBlobConfig?: LogosInstitucionalesBlobConfig
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    // 1. SELLO OFICIAL EN SERVIDOR (ITD-SE-AUD-001)
    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: datos.folioActa,
      codigoFormatoIso: 'ITD-SE-AUD-001',
      tituloDocumento:
        'ACTA DE AUDITORÍA CRIPTOGRÁFICA SHA-256 Y CRIOGENIA DE BÓVEDA',
      referenciaExpediente: 'GLOBAL',
      resumenPublico: {
        documentosDigitalizados: datos.totalPdfsDigitalizados ?? 0,
        contenedoresSelladosSha256: datos.documentosSelladosSha256 ?? 0,
        paquetesBovedaFriaZip: datos.documentosEnBovedaFriaZip ?? 0,
        integridadPorcentaje: `${datos.porcentajeIntegridad ?? 100}%`,
        eventosAuditados: datos.eventosRecientes?.length ?? 0
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;

    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const filasBitacoraForense = (datos.eventosRecientes || []).slice(0, 10).map(ev => [
      { text: ev.fecha, style: 'celdaValorMono', alignment: 'center' },
      { text: ev.numControl, style: 'celdaValorMono', alignment: 'center' },
      { text: ev.tipoAccion, style: 'celdaValorBold' },
      { text: `${ev.responsable.toUpperCase()}\n(IP: ${ev.ipOrigen})`, style: 'celdaEtiqueta' },
      { text: ev.resumen, style: 'celdaValorBold' }
    ]);

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      watermark: {
        text: 'TECNM • ITD • AUDITORÍA FORENSE',
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35
      },

      background: (currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'ACTA EJECUTIVA DE AUDITORÍA CRIPTOGRÁFICA Y BÓVEDA FORENSE',
          'ITD-SE-AUD-001',
          'O',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folioActa),

      content: [
        this.construirBarraMetadatosOficio(
          'DEPARTAMENTO DE SERVICIOS ESCOLARES Y GOBERNANZA ZERO-TRUST',
          'FOLIO DE ACTA FORENSE:',
          datos.folioActa,
          fechaLarga
        ),

        {
          text: [
            'Con fundamento en los protocolos de seguridad de la información del ',
            { text: 'Tecnológico Nacional de México / Instituto Tecnológico de Durango', bold: true },
            ', se certifica el resultado de la inspección técnica sobre el ',
            { text: 'Sistema Integral de Gestión de Archivos Históricos (SIGAH v3.0)', bold: true },
            ', verificando las huellas criptográficas SHA-256 en disco, el resguardo en Bóveda Fría (.ZIP Nivel 9) y la bitácora inmutable de transacciones ACID:'
          ],
          style: 'parrafoLegal',
          margin: [0, 6, 0, 10]
        },

        // Tabla 1: Resumen Cuantitativo del Acervo y Arquitectura de Bóveda 3-2-1
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['26%', '29%', '23%', '22%'],
            body: [
              [
                { text: 'ACERVO HISTÓRICO:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.totalExpedientesAcervo.toLocaleString()} / ${datos.metaInstitucional.toLocaleString()} EXP.`,
                  style: 'celdaValorDestacado'
                },
                { text: 'INTEGRIDAD SHA-256:', style: 'celdaEtiqueta' },
                { text: `${datos.porcentajeIntegridad}% CERTIFICADO`, style: 'celdaValorMono' }
              ],
              [
                { text: 'DOCUMENTOS EN BÓVEDA:', style: 'celdaEtiqueta' },
                { text: `${datos.totalPdfsDigitalizados} ARCHIVO(S) DIGITALES`, style: 'celdaValorBold' },
                { text: 'SELLADOS EN DISCO:', style: 'celdaEtiqueta' },
                { text: `${datos.documentosSelladosSha256} SELLADO(S)`, style: 'celdaValorMono' }
              ],
              [
                { text: 'BÓVEDA FRÍA (ZLIB-9):', style: 'celdaEtiqueta' },
                { text: `${datos.documentosEnBovedaFriaZip} PAQUETE(S) .ZIP`, style: 'celdaValorBold' },
                { text: 'POR SELLAR EN LOTE:', style: 'celdaEtiqueta' },
                { text: `${datos.documentosPendientesSellado} PENDIENTE(S)`, style: 'celdaValorMono' }
              ],
              [
                { text: 'AUTORIDAD AUDITORA:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.responsableJefatura.toUpperCase()} — JEFATURA DE SERVICIOS ESCOLARES`,
                  colSpan: 3,
                  style: 'celdaValorBold'
                },
                {},
                {}
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla 2: Bitácora Inmutable de Transacciones (Event Sourcing / Caja Negra)
        {
          margin: [0, 0, 0, 10],
          table: {
            headerRows: 1,
            widths: ['16%', '14%', '24%', '22%', '24%'],
            body: [
              [
                { text: 'FECHA / HORA', style: 'thGuinda', alignment: 'center' },
                { text: 'MATRÍCULA', style: 'thGuinda', alignment: 'center' },
                { text: 'OPERACIÓN AUDITADA', style: 'thGuinda' },
                { text: 'OPERADOR / IP ORIGEN', style: 'thGuinda' },
                { text: 'DICTAMEN FORENSE', style: 'thGuinda' }
              ],
              ...(filasBitacoraForense.length > 0
                ? filasBitacoraForense
                : [
                    [
                      {
                        text: 'SIN INCIDENTES NI MUTACIONES PENDIENTES EN EL CORTE ACTUAL',
                        colSpan: 5,
                        style: 'celdaPlaceholder'
                      },
                      {},
                      {},
                      {},
                      {}
                    ]
                  ])
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Recuadro Institucional de Garantía Forense
        {
          margin: [0, 0, 0, 20],
          table: {
            widths: ['*'],
            body: [
              [
                {
                  fillColor: '#fffbeb',
                  margin: [8, 6, 8, 6],
                  text: [
                    {
                      text: 'PROTOCOLO DE INMUTABILIDAD Y FE PÚBLICA INTERNA (APPEND-ONLY AUDIT TRAIL): ',
                      bold: true,
                      fontSize: 8.5,
                      color: '#92400e'
                    },
                    {
                      text: `El presente corte forense certifica que los registros de la tabla ExpedienteAuditoriaEntity y los contenedores físicos de la bóveda local se encuentran protegidos bajo aislamiento transaccional ACID y verificación criptográfica SHA-256.`,
                      fontSize: 8.5,
                      color: '#334155'
                    }
                  ]
                }
              ]
            ]
          },
          layout: {
            hLineWidth: () => 1,
            vLineWidth: () => 1,
            hLineColor: () => this.COLOR_ORO,
            vLineColor: () => this.COLOR_ORO
          }
        },

        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'FE PÚBLICA INTERNA Y RESGUARDO DEL ACERVO',
          datos.responsableJefatura.toUpperCase(),
          'ADMINISTRACIÓN GENERAL DEL SISTEMA SIGAH',
          'AUDITORÍA CRIPTOGRÁFICA Y BÓVEDA HÍBRIDA'
        ),

        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'ITD-SE-AUD-001')
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // 2. DICTAMEN FORENSE INDIVIDUAL POR EXPEDIENTE (ITD-SE-AUD-002) - AUDITADO 
  // ==========================================================================
  async imprimirDictamenForenseExpediente(
    datos: DatosDictamenForenseExpedientePdf,
    logosBlobConfig?: LogosInstitucionalesBlobConfig
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    // 1. SELLO OFICIAL EN SERVIDOR (ITD-SE-AUD-002)
    const folioDictamen = datos.folioDictamen || `DICT-FOR-${datos.numControl}-${Date.now().toString().slice(-4)}`;

    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: folioDictamen,
      codigoFormatoIso: 'ITD-SE-AUD-002',
      tituloDocumento: `DICTAMEN FORENSE DE INTEGRIDAD DOCUMENTAL (${datos.numControl})`,
      referenciaExpediente: datos.numControl,
      resumenPublico: {
        matricula: datos.numControl,
        carrera: datos.carrera || 'Ingeniería ITD',
        estadoCriptografico: datos.veredictoGlobal || 'SHA-256 ÍNTEGRO',
        totalArchivosVerificados: datos.archivosAuditados?.length ?? 1,
        eventosCadenaCustodia: datos.veredictoGlobal?.length ?? 0
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;
    
    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const filasArchivosSha256 = (datos.archivosAuditados || []).map(arc => [
      { text: arc.nombreOriginal, style: 'celdaValorBold' },
      { text: arc.estado.toUpperCase(), style: 'celdaValorMono', alignment: 'center' },
      { text: arc.hashActualEnDisco, style: 'celdaValorMono' },
      { text: arc.mensaje, style: 'celdaEtiqueta' }
    ]);

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      watermark: {
        text: 'TECNM • ITD • DICTAMEN SHA-256',
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35
      },

      background: (currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'CERTIFICADO DE INTEGRIDAD CRIPTOGRÁFICA SHA-256 DE EXPEDIENTE',
          'ITD-SE-AUD-002',
          'O',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folioDictamen),

      content: [
        this.construirBarraMetadatosOficio(
          'DEPARTAMENTO DE SERVICIOS ESCOLARES • BÓVEDA DIGITAL E HISTÓRICA',
          'FOLIO DE CERTIFICADO:',
          datos.folioDictamen,
          fechaLarga
        ),

        {
          text: [
            'Por medio del presente instrumento técnico se hace constar que el expediente digital e histórico que a continuación se describe fue sometido a ',
            { text: 'verificación de integridad criptográfica mediante algoritmo SHA-256', bold: true },
            ' directamente sobre el almacenamiento físico del ',
            { text: 'Instituto Tecnológico de Durango', bold: true },
            ', arrojando el siguiente dictamen oficial:'
          ],
          style: 'parrafoLegal',
          margin: [0, 6, 0, 10]
        },

        // Tabla 1: Identidad del Titular, Topografía y Veredicto Criptográfico
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['24%', '41%', '16%', '19%'],
            body: [
              [
                { text: 'TITULAR DEL EXPEDIENTE:', style: 'celdaEtiqueta' },
                { text: datos.nombreTitular.toUpperCase(), style: 'celdaValorDestacado' },
                { text: 'MATRÍCULA:', style: 'celdaEtiqueta' },
                { text: datos.numControl, style: 'celdaValorMono' }
              ],
              [
                { text: 'PROGRAMA EDUCATIVO:', style: 'celdaEtiqueta' },
                { text: datos.carrera.toUpperCase(), style: 'celdaValorBold' },
                { text: 'CLAVE CURP:', style: 'celdaEtiqueta' },
                { text: datos.curp.toUpperCase(), style: 'celdaValorMono' }
              ],
              [
                { text: 'UBICACIÓN TOPOGRÁFICA:', style: 'celdaEtiqueta' },
                { text: datos.ubicacionFisica.toUpperCase(), style: 'celdaValorBold' },
                { text: 'VEREDICTO:', style: 'celdaEtiqueta' },
                { text: datos.veredictoGlobal.toUpperCase(), style: 'celdaValorMono' }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla 2: Desglose de Documentos Digitales y Huellas SHA-256 en Disco
        {
          margin: [0, 0, 0, 10],
          table: {
            headerRows: 1,
            widths: ['26%', '18%', '34%', '22%'],
            body: [
              [
                { text: 'DOCUMENTO / CONTENEDOR', style: 'thGuinda' },
                { text: 'ESTATUS FORENSE', style: 'thGuinda', alignment: 'center' },
                { text: 'HUELLA CRIPTOGRÁFICA SHA-256 EN DISCO', style: 'thGuinda' },
                { text: 'OBSERVACIÓN TÉCNICA', style: 'thGuinda' }
              ],
              ...(filasArchivosSha256.length > 0
                ? filasArchivosSha256
                : [
                    [
                      {
                        text: 'EXPEDIENTE FÍSICO REGISTRADO • PENDIENTE DE CARGA DE ANEXOS PDF EN DISCO',
                        colSpan: 4,
                        style: 'celdaPlaceholder'
                      },
                      {},
                      {},
                      {}
                    ]
                  ])
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Aviso de Validez Criptográfica y Resguardo 3-2-1
        {
          margin: [0, 0, 0, 22],
          table: {
            widths: ['*'],
            body: [
              [
                {
                  fillColor: '#fffbeb',
                  margin: [8, 6, 8, 6],
                  text: [
                    {
                      text: 'GARANTÍA DE NO ALTERACIÓN DOCUMENTAL (SHA-256 / ZLIB-9): ',
                      bold: true,
                      fontSize: 8.5,
                      color: '#92400e'
                    },
                    {
                      text: `Cualquier modificación externa de un solo bit sobre los archivos PDF o paquetes criogénicos (.ZIP) de la matrícula ${datos.numControl} invalidará la huella SHA-256 asentada en este certificado y activará una alerta forense en la consola de Jefatura.`,
                      fontSize: 8.5,
                      color: '#334155'
                    }
                  ]
                }
              ]
            ]
          },
          layout: {
            hLineWidth: () => 1,
            vLineWidth: () => 1,
            hLineColor: () => this.COLOR_ORO,
            vLineColor: () => this.COLOR_ORO
          }
        },

        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'RESGUARDO OFICIAL DEL ARCHIVO HISTÓRICO',
          datos.responsableAuditoria.toUpperCase(),
          'AUDITORÍA CRIPTOGRÁFICA Y BÓVEDA DIGITAL',
          'CERTIFICACIÓN DE HUELLAS SHA-256'
        ),

        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'ITD-SE-AUD-002')
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // 3. ACTA OFICIAL DE GOBERNANZA OPERATIVA, PERSONAL Y B2B (ITD-SE-GOB-001) - AUDITADO 
  // ==========================================================================
  async imprimirActaGobernanzaOperativaPdf(
    datos: DatosActaGobernanzaOperativaPdf,
    logosBlobConfig?: LogosInstitucionalesBlobConfig
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: datos.folioActa,
      codigoFormatoIso: 'ITD-SE-GOB-001',
      tituloDocumento:
        'ACTA DE GOBERNANZA OPERATIVA, PADRÓN ZERO-TRUST Y CONVENIOS B2B',
      referenciaExpediente: 'GLOBAL',
      resumenPublico: {
        operadoresActivos: datos.operadoresActivos ?? 0,
        sinodalesEnPadron: datos.totalSinodalesActivos ?? 0,
        conveniosB2BActivos: datos.totalConveniosB2B ?? datos.conveniosB2B?.length ?? 0,
        politicaSeguridad: 'RBAC Zero-Trust + Firebase Auth'
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;

    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const filasOperadores = (datos.padronOperadores || []).slice(0, 12).map(op => [
      { text: op.nombreCompleto.toUpperCase(), style: 'celdaValorBold' },
      { text: op.rol.toUpperCase(), style: 'celdaValorMono', alignment: 'center' },
      { text: op.email.toLowerCase(), style: 'celdaEtiqueta' },
      { text: `${op.trustScore}%`, style: 'celdaValorMono', alignment: 'center' },
      { text: `${op.custodiaActual} EXP.`, style: 'celdaValorMono', alignment: 'center' },
      { text: op.estatus, style: 'celdaValorBold', alignment: 'center' }
    ]);

    const filasConvenios = (datos.conveniosB2B || []).slice(0, 6).map(conv => [
      { text: conv.institucion.toUpperCase(), style: 'celdaValorBold' },
      { text: conv.folioLegal, style: 'celdaValorMono', alignment: 'center' },
      { text: `${conv.cuotaDiaria.toLocaleString()} REQ/DÍA`, style: 'celdaValorMono', alignment: 'center' },
      { text: conv.vencimiento, style: 'celdaEtiqueta', alignment: 'center' },
      { text: conv.estatus, style: 'celdaValorBold', alignment: 'center' }
    ]);

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      watermark: {
        text: 'TECNM • ITD • GOBERNANZA ZERO-TRUST',
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35
      },

      background: (currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'ACTA DE GOBERNANZA OPERATIVA, PADRÓN ZERO-TRUST Y CONVENIOS B2B',
          'ITD-SE-GOB-001',
          'O',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folioActa),

      content: [
        this.construirBarraMetadatosOficio(
          'JEFATURA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES • ADMINISTRACIÓN GENERAL',
          'FOLIO DE DICTAMEN:',
          datos.folioActa,
          fechaLarga
        ),

        {
          text: [
            'En cumplimiento de las políticas de ',
            { text: 'Control de Acceso Basado en Roles (RBAC) y Seguridad Zero-Trust', bold: true },
            ' del ',
            { text: 'Instituto Tecnológico de Durango', bold: true },
            ', se certifica el estado actual del padrón de operadores autorizados, el índice de confianza institucional (TrustScore), el catálogo de sinodales vigentes y las llaves criptográficas de interoperabilidad B2B:'
          ],
          style: 'parrafoLegal',
          margin: [0, 6, 0, 10]
        },

        // Tabla 1: Resumen Ejecutivo de Gobernanza
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['26%', '24%', '26%', '24%'],
            body: [
              [
                { text: 'PERSONAL ACTIVO:', style: 'celdaEtiqueta' },
                { text: `${datos.operadoresActivos} / ${datos.totalOperadores} OPERADORES`, style: 'celdaValorDestacado' },
                { text: 'TRUSTSCORE PROMEDIO:', style: 'celdaEtiqueta' },
                { text: `${datos.promedioTrustScore}% CONFIANZA`, style: 'celdaValorMono' }
              ],
              [
                { text: 'CATÁLOGO SINODALES:', style: 'celdaEtiqueta' },
                { text: `${datos.totalSinodalesActivos} CATEDRÁTICOS`, style: 'celdaValorBold' },
                { text: 'CONVENIOS B2B ACTIVOS:', style: 'celdaEtiqueta' },
                { text: `${datos.totalConveniosB2B} PASARELAS API`, style: 'celdaValorMono' }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla 2: Padrón de Operadores y Nivel de Confianza Zero-Trust
        {
          margin: [0, 0, 0, 10],
          table: {
            headerRows: 1,
            widths: ['28%', '16%', '24%', '10%', '11%', '11%'],
            body: [
              [
                { text: 'OPERADOR INSTITUCIONAL', style: 'thGuinda' },
                { text: 'ROL RBAC', style: 'thGuinda', alignment: 'center' },
                { text: 'CORREO OFICIAL', style: 'thGuinda' },
                { text: 'TRUST', style: 'thGuinda', alignment: 'center' },
                { text: 'CUSTODIA', style: 'thGuinda', alignment: 'center' },
                { text: 'ESTATUS', style: 'thGuinda', alignment: 'center' }
              ],
              ...(filasOperadores.length > 0
                ? filasOperadores
                : [
                    [
                      { text: 'SIN OPERADORES REGISTRADOS EN EL CORTE', colSpan: 6, style: 'celdaPlaceholder' },
                      {}, {}, {}, {}, {}
                    ]
                  ])
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla 3: Convenios de Interoperabilidad Externa B2B
        {
          margin: [0, 0, 0, 14],
          table: {
            headerRows: 1,
            widths: ['32%', '20%', '18%', '16%', '14%'],
            body: [
              [
                { text: 'DEPENDENCIA / CONVENIO B2B', style: 'thGuinda' },
                { text: 'FOLIO JURÍDICO', style: 'thGuinda', alignment: 'center' },
                { text: 'CUOTA FINOPS', style: 'thGuinda', alignment: 'center' },
                { text: 'VENCIMIENTO', style: 'thGuinda', alignment: 'center' },
                { text: 'ESTADO API', style: 'thGuinda', alignment: 'center' }
              ],
              ...(filasConvenios.length > 0
                ? filasConvenios
                : [
                    [
                      { text: 'SIN CONVENIOS DE INTEROPERABILIDAD EXTERNA REGISTRADOS', colSpan: 5, style: 'celdaPlaceholder' },
                      {}, {}, {}, {}
                    ]
                  ])
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Aviso de Sincronización con Caché LRU en RAM
        {
          margin: [0, 0, 0, 20],
          table: {
            widths: ['*'],
            body: [
              [
                {
                  fillColor: '#fffbeb',
                  margin: [8, 6, 8, 6],
                  text: [
                    {
                      text: 'GARANTÍA DE PRIVILEGIOS EN TIEMPO REAL (LRU CACHE & ZERO-TRUST): ',
                      bold: true,
                      fontSize: 8.5,
                      color: '#92400e'
                    },
                    {
                      text: `Toda modificación de rol, revocación de acceso o actualización de cuotas B2B invalida instantáneamente la caché en memoria RAM (${datos.sesionesCacheLru} sesión(es) activas) y exige validación criptográfica SHA-256 / RSA en cada petición.`,
                      fontSize: 8.5,
                      color: '#334155'
                    }
                  ]
                }
              ]
            ]
          },
          layout: {
            hLineWidth: () => 1,
            vLineWidth: () => 1,
            hLineColor: () => this.COLOR_ORO,
            vLineColor: () => this.COLOR_ORO
          }
        },

        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'AUTORIDAD DE GOBERNANZA Y FE PÚBLICA INTERNA',
          datos.responsableJefatura.toUpperCase(),
          'ADMINISTRACIÓN GENERAL DEL SISTEMA SIGAH',
          'CONTROL DE ACCESO ZERO-TRUST E INTEROPERABILIDAD'
        ),

        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'ITD-SE-GOB-001')
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // 4. ACTA OFICIAL DE TORRE DE SOPORTE, FINOPS RENAPO Y WORKERS (ITD-SE-FIN-001) - AUDITADO
  // ==========================================================================
  async imprimirActaSoporteYFinopsPdf(
    datos: DatosActaSoporteFinopsPdf,
    logosBlobConfig?: any
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);
    
    // 1. SELLO OFICIAL EN SERVIDOR (ITD-SE-FIN-001)
    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: datos.folioActa,
      codigoFormatoIso: 'ITD-SE-FIN-001',
      tituloDocumento:
        'ACTA DE CONTROL FINOPS RENAPO, TELEMETRÍA BULLMQ Y SOPORTE TÉCNICO',
      referenciaExpediente: 'GLOBAL',
      resumenPublico: {
        cuotaRenapoDisponible: `${datos.tokensDisponiblesRenapo} / ${datos.tokensTotalesRenapo}`,
        workersOcrProcesados: datos.jobsOcrCompletados,
        workersSepProcesados: datos.jobsSepCompletados,
        almacenamiento: datos.modoAlmacenamiento,
        ticketsRegistrados: datos.ticketsAtendidos?.length ?? 0
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;

    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const filasTickets = (datos.ticketsAtendidos || []).slice(0, 8).map(t => [
      { text: t.folioTicket, style: 'celdaValorMono', alignment: 'center' },
      { text: t.origen.toUpperCase(), style: 'celdaEtiqueta', alignment: 'center' },
      { text: t.numControl || 'GLOBAL', style: 'celdaValorMono', alignment: 'center' },
      { text: t.asunto.toUpperCase(), style: 'celdaValorBold' },
      { text: t.estado.toUpperCase(), style: 'celdaValorMono', alignment: 'center' }
    ]);

    const filasFinops = (datos.expedientesFinops || []).slice(0, 8).map(exp => [
      { text: exp.numControl, style: 'celdaValorMono', alignment: 'center' },
      { text: exp.nombreTitular.toUpperCase(), style: 'celdaValorBold' },
      { text: exp.etapaFsm, style: 'celdaEtiqueta' },
      { text: `${exp.progreso}%`, style: 'celdaValorMono', alignment: 'center' },
      { text: exp.candadoRenapo, style: 'celdaValorBold', alignment: 'center' }
    ]);

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      watermark: {
        text: 'TECNM • ITD • FINOPS Y SOPORTE',
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35
      },

      background: (currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'ACTA DE CONTROL FINOPS RENAPO, TELEMETRÍA BULLMQ Y SOPORTE TÉCNICO',
          'ITD-SE-FIN-001',
          'O',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folioActa),

      content: [
        this.construirBarraMetadatosOficio(
          'DEPARTAMENTO DE SERVICIOS ESCOLARES • TORRE DE CONTROL FINOPS Y TELEMETRÍA',
          'FOLIO DE REPORTE:',
          datos.folioActa,
          fechaLarga
        ),

        {
          text: [
            'Con fundamento en los criterios de ',
            { text: 'Excelencia Operativa, Racionalidad Presupuestal FinOps y Continuidad del Servicio', bold: true },
            ' del ',
            { text: 'Instituto Tecnológico de Durango', bold: true },
            ', se hace constar el balance de consumo de tokens de validación oficial ante RENAPO (Verificamex), el rendimiento de las colas asíncronas BullMQ y el estado de atención de incidencias operativas:'
          ],
          style: 'parrafoLegal',
          margin: [0, 6, 0, 10]
        },

        // Tabla 1: Balance FinOps RENAPO e Infraestructura Asíncrona
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['26%', '24%', '26%', '24%'],
            body: [
              [
                { text: 'CUOTA FINOPS RENAPO:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.tokensDisponiblesRenapo} / ${datos.tokensTotalesRenapo} DISPONIBLES`,
                  style: 'celdaValorDestacado'
                },
                { text: 'TOKENS CONSUMIDOS:', style: 'celdaEtiqueta' },
                { text: `${datos.tokensConsumidosRenapo} CONSULTA(S)`, style: 'celdaValorMono' }
              ],
              [
                { text: 'WORKERS OCR (PDF):', style: 'celdaEtiqueta' },
                { text: `${datos.jobsOcrCompletados} PROCESADOS OK`, style: 'celdaValorBold' },
                { text: 'WORKERS RPA SEP:', style: 'celdaEtiqueta' },
                { text: `${datos.jobsSepCompletados} VALIDADOS OK`, style: 'celdaValorMono' }
              ],
              [
                { text: 'ALMACENAMIENTO ACTIVO:', style: 'celdaEtiqueta' },
                { text: datos.modoAlmacenamiento.toUpperCase(), style: 'celdaValorBold' },
                { text: 'CACHÉ RAM (LRU):', style: 'celdaEtiqueta' },
                { text: `${datos.sesionesCacheLru} SESIÓN(ES) 0ms`, style: 'celdaValorMono' }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla 2: Auditoría de Candados Diarios FinOps en Trámites de Titulación
        {
          margin: [0, 0, 0, 10],
          table: {
            headerRows: 1,
            widths: ['16%', '34%', '22%', '12%', '16%'],
            body: [
              [
                { text: 'MATRÍCULA', style: 'thGuinda', alignment: 'center' },
                { text: 'SUSTENTANTE EN TRÁMITE', style: 'thGuinda' },
                { text: 'FASE ACTUAL (FSM)', style: 'thGuinda' },
                { text: 'AVANCE', style: 'thGuinda', alignment: 'center' },
                { text: 'CANDADO FINOPS', style: 'thGuinda', alignment: 'center' }
              ],
              ...(filasFinops.length > 0
                ? filasFinops
                : [
                    [
                      { text: 'SIN TRÁMITES DE TITULACIÓN ACTIVOS EN EL CORTE ACTUAL', colSpan: 5, style: 'celdaPlaceholder' },
                      {}, {}, {}, {}
                    ]
                  ])
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla 3: Bitácora de Incidencias y Tickets de Soporte Atendidos
        {
          margin: [0, 0, 0, 14],
          table: {
            headerRows: 1,
            widths: ['16%', '16%', '15%', '37%', '16%'],
            body: [
              [
                { text: 'FOLIO TICKET', style: 'thGuinda', alignment: 'center' },
                { text: 'MÓDULO ORIGEN', style: 'thGuinda', alignment: 'center' },
                { text: 'EXPEDIENTE', style: 'thGuinda', alignment: 'center' },
                { text: 'REQUERIMIENTO / DICTAMEN DE SOPORTE', style: 'thGuinda' },
                { text: 'ESTATUS SLA', style: 'thGuinda', alignment: 'center' }
              ],
              ...(filasTickets.length > 0
                ? filasTickets
                : [
                    [
                      { text: 'CERO INCIDENCIAS PENDIENTES EN LA TORRE DE SOPORTE', colSpan: 5, style: 'celdaPlaceholder' },
                      {}, {}, {}, {}
                    ]
                  ])
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Aviso de Racionalidad FinOps y Resguardo Local
        {
          margin: [0, 0, 0, 20],
          table: {
            widths: ['*'],
            body: [
              [
                {
                  fillColor: '#fffbeb',
                  margin: [8, 6, 8, 6],
                  text: [
                    {
                      text: 'POLÍTICA DE PROTECCIÓN PRESUPUESTAL FINOPS Y CONTINUIDAD EN BÓVEDA LOCAL: ',
                      bold: true,
                      fontSize: 8.5,
                      color: '#92400e'
                    },
                    {
                      text: `El candado diario de idempotencia impide el consumo duplicado de tokens de la pasarela Verificamex RENAPO para un mismo expediente en un periodo de 24 horas, salvo liberación expresa firmada por Jefatura. El resguardo documental opera de forma autónoma en la Bóveda Local Primaria del servidor con sellado SHA-256.`,
                      fontSize: 8.5,
                      color: '#334155'
                    }
                  ]
                }
              ]
            ]
          },
          layout: {
            hLineWidth: () => 1,
            vLineWidth: () => 1,
            hLineColor: () => this.COLOR_ORO,
            vLineColor: () => this.COLOR_ORO
          }
        },

        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'AUTORIDAD DE GOBERNANZA Y FE PÚBLICA INTERNA',
          datos.responsableJefatura.toUpperCase(),
          'ADMINISTRACIÓN GENERAL DEL SISTEMA SIGAH',
          'SUPERVISIÓN FINOPS Y CONTINUIDAD OPERATIVA'
        ),

        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'ITD-SE-FIN-001')
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // 5. HOJA OFICIAL DEL ESTADO ACTUAL DEL SISTEMA E INFRAESTRUCTURA (ITD-SE-SRE-001) - AUDITADO
  // ==========================================================================
  async imprimirReporteSaludInfraestructuraPdf(
    datos: DatosReporteSaludInfraestructuraPdf,
    logosBlobConfig?: LogosInstitucionalesBlobConfig
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    // 1. Sello oficial verificable en servidor (ITD-SE-SRE-001)
    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: datos.folioReporte,
      codigoFormatoIso: 'ITD-SE-SRE-001',
      tituloDocumento:
        'HOJA OFICIAL DE DIAGNÓSTICO DE INFRAESTRUCTURA, COLAS DLQ Y TELEMETRÍA SRE',
      referenciaExpediente: 'INFRAESTRUCTURA-SIGAH',
      resumenPublico: {
        estadoGlobal: datos.estadoGlobal,
        indiceSalud: `${datos.indiceSaludGlobalPct}%`,
        postgresql: `${datos.pgEstado} (${datos.pgLatenciaPingMs}ms | Cache ${datos.pgCacheHitRatioPct ?? 'N/D'}%)`,
        firstPassYieldHttp: `${datos.firstPassYieldPct}%`,
        trabajosEnDlq: (datos.colasBullMq || []).reduce((acc, c) => acc + (c.failedDlq || 0), 0),
        alertasActivas: datos.alertasPreventivas?.length ?? 0
      }
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const selloSha = selloOficial.hashFirmaHmac;
    const cadenaOriginal = selloOficial.cadenaOriginal;
    const urlQr = selloOficial.urlVerificacionQr;
    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const filasColas = (datos.colasBullMq || []).map(c => [
      { text: c.nombre, style: 'celdaValorMono' },
      { text: String(c.waiting), style: 'celdaValorMono', alignment: 'center' },
      { text: String(c.active), style: 'celdaValorMono', alignment: 'center' },
      { text: String(c.completed), style: 'celdaValorBold', alignment: 'center' },
      {
        text: String(c.failedDlq),
        style: 'celdaValorBold',
        alignment: 'center',
        color: c.failedDlq > 0 ? '#b91c1c' : '#047857'
      },
      { text: c.failedDlq > 0 ? 'REQUIERE REVISIÓN' : 'LIMPIA', style: 'celdaEtiqueta', alignment: 'center' }
    ]);

    const filasModulos = (datos.modulosHttp || []).slice(0, 10).map(m => [
      { text: m.dominio.toUpperCase(), style: 'celdaValorBold' },
      { text: m.estadoSalud, style: 'celdaValorMono', alignment: 'center' },
      { text: String(m.totalPeticiones), style: 'celdaValorMono', alignment: 'center' },
      { text: `${m.tasaExitoPorcentaje}%`, style: 'celdaValorBold', alignment: 'center' },
      { text: `${m.latenciaPromedioMs} ms`, style: 'celdaValorMono', alignment: 'center' },
      { text: `${m.latenciaP95Ms} ms`, style: 'celdaValorMono', alignment: 'center' },
      { text: `${m.peticionesLentas} / ${m.errores5xx}`, style: 'celdaValorMono', alignment: 'center' }
    ]);

    const filasAlertas = (datos.alertasPreventivas || []).map(a => [
      {
        text: a.severidad,
        style: 'celdaValorBold',
        alignment: 'center',
        color: a.severidad === 'CRITICA' ? '#b91c1c' : '#b45309'
      },
      { text: a.subsistema, style: 'celdaValorMono', alignment: 'center' },
      { text: `${a.mensaje}\nAcción: ${a.accionRecomendada}`, style: 'celdaEtiqueta' }
    ]);

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,

      watermark: {
        text: `TECNM • ITD • SRE ${datos.estadoGlobal}`,
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35
      },

      background: (_currentPage: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),

      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'HOJA OFICIAL DE DIAGNÓSTICO DE INFRAESTRUCTURA, COLAS DLQ Y TELEMETRÍA SRE',
          'ITD-SE-SRE-001',
          'O',
          currentPage,
          pageCount,
          imagenesDisponibles
        ),

      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folioReporte),

      content: [
        this.construirBarraMetadatosOficio(
          'DEPARTAMENTO DE SERVICIOS ESCOLARES • OBSERVABILIDAD SRE & CONTINUIDAD OPERATIVA',
          'FOLIO DE CORTE:',
          datos.folioReporte,
          fechaLarga
        ),

        {
          text: [
            'Se emite la presente ',
            { text: 'Hoja Oficial del Estado Actual del Sistema SIGAH ITD', bold: true },
            ' bajo criterios de ingeniería de confiabilidad (SRE), trazabilidad ',
            { text: 'X-Correlation-ID', bold: true },
            ' y control de calidad ',
            { text: 'Lean Six Sigma', bold: true },
            ', certificando el estado de los sensores de servidor, motor relacional PostgreSQL, broker Redis/BullMQ y perímetro Zero-Trust al corte:'
          ],
          style: 'parrafoLegal',
          margin: [0, 6, 0, 10]
        },

        // Tabla 1: Radiografía Integral de Infraestructura y Seguridad
        {
          margin: [0, 0, 0, 12],
          table: {
            widths: ['24%', '26%', '24%', '26%'],
            body: [
              [
                { text: 'DICTAMEN GLOBAL:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.estadoGlobal} (${datos.indiceSaludGlobalPct}% SALUD)`,
                  style: 'celdaValorDestacado'
                },
                { text: 'TIEMPO ACTIVO (UPTIME):', style: 'celdaEtiqueta' },
                { text: `${datos.uptimeFormateado} (${datos.nodeVersion})`, style: 'celdaValorMono' }
              ],
              [
                { text: 'POSTGRESQL / PING:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.pgEstado} (${datos.pgLatenciaPingMs} ms)`,
                  style: 'celdaValorBold'
                },
                { text: 'CACHE HIT / TAMAÑO:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.pgCacheHitRatioPct ?? '—'}% | ${datos.pgTamanoMb ?? '—'} MB`,
                  style: 'celdaValorMono'
                }
              ],
              [
                { text: 'POOL PG / BLOQUEOS:', style: 'celdaEtiqueta' },
                {
                  text: `Espera: ${datos.pgPoolEnEspera} / Total: ${datos.pgPoolTotal} | Locks: ${datos.pgBloqueosSql}`,
                  style: 'celdaValorMono'
                },
                { text: 'MEMORIA NODE / V8:', style: 'celdaEtiqueta' },
                {
                  text: `Heap ${datos.heapUsoPorcentaje}% (${datos.heapUsedMb} MB) | RSS ${datos.memoriaRssMb} MB`,
                  style: 'celdaValorMono'
                }
              ],
              [
                { text: 'EVENT LOOP / PDF BUF:', style: 'celdaEtiqueta' },
                {
                  text: `p99: ${datos.eventLoopLagP99Ms} ms | ArrayBuffers: ${datos.arrayBuffersMb} MB`,
                  style: 'celdaValorMono'
                },
                { text: 'ALMACENAMIENTO DISCO:', style: 'celdaEtiqueta' },
                {
                  text:
                    datos.discoLibreGb !== null
                      ? `${datos.discoLibreGb} GB libres / ${datos.discoTotalGb} GB (${datos.discoUsoPorcentaje}%)`
                      : 'NO DISPONIBLE',
                  style: 'celdaValorMono'
                }
              ],
              [
                { text: 'BROKER REDIS:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.redisEstado} (${datos.redisLatenciaPingMs} ms | ${datos.redisMemoriaMb ?? '—'} MB | Evict: ${datos.redisEvictedKeys})`,
                  style: 'celdaValorMono'
                },
                { text: 'ENLACES EXTERNOS:', style: 'celdaEtiqueta' },
                {
                  text: `Firebase: ${datos.firebaseActivo ? 'ACTIVO' : 'INACTIVO'} | ${datos.smtpModo}`,
                  style: 'celdaValorBold'
                }
              ],
              [
                { text: 'CALIDAD HTTP (FPY):', style: 'celdaEtiqueta' },
                {
                  text: `${datos.firstPassYieldPct}% | p95: ${datos.latenciaGlobalP95Ms} ms (${datos.totalPeticionesHttp} req)`,
                  style: 'celdaValorBold'
                },
                { text: `SEGURIDAD (${datos.seguridadVentanaMin}m):`, style: 'celdaEtiqueta' },
                {
                  text: `401:${datos.rechazos401} | 403:${datos.bloqueos403} | 429:${datos.rateLimit429} | WS:${datos.rechazosWsAuth}`,
                  style: 'celdaValorMono'
                }
              ]
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla 2: Colas Asíncronas BullMQ y Dead-Letter Queue (DLQ)
        {
          margin: [0, 0, 0, 10],
          table: {
            headerRows: 1,
            widths: ['34%', '11%', '11%', '14%', '12%', '18%'],
            body: [
              [
                { text: 'COLA ASÍNCRONA BULLMQ', style: 'thGuinda' },
                { text: 'ESPERA', style: 'thGuinda', alignment: 'center' },
                { text: 'ACTIVOS', style: 'thGuinda', alignment: 'center' },
                { text: 'OK', style: 'thGuinda', alignment: 'center' },
                { text: 'DLQ', style: 'thGuinda', alignment: 'center' },
                { text: 'DICTAMEN', style: 'thGuinda', alignment: 'center' }
              ],
              ...(filasColas.length > 0
                ? filasColas
                : [
                    [
                      { text: 'SIN COLAS BULLMQ REGISTRADAS EN EL CORTE', colSpan: 6, style: 'celdaPlaceholder' },
                      {}, {}, {}, {}, {}
                    ]
                  ])
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Tabla 3: Diagnóstico HTTP por Dominio Funcional
        {
          margin: [0, 0, 0, 10],
          table: {
            headerRows: 1,
            widths: ['26%', '14%', '11%', '12%', '12%', '12%', '13%'],
            body: [
              [
                { text: 'DOMINIO FUNCIONAL', style: 'thGuinda' },
                { text: 'ESTADO', style: 'thGuinda', alignment: 'center' },
                { text: 'REQ.', style: 'thGuinda', alignment: 'center' },
                { text: 'FPY %', style: 'thGuinda', alignment: 'center' },
                { text: 'PROM.', style: 'thGuinda', alignment: 'center' },
                { text: 'P95', style: 'thGuinda', alignment: 'center' },
                { text: 'LENT./5XX', style: 'thGuinda', alignment: 'center' }
              ],
              ...(filasModulos.length > 0
                ? filasModulos
                : [
                    [
                      { text: 'SIN TRÁFICO HTTP OPERATIVO ACUMULADO DESDE EL ARRANQUE', colSpan: 7, style: 'celdaPlaceholder' },
                      {}, {}, {}, {}, {}, {}
                    ]
                  ])
            ]
          },
          layout: this.obtenerLayoutTablaInstitucional()
        },

        // Bloque 4: Alertas Preventivas o Certificación Óptima
        filasAlertas.length > 0
          ? {
              margin: [0, 0, 0, 14],
              table: {
                headerRows: 1,
                widths: ['16%', '20%', '64%'],
                body: [
                  [
                    { text: 'SEVERIDAD', style: 'thGuinda', alignment: 'center' },
                    { text: 'SUBSISTEMA', style: 'thGuinda', alignment: 'center' },
                    { text: 'DIAGNÓSTICO PREVENTIVO Y ACCIÓN RECOMENDADA', style: 'thGuinda' }
                  ],
                  ...filasAlertas
                ]
              },
              layout: this.obtenerLayoutTablaInstitucional()
            }
          : {
              margin: [0, 0, 0, 16],
              table: {
                widths: ['*'],
                body: [
                  [
                    {
                      fillColor: '#ecfdf5',
                      margin: [8, 6, 8, 6],
                      text: [
                        {
                          text: 'CERTIFICACIÓN DE OPERACIÓN ÓPTIMA: ',
                          bold: true,
                          fontSize: 8.5,
                          color: '#065f46'
                        },
                        {
                          text: `Al corte del presente documento se registran 0 alertas preventivas activas, 0 bloqueos SQL y 0 excepciones no controladas en el servidor. Política de continuidad respaldada por scripts automatizados pg_dump + SHA-256.`,
                          fontSize: 8.5,
                          color: '#1e293b'
                        }
                      ]
                    }
                  ]
                ]
              },
              layout: {
                hLineWidth: () => 1,
                vLineWidth: () => 1,
                hLineColor: () => '#10b981',
                vLineColor: () => '#10b981'
              }
            },

        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'AUTORIDAD DE GOBERNANZA Y FE PÚBLICA INTERNA',
          datos.responsableJefatura.toUpperCase(),
          'ADMINISTRACIÓN GENERAL DEL SISTEMA SIGAH',
          'OBSERVABILIDAD SRE Y CONTINUIDAD OPERATIVA'
        ),

        this.construirSelloCriptograficoQrPdfMake(urlQr, cadenaOriginal, selloSha, 'ITD-SE-SRE-001')
      ],

      styles: this.obtenerEstilosGlobalesPdfMake()
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // 6. REPORTE EJECUTIVO MENSUAL LEAN SIX SIGMA DMAIC (ITD-SE-DMAIC-001) - AUDITADO
  // ==========================================================================
  async imprimirReporteEjecutivoDmaicPdf(
    datos: DatosReporteEjecutivoDmaicPdf,
    logosBlobConfig?: LogosInstitucionalesBlobConfig,
  ): Promise<void> {
    await this.configurarLogosInstitucionales(logosBlobConfig);

    const selloOficial = await this.sellarDocumentoEnServidor({
      folio: datos.folioReporte,
      codigoFormatoIso: 'ITD-SE-DMAIC-001',
      tituloDocumento:
        'REPORTE EJECUTIVO DE CALIDAD LEAN SIX SIGMA (DMAIC), DATA QUALITY Y CONTINUIDAD',
      referenciaExpediente: 'CALIDAD-DMAIC-SIGAH',
      resumenPublico: {
        nivelSigma: `${datos.nivelSigmaEstimado}σ (DPMO ${datos.dpmoEstimado})`,
        dataQualityScore: `${datos.dataQualityScorePct}%`,
        integridadBovedaSha256: `${datos.integridadBovedaPct}%`,
        avanceMeta60k: `${datos.totalExpedientesAcervo} / ${datos.metaInstitucionalAcervo}`,
        mttrSoporteHoras: datos.mttrPromedioHoras ?? 'N/D',
      },
    });

    const fechaLarga = this.formatearFechaOficial(new Date(selloOficial.fechaEmision));
    const imagenesDisponibles = this.obtenerDiccionarioImagenesPdfMake();

    const filasCircuitos = (datos.circuitBreakers || []).map((c) => [
      { text: c.canal, style: 'celdaValorMono' },
      {
        text: c.estado,
        style: 'celdaValorBold',
        alignment: 'center',
        color: c.estado === 'CLOSED' ? '#047857' : '#b91c1c',
      },
      { text: String(c.fallosConsecutivos), style: 'celdaValorMono', alignment: 'center' },
      { text: String(c.rechazos), style: 'celdaValorMono', alignment: 'center' },
    ]);

    const filasSaneamiento = (datos.saneamientoPrioritario || []).slice(0, 8).map((s) => [
      { text: s.numControl, style: 'celdaValorMono', alignment: 'center' },
      { text: s.titular.toUpperCase(), style: 'celdaValorBold' },
      { text: `${s.score}%`, style: 'celdaValorMono', alignment: 'center' },
      { text: s.brechas, style: 'celdaEtiqueta' },
    ]);

    const docDefinition: any = {
      pageSize: 'LETTER',
      pageOrientation: 'portrait',
      pageMargins: [42, 118, 42, 78],
      images: imagenesDisponibles,
      watermark: {
        text: `TECNM • ITD • DMAIC ${datos.nivelSigmaEstimado} SIGMA`,
        color: this.COLOR_GUINDA,
        opacity: 0.04,
        bold: true,
        angle: -35,
      },
      background: (_p: number, pageSize: { width: number; height: number }) =>
        this.construirFondoYMarcaAgua(pageSize, imagenesDisponibles),
      header: (currentPage: number, pageCount: number) =>
        this.construirEncabezadoIsoPdfMake(
          'REPORTE EJECUTIVO DE CALIDAD LEAN SIX SIGMA (DMAIC) Y DATA QUALITY',
          'ITD-SE-DMAIC-001',
          'O',
          currentPage,
          pageCount,
          imagenesDisponibles,
        ),
      footer: (currentPage: number, pageCount: number) =>
        this.construirPiePaginaInstitucional(currentPage, pageCount, datos.folioReporte),
      content: [
        this.construirBarraMetadatosOficio(
          `DEPARTAMENTO DE SERVICIOS ESCOLARES • VENTANA ANALÍTICA DE ${datos.ventanaDias} DÍAS`,
          'FOLIO DMAIC:',
          datos.folioReporte,
          fechaLarga,
        ),
        {
          text: [
            'Informe ejecutivo generado automáticamente a partir de sellos de tiempo reales en ',
            { text: 'PostgreSQL', bold: true },
            ' y auditoría criptográfica ',
            { text: 'SHA-256', bold: true },
            ', conforme al marco de mejora continua ',
            { text: 'Lean Six Sigma (DMAIC)', bold: true },
            ' del Instituto Tecnológico de Durango:',
          ],
          style: 'parrafoLegal',
          margin: [0, 6, 0, 10],
        },
        // Tabla 1: KPIs DMAIC y Eficiencia de Flujo
        {
          margin: [0, 0, 0, 10],
          table: {
            widths: ['26%', '24%', '26%', '24%'],
            body: [
              [
                { text: 'NIVEL SIGMA / DPMO:', style: 'celdaEtiqueta' },
                { text: `${datos.nivelSigmaEstimado}σ (${datos.dpmoEstimado} DPMO)`, style: 'celdaValorDestacado' },
                { text: 'DATA QUALITY SCORE:', style: 'celdaEtiqueta' },
                { text: `${datos.dataQualityScorePct}%`, style: 'celdaValorBold' },
              ],
              [
                { text: 'FIRST PASS YIELD HTTP:', style: 'celdaEtiqueta' },
                { text: `${datos.firstPassYieldHttpPct}%`, style: 'celdaValorMono' },
                { text: 'INTEGRIDAD BÓVEDA:', style: 'celdaEtiqueta' },
                { text: `${datos.integridadBovedaPct}% SHA-256`, style: 'celdaValorBold' },
              ],
              [
                { text: 'CYCLE TIME TITULACIÓN:', style: 'celdaEtiqueta' },
                {
                  text:
                    datos.cycleTimePromedioDias !== null
                      ? `Prom ${datos.cycleTimePromedioDias}d | p95 ${datos.cycleTimeP95Dias ?? '—'}d`
                      : 'SIN CIERRES EN CORTE',
                  style: 'celdaValorMono',
                },
                { text: 'TRÁMITES ACTIVOS / OK:', style: 'celdaEtiqueta' },
                { text: `${datos.totalTramitesActivos} activos / ${datos.totalTramitesFinalizados} cerrados`, style: 'celdaValorMono' },
              ],
              [
                { text: 'MTTR SOPORTE / SLA 24H:', style: 'celdaEtiqueta' },
                {
                  text:
                    datos.mttrPromedioHoras !== null
                      ? `${datos.mttrPromedioHoras} h (${datos.cumplimientoSla24hPct ?? 100}% SLA)`
                      : 'SIN TICKETS CERRADOS',
                  style: 'celdaValorMono',
                },
                { text: 'AVANCE META 60,000:', style: 'celdaEtiqueta' },
                {
                  text: `${datos.totalExpedientesAcervo.toLocaleString()} (${datos.avanceMetaPorcentaje}%) • ${datos.ritmoDiarioExpedientes}/día`,
                  style: 'celdaValorBold',
                },
              ],
            ],
          },
          layout: this.obtenerLayoutTablaInstitucional(),
        },
        // Tabla 2: Desglose de Calidad del Dato y Circuit Breakers
        {
          margin: [0, 0, 0, 10],
          table: {
            headerRows: 1,
            widths: ['25%', '25%', '25%', '25%'],
            body: [
              [
                { text: 'IDENTIDAD VÁLIDA', style: 'thGuinda', alignment: 'center' },
                { text: 'TOPOGRAFÍA FÍSICA', style: 'thGuinda', alignment: 'center' },
                { text: 'DIGITAL SHA-256', style: 'thGuinda', alignment: 'center' },
                { text: 'METADATOS BASE', style: 'thGuinda', alignment: 'center' },
              ],
              [
                { text: `${datos.dimensionesDataQuality.identidadValidaPct}%`, style: 'celdaValorBold', alignment: 'center' },
                { text: `${datos.dimensionesDataQuality.ubicacionTopograficaPct}%`, style: 'celdaValorBold', alignment: 'center' },
                { text: `${datos.dimensionesDataQuality.respaldoDigitalSelladoPct}%`, style: 'celdaValorBold', alignment: 'center' },
                { text: `${datos.dimensionesDataQuality.metadatosBaseCompletosPct}%`, style: 'celdaValorBold', alignment: 'center' },
              ],
            ],
          },
          layout: this.obtenerLayoutTablaInstitucional(),
        },
        {
          margin: [0, 0, 0, 10],
          table: {
            headerRows: 1,
            widths: ['40%', '20%', '20%', '20%'],
            body: [
              [
                { text: 'SERVICIO EXTERNO (CIRCUIT BREAKER)', style: 'thGuinda' },
                { text: 'ESTADO', style: 'thGuinda', alignment: 'center' },
                { text: 'FALLOS SEG.', style: 'thGuinda', alignment: 'center' },
                { text: 'RECHAZOS PROT.', style: 'thGuinda', alignment: 'center' },
              ],
              ...filasCircuitos,
            ],
          },
          layout: this.obtenerLayoutTablaInstitucional(),
        },
        // Tabla 3: Lista de Saneamiento Rápido (Kaizen)
        {
          margin: [0, 0, 0, 14],
          table: {
            headerRows: 1,
            widths: ['16%', '28%', '10%', '46%'],
            body: [
              [
                { text: 'MATRÍCULA', style: 'thGuinda', alignment: 'center' },
                { text: 'TITULAR', style: 'thGuinda' },
                { text: 'SCORE', style: 'thGuinda', alignment: 'center' },
                { text: 'BRECHAS DETECTADAS PARA SANEAMIENTO KAIZEN', style: 'thGuinda' },
              ],
              ...(filasSaneamiento.length > 0
                ? filasSaneamiento
                : [
                    [
                      { text: '100% DEL ACERVO CUMPLE LOS 4 CRITERIOS DE CALIDAD DEL DATO', colSpan: 4, style: 'celdaPlaceholder' },
                      {}, {}, {},
                    ],
                  ]),
            ],
          },
          layout: this.obtenerLayoutTablaInstitucional(),
        },
        this.construirBloqueFirmasDoble(
          'DRA. NILTZA IRACEMA GONZÁLEZ GARCÍA',
          'JEFA DEL DEPARTAMENTO DE SERVICIOS ESCOLARES',
          'AUTORIDAD DE GOBERNANZA Y CALIDAD INSTITUCIONAL',
          datos.responsableJefatura.toUpperCase(),
          'ADMINISTRACIÓN GENERAL DEL SISTEMA SIGAH',
          'EXCELENCIA OPERATIVA Y MEJORA CONTINUA',
        ),
        this.construirSelloCriptograficoQrPdfMake(
          selloOficial.urlVerificacionQr,
          selloOficial.cadenaOriginal,
          selloOficial.hashFirmaHmac,
          'ITD-SE-DMAIC-001',
        ),
      ],
      styles: this.obtenerEstilosGlobalesPdfMake(),
    };

    pdfMake.createPdf(docDefinition).open();
  }

  // ==========================================================================
  // A) BLOQUES CONSTRUCTORES REUTILIZABLES DE ALTA PRECISIÓN (PDFMAKE)
  // ==========================================================================
  private logosPrecargados = false;

  async configurarLogosInstitucionales(config?: LogosInstitucionalesBlobConfig): Promise<void> {
    if (this.logosPrecargados && !config) {
      return;
    }

    const urlTecNM = config?.urlLogoTecNM || '/branding/pdf-logo-tecnm.png';
    const urlItd = config?.urlLogoItd || '/branding/pdf-logo-itd.png';
    const urlMarca = config?.urlMarcaAguaItd || '/branding/pdf-marca-agua-itd.png';

    const [logoTecNM, logoItd, marcaAguaItd] = await Promise.all([
      config?.logoTecNMBlob
        ? this.blobADataUrl(config.logoTecNMBlob)
        : this.cargarAssetComoDataUrl(urlTecNM),
      config?.logoItdBlob
        ? this.blobADataUrl(config.logoItdBlob)
        : this.cargarAssetComoDataUrl(urlItd),
      config?.marcaAguaItdBlob
        ? this.blobADataUrl(config.marcaAguaItdBlob)
        : this.cargarAssetComoDataUrl(urlMarca),
    ]);

    this.cacheLogosBase64.logoTecNM = await this.asegurarPngRealParaPdfMake(logoTecNM);
    this.cacheLogosBase64.logoItd = await this.asegurarPngRealParaPdfMake(logoItd);
    this.cacheLogosBase64.marcaAguaItd = await this.asegurarPngRealParaPdfMake(
      marcaAguaItd || logoItd,
    );
    this.logosPrecargados = true;
  }

  private async cargarAssetComoDataUrl(url: string): Promise<string | undefined> {
    try {
      const resp = await fetch(url, { cache: 'force-cache' });
      if (!resp.ok) return undefined;
      const blob = await resp.blob();
      return await this.blobADataUrl(blob);
    } catch {
      return undefined;
    }
  }

  private blobADataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  private obtenerDiccionarioImagenesPdfMake(): Record<string, string> {
    const dict: Record<string, string> = {};
    if (this.cacheLogosBase64.logoTecNM) dict['logoTecNM'] = this.cacheLogosBase64.logoTecNM;
    if (this.cacheLogosBase64.logoItd) dict['logoItd'] = this.cacheLogosBase64.logoItd;
    if (this.cacheLogosBase64.marcaAguaItd) dict['marcaAguaItd'] = this.cacheLogosBase64.marcaAguaItd;
    return dict;
  }

  private asegurarPngRealParaPdfMake(dataUrl: string | undefined): Promise<string> {
    const FALLBACK_PNG =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    return new Promise((resolve) => {
      if (!dataUrl) {
        resolve(FALLBACK_PNG);
        return;
      }

      const limpio = dataUrl.trim();

      // Si ya tiene la firma binaria real de un PNG (iVBOR) o JPEG (/9j/), no hace falta convertirlo
      if (
        limpio.startsWith('data:image/png;base64,iVBOR') ||
        limpio.startsWith('data:image/jpeg;base64,/9j/')
      ) {
        resolve(limpio);
        return;
      }

      // Corregimos el MIME a image/webp si el payload empieza con UklGR para que el navegador lo decodifique bien
      const comaIdx = limpio.indexOf(',');
      const base64Puro = comaIdx > -1 ? limpio.slice(comaIdx + 1) : limpio;
      const srcCorregido = base64Puro.startsWith('UklGR')
        ? `data:image/webp;base64,${base64Puro}`
        : limpio;

      const img = new Image();
      img.crossOrigin = 'Anonymous';

      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 300;
          canvas.height = img.naturalHeight || 300;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(FALLBACK_PNG);
            return;
          }
          ctx.drawImage(img, 0, 0);
          // Exporta bytes PNG reales (empieza con data:image/png;base64,iVBORw0KGgo...)
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(FALLBACK_PNG);
        }
      };

      img.onerror = () => resolve(FALLBACK_PNG);
      img.src = srcCorregido;
    });
  }

  private construirFondoYMarcaAgua(
    pageSize: { width: number; height: number },
    imagenesDisponibles: Record<string, string>
  ): any[] {
    const capasFondo: any[] = [
      // Cintillo superior institucional Guinda + Dorado
      {
        canvas: [
          {
            type: 'rect',
            x: 0,
            y: 0,
            w: pageSize.width,
            h: 10,
            color: this.COLOR_GUINDA
          },
          {
            type: 'rect',
            x: 0,
            y: 10,
            w: pageSize.width,
            h: 3,
            color: this.COLOR_ORO
          },
          // Marco perimetral sutil de seguridad
          {
            type: 'rect',
            x: 24,
            y: 22,
            w: pageSize.width - 48,
            h: pageSize.height - 44,
            r: 4,
            lineWidth: 0.6,
            lineColor: '#e2e8f0'
          }
        ]
      }
    ];

    // Si existe el Blob de la marca de agua del ITD, lo estampa al centro de la hoja con baja opacidad
    if (imagenesDisponibles['marcaAguaItd']) {
      capasFondo.push({
        image: 'marcaAguaItd',
        width: 270,
        opacity: 0.055,
        absolutePosition: {
          x: (pageSize.width - 270) / 2,
          y: (pageSize.height - 270) / 2
        }
      });
    }

    return capasFondo;
  }

  private construirEncabezadoIsoPdfMake(
    tituloDocumento: string,
    codigoNormativo: string,
    revision: string,
    currentPage: number,
    pageCount: number,
    imagenesDisponibles: Record<string, string>
  ): any {
    // Celda izquierda: Logo TecNM desde Blob o emblema vectorial de respaldo
    const celdaLogoIzquierdo = imagenesDisponibles['logoTecNM']
      ? {
          image: 'logoTecNM',
          fit: [95, 44],
          alignment: 'center',
          margin: [0, 4, 0, 0]
        }
      : {
          margin: [2, 6, 2, 2],
          stack: [
            { text: 'TECNOLÓGICO NACIONAL', bold: true, fontSize: 7.5, color: this.COLOR_GUINDA, alignment: 'center' },
            { text: 'DE MÉXICO', bold: true, fontSize: 7.5, color: this.COLOR_GUINDA, alignment: 'center' },
            { text: 'SEP • EDUCACIÓN', fontSize: 6.5, color: '#64748b', alignment: 'center', margin: [0, 2, 0, 0] }
          ]
        };

    // Celda derecha: Logo ITD desde Blob + Metadatos ISO 9001:2015
    const bloqueLogoDerecho = imagenesDisponibles['logoItd']
      ? {
          image: 'logoItd',
          fit: [34, 34],
          alignment: 'center',
          margin: [0, 0, 0, 3]
        }
      : {
          text: 'ITD',
          bold: true,
          fontSize: 10,
          color: this.COLOR_GUINDA,
          alignment: 'center',
          margin: [0, 0, 0, 2]
        };

    return {
      margin: [42, 24, 42, 0],
      table: {
        widths: ['23%', '54%', '23%'],
        body: [
          [
            celdaLogoIzquierdo,
            {
              margin: [4, 2, 4, 2],
              alignment: 'center',
              stack: [
                {
                  text: 'INSTITUTO TECNOLÓGICO DE DURANGO',
                  bold: true,
                  fontSize: 9.5,
                  color: this.COLOR_GUINDA
                },
                {
                  text: 'SISTEMA INTEGRAL DE GESTIÓN DE ARCHIVOS HISTÓRICOS (SIGAH)',
                  bold: true,
                  fontSize: 7,
                  color: '#64748b',
                  margin: [0, 1, 0, 3]
                },
                {
                  text: tituloDocumento,
                  bold: true,
                  fontSize: 8.5,
                  color: '#0f172a'
                },
                {
                  text: 'Referencia a la Norma ISO 9001:2015: 8.5.1 Control de la Producción y de la Provisión del Servicio',
                  fontSize: 6.5,
                  color: '#475569',
                  margin: [0, 3, 0, 0]
                }
              ]
            },
            {
              margin: [2, 2, 2, 2],
              stack: [
                bloqueLogoDerecho,
                {
                  text: [
                    { text: 'Código: ', fontSize: 7, color: '#64748b' },
                    { text: codigoNormativo, bold: true, fontSize: 7.5, color: this.COLOR_GUINDA }
                  ],
                  alignment: 'center'
                },
                {
                  text: [
                    { text: `Rev. ${revision}  |  `, fontSize: 6.8, color: '#64748b' },
                    { text: `Pág. ${currentPage} de ${pageCount}`, bold: true, fontSize: 6.8, color: '#0f172a' }
                  ],
                  alignment: 'center',
                  margin: [0, 1, 0, 0]
                }
              ]
            }
          ]
        ]
      },
      layout: {
        hLineWidth: () => 1,
        vLineWidth: () => 1,
        hLineColor: () => this.COLOR_GUINDA,
        vLineColor: () => this.COLOR_GUINDA
      }
    };
  }

  private construirBarraMetadatosOficio(
    dependencia: string,
    etiquetaFolio: string,
    valorFolio: string,
    fechaLarga: string
  ): any {
    return {
      margin: [0, 0, 0, 8],
      table: {
        widths: ['55%', '45%'],
        body: [
          [
            {
              fillColor: this.COLOR_GRIS_SUAVE,
              margin: [8, 6, 8, 6],
              stack: [
                { text: 'UNIDAD ADMINISTRATIVA EMISORA:', fontSize: 7, bold: true, color: '#64748b' },
                { text: dependencia, fontSize: 8.5, bold: true, color: this.COLOR_GUINDA, margin: [0, 2, 0, 0] }
              ]
            },
            {
              fillColor: this.COLOR_GRIS_SUAVE,
              margin: [8, 6, 8, 6],
              alignment: 'right',
              stack: [
                {
                  text: [
                    { text: `${etiquetaFolio} `, fontSize: 7.5, bold: true, color: '#475569' },
                    { text: valorFolio, fontSize: 9.5, bold: true, color: this.COLOR_GUINDA }
                  ]
                },
                {
                  text: `Victoria de Durango, Dgo., a ${fechaLarga}`,
                  fontSize: 8,
                  color: '#334155',
                  margin: [0, 2, 0, 0]
                }
              ]
            }
          ]
        ]
      },
      layout: {
        hLineWidth: () => 0.8,
        vLineWidth: (i: number) => (i === 0 ? 3 : 0.8),
        hLineColor: () => this.COLOR_BORDE,
        vLineColor: (i: number) => (i === 0 ? this.COLOR_GUINDA : this.COLOR_BORDE)
      }
    };
  }

  private construirBloqueFirmasDoble(
    nombreIzq: string,
    cargoIzq: string,
    subIzq: string,
    nombreDer: string,
    cargoDer: string,
    subDer: string
  ): any {
    return {
      margin: [0, 14, 0, 14],
      columns: [
        {
          width: '46%',
          alignment: 'center',
          stack: [
            {
              canvas: [
                { type: 'line', x1: 15, y1: 0, x2: 220, y2: 0, lineWidth: 1, lineColor: '#0f172a' }
              ],
              margin: [0, 0, 0, 5]
            },
            { text: nombreIzq, bold: true, fontSize: 8.5, color: '#0f172a' },
            { text: cargoIzq, bold: true, fontSize: 7.5, color: this.COLOR_GUINDA, margin: [0, 1, 0, 0] },
            { text: subIzq, fontSize: 7, color: '#64748b' }
          ]
        },
        { width: '8%', text: '' },
        {
          width: '46%',
          alignment: 'center',
          stack: [
            {
              canvas: [
                { type: 'line', x1: 15, y1: 0, x2: 220, y2: 0, lineWidth: 1, lineColor: '#0f172a' }
              ],
              margin: [0, 0, 0, 5]
            },
            { text: nombreDer, bold: true, fontSize: 8.5, color: '#0f172a' },
            { text: cargoDer, bold: true, fontSize: 7.5, color: this.COLOR_GUINDA, margin: [0, 1, 0, 0] },
            { text: subDer, fontSize: 7, color: '#64748b' }
          ]
        }
      ]
    };
  }

  private construirSelloCriptograficoQrPdfMake(
  urlVerificacionQr: string,
  cadenaOriginal: string,
  selloHmacSha256: string,
  codigoFormatoIso: string
) {
  return {
    margin: [0, 12, 0, 0],
    unbreakable: true,
    table: {
      widths: [78, '*'],
      body: [
        [
          {
            qr: urlVerificacionQr, // <-- Al escanear abre directamente /verificar/:folio/:hash
            fit: 72,
            eccLevel: 'M',
            alignment: 'center',
            margin: [2, 4, 2, 4]
          },
          {
            margin: [6, 2, 4, 2],
            stack: [
              {
                text: `SELLO DIGITAL DE FE PÚBLICA • ${codigoFormatoIso} (VERIFICABLE VÍA QR)`,
                bold: true,
                fontSize: 7.5,
                color: this.COLOR_GUINDA
              },
              {
                text: `FIRMA HMAC-SHA256: ${selloHmacSha256}`,
                fontSize: 6.5,
                bold: true,
                color: '#0f172a',
                margin: [0, 3, 0, 2]
              },
              {
                text: `CADENA ORIGINAL: ${cadenaOriginal}`,
                fontSize: 6,
                color: '#475569',
                margin: [0, 0, 0, 3]
              },
              {
                text: `URL DE VALIDACIÓN: ${urlVerificacionQr}`,
                fontSize: 6,
                color: '#1d4ed8'
              }
            ]
          }
        ]
      ]
    },
    layout: {
      hLineWidth: () => 0.75,
      vLineWidth: () => 0.75,
      hLineColor: () => this.COLOR_ORO,
      vLineColor: () => this.COLOR_ORO
    }
  };
}

  private construirPiePaginaInstitucional(
    currentPage: number,
    pageCount: number,
    folioReferencia: string
  ): any {
    return {
      margin: [42, 10, 42, 0],
      stack: [
        {
          canvas: [
            { type: 'line', x1: 0, y1: 0, x2: 528, y2: 0, lineWidth: 1.5, lineColor: this.COLOR_GUINDA },
            { type: 'line', x1: 0, y1: 2.5, x2: 528, y2: 2.5, lineWidth: 0.8, lineColor: this.COLOR_ORO }
          ],
          margin: [0, 0, 0, 5]
        },
        {
          columns: [
            {
              width: '70%',
              stack: [
                {
                  text: 'INSTITUTO TECNOLÓGICO DE DURANGO • "La Técnica al Servicio de la Patria"',
                  bold: true,
                  fontSize: 7,
                  color: this.COLOR_GUINDA
                },
                {
                  text: 'Blvd. Felipe Pescador 1830 Ote., Col. Nueva Vizcaya, C.P. 34080, Victoria de Durango, Dgo. • Tel. (618) 829-0900',
                  fontSize: 6.5,
                  color: '#64748b'
                }
              ]
            },
            {
              width: '30%',
              alignment: 'right',
              stack: [
                {
                  text: `Folio: ${folioReferencia}`,
                  bold: true,
                  fontSize: 7,
                  color: '#334155'
                },
                {
                  text: `Página ${currentPage} de ${pageCount}`,
                  fontSize: 6.5,
                  color: '#64748b'
                }
              ]
            }
          ]
        }
      ]
    };
  }

  private obtenerLayoutTablaInstitucional(): any {
    return {
      hLineWidth: () => 0.7,
      vLineWidth: () => 0.7,
      hLineColor: () => this.COLOR_BORDE,
      vLineColor: () => this.COLOR_BORDE,
      paddingLeft: () => 8,
      paddingRight: () => 8,
      paddingTop: () => 5,
      paddingBottom: () => 5
    };
  }

  private obtenerEstilosGlobalesPdfMake(): Record<string, any> {
    return {
      parrafoLegal: {
        fontSize: 9.5,
        lineHeight: 1.35,
        alignment: 'justify',
        color: this.COLOR_PIZARRA
      },
      celdaEtiqueta: {
        fillColor: '#f1f5f9',
        bold: true,
        fontSize: 8,
        color: '#334155'
      },
      celdaValorDestacado: {
        bold: true,
        fontSize: 10,
        color: this.COLOR_GUINDA
      },
      celdaValorBold: {
        bold: true,
        fontSize: 9,
        color: '#0f172a'
      },
      celdaValorMono: {
        bold: true,
        fontSize: 9,
        color: '#0f172a'
      },
      celdaValorModalidad: {
        bold: true,
        fontSize: 9,
        color: '#92400e',
        fillColor: '#fffbeb'
      },
      celdaValorItalica: {
        italics: true,
        fontSize: 9,
        color: '#1e293b'
      },
      celdaPlaceholder: {
        fontSize: 8,
        color: '#94a3b8',
        alignment: 'center'
      },
      thGuinda: {
        fillColor: this.COLOR_GUINDA,
        color: '#ffffff',
        bold: true,
        fontSize: 8
      },
      itemCheck: {
        fillColor: this.COLOR_GRIS_SUAVE,
        bold: true,
        fontSize: 8,
        color: this.COLOR_VERDE
      }
    };
  }

  private formatearFechaOficial(fecha: Date): string {
    return fecha.toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }
}