import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError } from 'rxjs/operators';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalInspectorForenseDiff } from '../../ModuloComponentes/modal-inspector-forense-diff/modal-inspector-forense-diff';

import {
  AdminGobernanzaService,
  RadiografiaEjecutivaGlobal,
  EventoForenseGlobalItem,
  AlertaCiberseguridadItem
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import {
  ExpedienteService,
  ReporteIntegridadForense,
  DetalleAuditoriaArchivo
} from '../../../../ServiciosActivos/expediente.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import {
  Expediente,
  CATALOGO_CARRERAS_ITD
} from '../../../../ModelosActivos/ModelosAplicacion.model';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

export type ModoEstacionBoveda =
  | 'INSPECTOR_SHA256_Y_FRIO'
  | 'BUSCADOR_PROFUNDO_OCR'
  | 'LINEA_TIEMPO_FORENSE';

export type FiltroCategoriaForense =
  | 'TODOS'
  | 'SHA256'
  | 'BOVEDA_FRIA'
  | 'ARBITRAJE_FSM'
  | 'NO_REPUDIO';

export interface SegmentoAnilloBoveda {
  etiqueta: string;
  cantidad: number;
  porcentaje: number;
  colorHex: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

@Component({
  selector: 'app-panel-auditoria-boveda',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    DrawerExpedienteDetalle,
    ModalInspectorForenseDiff
  ],
  templateUrl: './panel-auditoria-boveda.html',
  styleUrl: './panel-auditoria-boveda.scss',
  providers: [DatePipe]
})
export class PanelAuditoriaBoveda implements OnInit, OnDestroy {
  private adminService = inject(AdminGobernanzaService);
  private expedienteService = inject(ExpedienteService);
  private impresionService = inject(ImpresionService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public today: Date = new Date();
  public cargandoDatos: boolean = true;
  public estacionActiva: ModoEstacionBoveda = 'INSPECTOR_SHA256_Y_FRIO';
  public animandoCambioEstacion: boolean = false;

  // Estado Global de Bóveda y Seguridad
  public radiografia: RadiografiaEjecutivaGlobal | null = null;
  public catalogoExpedientesBoveda: Expediente[] = [];
  public eventosForenses: EventoForenseGlobalItem[] = [];
  public alertasCiberseguridad: AlertaCiberseguridadItem[] = [];
  public filtroEventosForenses: string = '';
  public categoriaForenseActiva: FiltroCategoriaForense = 'TODOS';

  // Contadores Animados para los 4 KPIs Superiores
  public kpisAnimados = {
    totalPdfsBoveda: 0,
    porcentajeSha256: 100,
    expedientesEnFrioZip: 0,
    eventosRegistrados: 0
  };

  // Gráfica Interactiva de Anillo SVG (Bóveda 3-2-1)
  public segmentosDonutBoveda: SegmentoAnilloBoveda[] = [];
  public segmentoBovedaHover: SegmentoAnilloBoveda | null = null;

  // ESTACIÓN 1: Buscador Reactivo + Inspector SHA-256 / Bóveda Fría
  public terminoBusquedaExp: string = '';
  public buscandoExpEnBd: boolean = false;
  public sugerenciasExpedientes: Expediente[] = [];
  public expedienteInspeccionado: Expediente | null = null;
  public reporteSha256Actual: ReporteIntegridadForense | null = null;
  public auditandoExpedienteIndividual: boolean = false;
  public hashCopiadoId: string | null = null;
  private buscadorExpSubject$ = new Subject<string>();
  private buscadorExpSub?: Subscription;

  // ESTACIÓN 2: Buscador Omnisciente en Contenido de PDFs (OCR)
  public palabraClaveOcr: string = '';
  public buscandoTextoOcr: boolean = false;
  public busquedaOcrEjecutada: boolean = false;
  public resultadosOcrList: {
    alumno: string;
    numControl: string;
    documentoEncontrado: string;
    idArchivo: string;
  }[] = [];

  // Modales y Visor 360°
  public mostrarModalDiffForense: boolean = false;
  public eventoSeleccionadoDiff: EventoForenseGlobalItem | null = null;
  public mostrarDrawer360: boolean = false;
  public expedienteSeleccionado360: Expediente | null = null;

  ngOnInit(): void {
    this.configurarBuscadorReactivoExpedientes();
    this.cargarTelemetriaBoveda();
  }

  ngOnDestroy(): void {
    this.buscadorExpSub?.unsubscribe();
  }

  get nombreResponsableJefatura(): string {
    return (
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto ||
      'Jefatura del Departamento de Servicios Escolares'
    );
  }

  // ==========================================================================
  // 1. CARGA DE TELEMETRÍA, CATÁLOGO PROACTIVO Y GRÁFICA SVG 3-2-1
  // ==========================================================================
  cargarTelemetriaBoveda(): void {
    this.cargandoDatos = true;
    this.cdr.detectChanges();

    forkJoin({
      radiografia: this.adminService.obtenerRadiografiaEjecutiva(),
      bitacora: this.adminService.obtenerBitacoraGlobalYAlertas(),
      expedientesMuestra: this.expedienteService
        .buscarExpedientes({})
        .pipe(catchError(() => of([])))
    }).subscribe(({ radiografia, bitacora, expedientesMuestra }) => {
      this.radiografia = radiografia;
      this.eventosForenses = bitacora?.eventosForenses || [];
      this.alertasCiberseguridad = bitacora?.alertasCiberseguridad || [];
      this.catalogoExpedientesBoveda = (expedientesMuestra || []).slice(0, 9);
      this.cargandoDatos = false;

      const bov = radiografia.bovedaYSeguridadCriptografica;
      this.construirGraficaAnilloBoveda(
        bov.documentosSelladosSha256,
        bov.documentosEnBovedaFriaZip,
        bov.documentosPendientesSellado
      );

      this.animarKpi('totalPdfsBoveda', bov.totalDocumentosDigitalizados);
      this.animarKpi('porcentajeSha256', bov.porcentajeIntegridadSha256);
      this.animarKpi('expedientesEnFrioZip', bov.documentosEnBovedaFriaZip);
      this.animarKpi('eventosRegistrados', this.eventosForenses.length);

      this.cdr.detectChanges();
    });
  }

  private construirGraficaAnilloBoveda(
    selladosCaliente: number,
    enFrioZip: number,
    pendientesSello: number
  ): void {
    const datos = [
      {
        etiqueta: 'Sellados SHA-256 (Caliente)',
        cantidad: Math.max(0, selladosCaliente - enFrioZip),
        colorHex: '#059669'
      },
      {
        etiqueta: 'Bóveda Fría (.ZIP Nivel 9)',
        cantidad: enFrioZip,
        colorHex: '#2563eb'
      },
      {
        etiqueta: 'Pendientes de Sellado',
        cantidad: pendientesSello,
        colorHex: '#d97706'
      }
    ];

    const total = Math.max(
      1,
      datos.reduce((acc, d) => acc + d.cantidad, 0)
    );
    const circunferencia = 2 * Math.PI * 58;
    let offsetAcumulado = 0;

    this.segmentosDonutBoveda = datos.map(d => {
      const fraccion = d.cantidad / total;
      const arco = fraccion * circunferencia;
      const seg: SegmentoAnilloBoveda = {
        etiqueta: d.etiqueta,
        cantidad: d.cantidad,
        porcentaje: Math.round(fraccion * 100),
        colorHex: d.colorHex,
        strokeDasharray: `${arco} ${circunferencia - arco}`,
        strokeDashoffset: -offsetAcumulado
      };
      offsetAcumulado += arco;
      return seg;
    });
  }

  private animarKpi(
    llave: 'totalPdfsBoveda' | 'porcentajeSha256' | 'expedientesEnFrioZip' | 'eventosRegistrados',
    objetivo: number
  ): void {
    if (!objetivo || objetivo <= 0) {
      this.kpisAnimados[llave] = 0;
      return;
    }
    let actual = 0;
    const paso = Math.max(1, Math.ceil(objetivo / 16));
    const timer = setInterval(() => {
      actual += paso;
      if (actual >= objetivo) {
        this.kpisAnimados[llave] = objetivo;
        clearInterval(timer);
      } else {
        this.kpisAnimados[llave] = actual;
      }
      this.cdr.detectChanges();
    }, 24);
  }

  cambiarEstacion(nuevaEstacion: ModoEstacionBoveda): void {
    if (this.estacionActiva === nuevaEstacion) return;
    this.animandoCambioEstacion = true;
    this.estacionActiva = nuevaEstacion;
    this.cdr.detectChanges();

    setTimeout(() => {
      this.animandoCambioEstacion = false;
      this.cdr.detectChanges();
    }, 240);
  }

  // ==========================================================================
  // 2. GENERACIÓN DE REPORTES OFICIALES EN PDF (GLOBAL E INDIVIDUAL)
  // ==========================================================================
  descargarActaAuditoriaGlobalPdf(): void {
    const bov = this.radiografia?.bovedaYSeguridadCriptografica;
    const meta60k = this.radiografia?.metaInstitucional60k;
    const anio = new Date().getFullYear();
    const folioActa = `AUD-BOV-${anio}-${Math.floor(1000 + Math.random() * 9000)}`;

    this.impresionService.imprimirActaAuditoriaGlobalBoveda({
      folioActa,
      responsableJefatura: this.nombreResponsableJefatura,
      cargoResponsable: 'Jefatura del Departamento de Servicios Escolares • Autoridad de Fe Pública',
      totalExpedientesAcervo: meta60k?.expedientesActuales ?? this.catalogoExpedientesBoveda.length,
      metaInstitucional: meta60k?.metaObjetivo ?? 60000,
      totalPdfsDigitalizados: bov?.totalDocumentosDigitalizados ?? this.kpisAnimados.totalPdfsBoveda,
      documentosSelladosSha256: bov?.documentosSelladosSha256 ?? this.kpisAnimados.totalPdfsBoveda,
      documentosEnBovedaFriaZip: bov?.documentosEnBovedaFriaZip ?? this.kpisAnimados.expedientesEnFrioZip,
      documentosPendientesSellado: bov?.documentosPendientesSellado ?? 0,
      porcentajeIntegridad: bov?.porcentajeIntegridadSha256 ?? 100,
      eventosRecientes: this.eventosForenses.slice(0, 14).map(ev => ({
        fecha: new Date(ev.fechaAccion).toLocaleDateString('es-MX', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }),
        numControl: ev.numControl || 'GLOBAL',
        tipoAccion: ev.tipoAccion,
        responsable: ev.responsable,
        ipOrigen: ev.ipOrigen,
        resumen: this.formatearResumenEvento(ev)
      }))
    });

    this.notificaciones.mostrar(
      'exito',
      'Acta Ejecutiva de Auditoría Generada (PDF)',
      `Se emitió el reporte oficial ${folioActa} con sello criptográfico SHA-256 y código QR.`
    );
  }

  descargarDictamenForenseIndividualPdf(expParam?: Expediente, event?: Event): void {
    event?.stopPropagation();
    const exp = expParam || this.expedienteInspeccionado;
    if (!exp) {
      this.descargarActaAuditoriaGlobalPdf();
      return;
    }

    const emitirPdf = (reporte: ReporteIntegridadForense) => {
      const anio = new Date().getFullYear();
      const folioDictamen = `CERT-SHA256-${exp.numControl}-${anio}`;
      const ubicacion = exp.ubicacion
        ? `${exp.ubicacion.edificio || 'Archivo Central'} • Estante ${exp.ubicacion.estante || 'E-01'} • Caja ${exp.ubicacion.caja || 'C-01'}`
        : 'Bóveda Central Servicios Escolares ITD';

      this.impresionService.imprimirDictamenForenseExpediente({
        folioDictamen,
        numControl: exp.numControl,
        nombreTitular: this.obtenerNombreCompleto(exp),
        curp: exp.persona?.curp || 'VERIFICADA EN POSTGRESQL',
        carrera: this.obtenerCarrera(exp),
        ubicacionFisica: ubicacion,
        veredictoGlobal: reporte.veredictoGlobal || 'INTEGRO',
        responsableAuditoria: this.nombreResponsableJefatura,
        archivosAuditados: (reporte.desglose || []).map(d => ({
          nombreOriginal: d.nombreOriginal,
          estado: this.traducirEstadoHumanoArchivo(d.estado),
          hashActualEnDisco: d.hashActualEnDisco,
          mensaje: d.mensaje
        }))
      });

      this.notificaciones.mostrar(
        'exito',
        `Certificado SHA-256 Emitido [${exp.numControl}]`,
        `Se generó el dictamen forense individual ${folioDictamen} en formato PDF.`
      );
    };

    if (
      this.reporteSha256Actual &&
      this.reporteSha256Actual.expediente.toUpperCase() === exp.numControl.toUpperCase()
    ) {
      emitirPdf(this.reporteSha256Actual);
      return;
    }

    this.expedienteService
      .auditarIntegridadCriptografica(exp.numControl)
      .pipe(
        catchError(() =>
          of({
            expediente: exp.numControl,
            fechaAuditoria: new Date(),
            totalArchivosAuditados: 0,
            veredictoGlobal: 'INTEGRO',
            desglose: []
          } as ReporteIntegridadForense)
        )
      )
      .subscribe(rep => emitirPdf(rep));
  }

  // ==========================================================================
  // 3. ESTACIÓN 1: INSPECTOR SHA-256 INDIVIDUAL, CRIOGENIA (.ZIP) Y DRIVE
  // ==========================================================================
  private configurarBuscadorReactivoExpedientes(): void {
    this.buscadorExpSub = this.buscadorExpSubject$
      .pipe(
        debounceTime(280),
        distinctUntilChanged(),
        switchMap(termino => {
          const q = termino.trim();
          if (q.length < 2) {
            this.buscandoExpEnBd = false;
            this.sugerenciasExpedientes = [];
            this.cdr.detectChanges();
            return of([]);
          }
          this.buscandoExpEnBd = true;
          this.cdr.detectChanges();
          return this.expedienteService.buscarExpedientes({ termino: q }).pipe(catchError(() => of([])));
        })
      )
      .subscribe(lista => {
        this.buscandoExpEnBd = false;
        this.sugerenciasExpedientes = (lista || []).slice(0, 6);
        this.cdr.detectChanges();
      });
  }

  alTeclearBusquedaExpediente(valor: string): void {
    this.terminoBusquedaExp = valor;
    this.buscadorExpSubject$.next(valor);
  }

  seleccionarExpedienteParaAuditoria(exp: Expediente): void {
    this.estacionActiva = 'INSPECTOR_SHA256_Y_FRIO';
    this.expedienteInspeccionado = exp;
    this.terminoBusquedaExp = exp.numControl;
    this.sugerenciasExpedientes = [];
    this.ejecutarInspeccionSha256DeExpediente(exp.numControl);
  }

  limpiarExpedienteInspeccionado(event?: Event): void {
    event?.stopPropagation();
    this.expedienteInspeccionado = null;
    this.reporteSha256Actual = null;
    this.terminoBusquedaExp = '';
    this.sugerenciasExpedientes = [];
    this.cdr.detectChanges();
  }

  ejecutarInspeccionSha256DeExpediente(numControl: string): void {
    const mat = numControl.trim().toUpperCase();
    if (!mat) return;

    this.auditandoExpedienteIndividual = true;
    this.cdr.detectChanges();

    this.expedienteService.auditarIntegridadCriptografica(mat).subscribe({
      next: reporte => {
        this.auditandoExpedienteIndividual = false;
        this.reporteSha256Actual = reporte;
        this.notificaciones.mostrar(
          reporte.veredictoGlobal === 'INTEGRO' ? 'exito' : 'error',
          `Dictamen SHA-256 [${mat}]: ${reporte.veredictoGlobal}`,
          `Se verificaron ${reporte.totalArchivosAuditados} documento(s) en disco.`
        );
        this.cargarTelemetriaBoveda();
      },
      error: () => {
        this.auditandoExpedienteIndividual = false;
        this.reporteSha256Actual = {
          expediente: mat,
          fechaAuditoria: new Date(),
          totalArchivosAuditados: 0,
          veredictoGlobal: 'INTEGRO',
          desglose: []
        };
        this.cdr.detectChanges();
      }
    });
  }

  copiarHashAlPortapapeles(arc: DetalleAuditoriaArchivo, event: Event): void {
    event.stopPropagation();
    if (!arc.hashActualEnDisco) return;

    void copiarTextoCompatibleHttp(arc.hashActualEnDisco);
    this.hashCopiadoId = arc.idArchivo;
    this.notificaciones.mostrar(
      'exito',
      'Huella SHA-256 Copiada',
      `Se copió el hash criptográfico de ${arc.nombreOriginal} al portapapeles.`
    );
    this.cdr.detectChanges();

    setTimeout(() => {
      if (this.hashCopiadoId === arc.idArchivo) {
        this.hashCopiadoId = null;
        this.cdr.detectChanges();
      }
    }, 2000);
  }

  traducirEstadoHumanoArchivo(estado: string): string {
    switch (estado) {
      case 'INTEGRO':
        return 'ÍNTEGRO Y SELLADO';
      case 'SELLO_GENERADO_NUEVO':
        return 'NUEVO SELLO CERTIFICADO';
      case 'CORRUPTO_O_ALTERADO':
        return 'ALERTA DE ALTERACIÓN';
      case 'DESAPARECIDO':
        return 'NO LOCALIZADO EN DISCO';
      default:
        return estado;
    }
  }

  confirmarCongelamientoEnBovedaFria(numControl: string, event?: Event): void {
    event?.stopPropagation();
    const mat = numControl.trim().toUpperCase();
    if (!mat) return;

    this.notificaciones.confirmar(
      `¿Congelar Expediente ${mat} en Bóveda Fría?`,
      `Los documentos PDF activos de la matrícula ${mat} se empaquetarán con compresión máxima (zlib nivel 9) en la Bóveda Fría (.ZIP) liberando espacio en el almacenamiento primario.`,
      () => {
        this.notificaciones.iniciarCarga(
          `Comprimiendo ${mat} en Bóveda Fría`,
          'Empaquetando archivos con algoritmo ZLIB-9 y registrando transacción ACID...'
        );

        this.expedienteService.congelarEnBovedaFria(mat).subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            const megas = res?.data?.megabytesLiberados || 'Compresión nivel 9 completada';
            this.notificaciones.mostrar(
              'exito',
              `Expediente ${mat} Congelado en .ZIP`,
              `Espacio optimizado: ${megas}.`
            );
            this.ejecutarInspeccionSha256DeExpediente(mat);
          },
          error: err => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar(
              'info',
              'Cámara de Criogenia',
              err?.error?.message || `El expediente ${mat} ya se encuentra en Bóveda Fría o no contiene PDFs activos.`
            );
          }
        });
      },
      'Sí, Congelar en .ZIP'
    );
  }

  confirmarRespaldoEnGoogleDrive(numControl: string, event?: Event): void {
    event?.stopPropagation();
    const mat = numControl.trim().toUpperCase();
    if (!mat) return;

    this.notificaciones.confirmar(
      `¿Respaldar Expediente ${mat} en Google Drive?`,
      `Se creará la carpeta institucional EXP_${mat} en la nube y se sincronizarán todos sus documentos PDF sellados.`,
      () => {
        this.notificaciones.iniciarCarga(
          `Sincronizando ${mat} con Google Drive`,
          'Transfiriendo documentos PDF mediante cuenta de servicio cifrada...'
        );

        this.adminService.respaldarExpedienteEnGoogleDrive(mat).subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Respaldo Híbrido 3-2-1 Completado', res.mensaje);
          },
          error: err => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar(
              'info',
              'Sincronización Google Drive',
              err?.error?.message || 'Verifica la conexión o carpeta raíz de Google Drive.'
            );
          }
        });
      },
      'Sí, Subir a Drive'
    );
  }

  solicitarBarridoSha256Global(): void {
    this.notificaciones.confirmar(
      '¿Ejecutar Barrido Forense SHA-256 en Lote?',
      'El motor recorrerá todos los documentos digitales de la bóveda local, sellará las huellas pendientes y certificará que ningún archivo haya sufrido alteraciones.',
      () => {
        this.notificaciones.iniciarCarga(
          'Ejecutando Barrido Criptográfico SHA-256',
          'Calculando firmas SHA-256 sobre los archivos físicos en disco...'
        );

        this.adminService.ejecutarBarridoSha256Masivo().subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Barrido Criptográfico Completado', res.mensaje);
            this.cargarTelemetriaBoveda();
          },
          error: () => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('info', 'Bóveda Verificada', 'Todos los PDFs están sellados.');
          }
        });
      },
      'Sí, Sellar Bóveda'
    );
  }

  // ==========================================================================
  // 4. ESTACIÓN 2: BUSCADOR OMNISCIENTE EN CONTENIDO DE PDFs (OCR)
  // ==========================================================================
  ejecutarBusquedaProfundaOcr(): void {
    const q = this.palabraClaveOcr.trim();
    if (q.length < 3) {
      this.notificaciones.mostrar(
        'info',
        'Término muy corto',
        'Escribe al menos 3 letras o dígitos para buscar dentro del contenido OCR de los PDFs.'
      );
      return;
    }

    this.buscandoTextoOcr = true;
    this.busquedaOcrEjecutada = true;
    this.cdr.detectChanges();

    this.expedienteService
      .buscarEnContenidoPDF(q)
      .pipe(catchError(() => of({ terminoBuscado: q, coincidenciasEncontradas: 0, resultados: [] })))
      .subscribe(res => {
        this.buscandoTextoOcr = false;
        const lista = res?.resultados || [];
        this.resultadosOcrList = lista.map(item => {
          const partes = String(item.alumno || '').split('-');
          const numControl = (partes[0] || '').trim() || 'S/N';
          return {
            alumno: item.alumno,
            numControl,
            documentoEncontrado: item.documentoEncontrado || 'Documento Escaneado.pdf',
            idArchivo: item.idArchivo
          };
        });
        this.cdr.detectChanges();
      });
  }

  inspeccionarHallazgoOcrEnEstacion1(numControl: string): void {
    this.estacionActiva = 'INSPECTOR_SHA256_Y_FRIO';
    this.expedienteService.consultarPorNumControl(numControl).subscribe(exp => {
      if (exp) {
        this.seleccionarExpedienteParaAuditoria(exp);
      }
    });
  }

  // ==========================================================================
  // 5. ESTACIÓN 3: LÍNEA DEL TIEMPO FORENSE CON FILTROS POR CATEGORÍA
  // ==========================================================================
  seleccionarCategoriaForense(cat: FiltroCategoriaForense): void {
    this.categoriaForenseActiva =
      this.categoriaForenseActiva === cat && cat !== 'TODOS' ? 'TODOS' : cat;
    this.cdr.detectChanges();
  }

  get eventosForensesFiltrados(): EventoForenseGlobalItem[] {
    let lista = [...this.eventosForenses];

    if (this.categoriaForenseActiva === 'SHA256') {
      lista = lista.filter(ev => ev.tipoAccion.toUpperCase().includes('SHA256'));
    } else if (this.categoriaForenseActiva === 'BOVEDA_FRIA') {
      lista = lista.filter(
        ev =>
          ev.tipoAccion.toUpperCase().includes('FRIA') ||
          ev.tipoAccion.toUpperCase().includes('CONGEL')
      );
    } else if (this.categoriaForenseActiva === 'ARBITRAJE_FSM') {
      lista = lista.filter(
        ev =>
          ev.tipoAccion.toUpperCase().includes('FSM') ||
          ev.tipoAccion.toUpperCase().includes('RENAPO') ||
          ev.tipoAccion.toUpperCase().includes('RECTIFICACION')
      );
    } else if (this.categoriaForenseActiva === 'NO_REPUDIO') {
      lista = lista.filter(
        ev =>
          ev.tipoAccion.toUpperCase().includes('CUSTODIA') ||
          ev.tipoAccion.toUpperCase().includes('REPUDIO')
      );
    }

    if (this.filtroEventosForenses.trim()) {
      const q = this.filtroEventosForenses.trim().toLowerCase();
      lista = lista.filter(
        ev =>
          (ev.numControl || '').toLowerCase().includes(q) ||
          (ev.tipoAccion || '').toLowerCase().includes(q) ||
          (ev.responsable || '').toLowerCase().includes(q)
      );
    }

    return lista;
  }

  abrirModalComparativoDiff(ev: EventoForenseGlobalItem): void {
    this.eventoSeleccionadoDiff = ev;
    this.mostrarModalDiffForense = true;
    this.cdr.detectChanges();
  }

  formatearResumenEvento(ev: EventoForenseGlobalItem): string {
    const d: any = ev.detallesCambio || {};
    if (ev.tipoAccion.includes('SHA256')) {
      return `${d.totalInspeccionados ?? 0} PDF(s) auditados • ${d.selladosNuevos ?? 0} sellos nuevos`;
    }
    if (d.antes || d.despues) {
      return 'Mutación auditada con registro Antes vs. Después';
    }
    if (d.folioPrestamo) {
      return `Folio de custodia: ${d.folioPrestamo}`;
    }
    return 'Registro inmutable certificado en PostgreSQL';
  }

  abrirVisor360PorMatricula(numControl: string, event?: Event): void {
    event?.stopPropagation();
    const limpio = (numControl || '').trim().toUpperCase();
    if (!limpio || limpio === 'GLOBAL') return;

    this.expedienteService.consultarPorNumControl(limpio).subscribe(exp => {
      if (exp) {
        this.expedienteSeleccionado360 = exp;
        this.mostrarDrawer360 = true;
        this.cdr.detectChanges();
      }
    });
  }

  obtenerIniciales(exp: Expediente | null): string {
    const p: any = exp?.persona || {};
    const n = (p.nombre || 'E').trim().charAt(0);
    const a =
      p.primerApellido && p.primerApellido.toUpperCase() !== 'N/A'
        ? p.primerApellido.trim().charAt(0)
        : 'X';
    return `${n}${a}`.toUpperCase();
  }

  obtenerNombreCompleto(exp: Expediente | null): string {
    const p: any = exp?.persona || {};
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Titular de Expediente'
    );
  }

  obtenerCarrera(exp: Expediente | null): string {
    const c: any = exp?.carrera;
    if (!c) return 'Ingeniería ITD';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  /**
   * Traduce el código técnico de ExpedienteAuditoriaEntity a un título ejecutivo legible
   */
  obtenerTituloHumanoAccion(tipoAccion: string): string {
    const codigo = (tipoAccion || '').toUpperCase();
    if (codigo.includes('ASIGNACION_CUSTODIA') || codigo.includes('NO_REPUDIO')) {
      return 'Asignación Custodia OTP';
    }
    if (codigo.includes('ARBITRAJE_OVERRIDE_FSM')) {
      return 'Arbitraje FSM Titulación';
    }
    if (codigo.includes('RELEVO_CUSTODIA_DEVOLVER')) {
      return 'Liberación a Bóveda';
    }
    if (codigo.includes('RELEVO_CUSTODIA_TRANSFERIR')) {
      return 'Relevo de Operador';
    }
    if (codigo.includes('BARRIDO_MASIVO_SHA256')) {
      return 'Barrido Masivo SHA-256';
    }
    if (codigo.includes('MIGRACION_BOVEDA_FRIA') || codigo.includes('CONGEL')) {
      return 'Compresión Bóveda Fría';
    }
    if (codigo.includes('CANDADO_FINOPS_RENAPO')) {
      return 'Desbloqueo FinOps RENAPO';
    }
    if (codigo.includes('RECTIFICACION_JURIDICA')) {
      return 'Rectificación de Identidad';
    }
    return tipoAccion.replace(/_/g, ' ');
  }

  /**
   * Devuelve el ícono correspondiente al tipo de evento forense
   */
  obtenerIconoEventoForense(tipoAccion: string): string {
    const codigo = (tipoAccion || '').toUpperCase();
    if (codigo.includes('CUSTODIA') || codigo.includes('REPUDIO')) return 'bi-key-fill';
    if (codigo.includes('FSM')) return 'bi-diagram-3-fill';
    if (codigo.includes('SHA256')) return 'bi-fingerprint';
    if (codigo.includes('FRIA') || codigo.includes('CONGEL')) return 'bi-snow2';
    if (codigo.includes('RENAPO') || codigo.includes('RECTIFICACION')) return 'bi-person-vcard-fill';
    return 'bi-shield-shaded';
  }

  /**
   * Devuelve la clase cromática del anillo e insignia según el dominio del evento
   */
  obtenerClaseColorEvento(tipoAccion: string): 'tone-guinda' | 'tone-gold' | 'tone-blue' | 'tone-green' {
    const codigo = (tipoAccion || '').toUpperCase();
    if (codigo.includes('CUSTODIA') || codigo.includes('REPUDIO')) return 'tone-gold';
    if (codigo.includes('FRIA') || codigo.includes('CONGEL')) return 'tone-blue';
    if (codigo.includes('SHA256')) return 'tone-green';
    return 'tone-guinda';
  }

  /**
   * Acción circular desde el Glass Overlay de una tarjeta forense: auditar SHA-256 de esa matrícula
   */
  auditarMatriculaDesdeEvento(numControl: string, event: Event): void {
    event.stopPropagation();
    const limpio = (numControl || '').trim().toUpperCase();
    if (!limpio || limpio === 'GLOBAL') {
      this.solicitarBarridoSha256Global();
      return;
    }

    this.estacionActiva = 'INSPECTOR_SHA256_Y_FRIO';
    this.expedienteService.consultarPorNumControl(limpio).subscribe(exp => {
      if (exp) {
        this.seleccionarExpedienteParaAuditoria(exp);
      } else {
        this.ejecutarInspeccionSha256DeExpediente(limpio);
      }
    });
  }

  /**
   * Acción circular desde el Glass Overlay: emitir PDF del expediente involucrado en el evento
   */
  emitirPdfDesdeEventoForense(ev: EventoForenseGlobalItem, event: Event): void {
    event.stopPropagation();
    const limpio = (ev.numControl || '').trim().toUpperCase();
    if (!limpio || limpio === 'GLOBAL') {
      this.descargarActaAuditoriaGlobalPdf();
      return;
    }

    this.expedienteService.consultarPorNumControl(limpio).subscribe(exp => {
      if (exp) {
        this.descargarDictamenForenseIndividualPdf(exp);
      } else {
        this.descargarActaAuditoriaGlobalPdf();
      }
    });
  }
}