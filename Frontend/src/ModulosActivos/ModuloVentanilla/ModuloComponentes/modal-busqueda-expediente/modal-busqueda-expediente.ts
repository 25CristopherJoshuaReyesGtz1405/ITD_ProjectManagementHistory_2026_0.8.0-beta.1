import {
  Component,
  EventEmitter,
  inject,
  OnInit,
  OnDestroy,
  Output,
  ChangeDetectorRef,
  Input,
  HostListener,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, tap } from 'rxjs/operators';

import {
  Expediente,
  ArchivoDigital,
  AnaliticaTrayectoria,
  ResultadoBusquedaOcr,
  CATALOGO_CARRERAS_ITD,
  CatalogoCarrera,
} from './../../../../ModelosActivos/ModelosAplicacion.model';
import { ExpedienteService } from './../../../../ServiciosActivos/expediente.service';
import { DigitalizacionService } from './../../../../ServiciosActivos/digitalizacion.service';
import { ImpresionService } from './../../../../ServiciosActivos/impresion.service';
import { AuthService } from './../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { ModalPrestarFisico } from '../modal-prestar-fisico/modal-prestar-fisico';
import { ModalNuevoExpediente } from '../modal-nuevo-expediente/modal-nuevo-expediente';

@Component({
  selector: 'app-modal-busqueda-expediente',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalPrestarFisico, ModalNuevoExpediente],
  templateUrl: './modal-busqueda-expediente.html',
  styleUrls: ['./modal-busqueda-expediente.scss'],
  providers: [DatePipe],
})
export class ModalBusquedaExpediente implements OnInit, OnDestroy {

  @Input() expedienteInicial: Expediente | null = null;
  @Output() close = new EventEmitter<void>();

  private expedientesService = inject(ExpedienteService);
  private digitalizacionService = inject(DigitalizacionService);
  private impresionService = inject(ImpresionService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private sanitizer = inject(DomSanitizer);
  private cdr = inject(ChangeDetectorRef); // <-- Repintado determinista en puntos críticos

  // VISTAS DEL MODAL: 'buscar' -> 'visor' -> 'lector-pdf'
  vistaActual: 'buscar' | 'visor' | 'lector-pdf' = 'buscar';
  modoMotorBusqueda: 'PADRON' | 'OCR' = 'PADRON';

  // FILTROS Y TEMPORIZADOR DE 3 SEGUNDOS
  carreras: CatalogoCarrera[] = CATALOGO_CARRERAS_ITD;
  terminoBusqueda: string = '';
  idCarreraFiltro: number | null = null;
  esperandoTemporizador: boolean = false;
  buscando: boolean = false;

  // RESULTADOS
  resultadosExpedientes: Expediente[] = [];
  resultadosOcr: ResultadoBusquedaOcr['resultados'] = [];

  // ESTADO DEL VISOR 360°
  expedienteSeleccionado: Expediente | null = null;
  nombreTitularSeleccionado: string = '';
  curpTitularSeleccionado: string = '';
  documentosDigitalizados: ArchivoDigital[] = [];
  analiticaExpediente: AnaliticaTrayectoria | null = null;
  cargandoVisor: boolean = false;

  // ESTADO DEL LECTOR PDF CON MARCA DE AGUA ZERO-TRUST
  pdfSeguroUrl: SafeResourceUrl | null = null;
  private rawBlobUrl: string | null = null;
  documentoActivoNombre: string = '';
  cargandoPdf: boolean = false;

  // MODAL HIJO DE AUTO-PRÉSTAMO
  mostrarModalPrestamo: boolean = false;

  // MODAL HIJO DE COMPLETAR EXPEDIENTE
  mostrarModalCompletar: boolean = false;



  private buscadorSubject = new Subject<{
    termino: string;
    idCarrera: number | null;
    modo: 'PADRON' | 'OCR';
  }>();
  private subscripcion?: Subscription;

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    if (this.mostrarModalPrestamo || this.mostrarModalCompletar) return;
    if (this.vistaActual === 'lector-pdf') {
      this.volverAlVisorExpediente();
    } else if (this.vistaActual === 'visor' && !this.expedienteInicial) {
      this.volverABuscar();
    } else {
      this.cerrarModal();
    }
  }

  ngOnInit(): void {
    this.configurarMotorOmnisciente3Segundos();
    if (this.expedienteInicial) {
      this.seleccionarExpediente(this.expedienteInicial);
    }
  }

  ngOnDestroy(): void {
    if (this.subscripcion) {
      this.subscripcion.unsubscribe();
    }
    this.liberarMemoriaPdf();
  }

  // =========================================================
  // 1. MOTOR OMNISCIENTE CON TEMPORIZADOR DE 3 SEGUNDOS
  // =========================================================
  private configurarMotorOmnisciente3Segundos(): void {
    this.subscripcion = this.buscadorSubject
      .pipe(
        debounceTime(3000), // 3 segundos después de la última tecla
        distinctUntilChanged(
          (prev, curr) =>
            prev.termino === curr.termino &&
            prev.idCarrera === curr.idCarrera &&
            prev.modo === curr.modo,
        ),
        tap(() => {
          this.esperandoTemporizador = false;
          this.buscando = true;
          this.cdr.detectChanges();
        }),
        switchMap(({ termino, idCarrera, modo }) => {
          if (modo === 'OCR') {
            if (termino.length < 3) {
              this.buscando = false;
              this.cdr.detectChanges();
              return of({ modo: 'OCR' as const, data: [] });
            }
            return this.expedientesService.buscarEnContenidoPDF(termino).pipe(
              switchMap((res) => of({ modo: 'OCR' as const, data: res?.resultados || [] })),
              catchError(() => of({ modo: 'OCR' as const, data: [] })),
            );
          } else {
            return this.expedientesService
              .buscarExpedientes({
                termino: termino || undefined,
                id_carrera: idCarrera || undefined,
              })
              .pipe(
                switchMap((res) => of({ modo: 'PADRON' as const, data: res || [] })),
                catchError(() => of({ modo: 'PADRON' as const, data: [] })),
              );
          }
        }),
      )
      .subscribe((respuesta) => {
        this.buscando = false;
        if (respuesta.modo === 'OCR') {
          this.resultadosOcr = respuesta.data as ResultadoBusquedaOcr['resultados'];
          this.resultadosExpedientes = [];
        } else {
          this.resultadosExpedientes = respuesta.data as Expediente[];
          this.resultadosOcr = [];
        }
        this.cdr.detectChanges();
      });
  }

  cambiarModoBusqueda(nuevoModo: 'PADRON' | 'OCR'): void {
    if (this.modoMotorBusqueda === nuevoModo) return;
    this.modoMotorBusqueda = nuevoModo;
    this.limpiarResultados();
    if (this.terminoBusqueda.trim().length >= 2) {
      this.dispararTemporizadorBusqueda();
    }
    this.cdr.detectChanges();
  }

  alCambiarFiltros(): void {
    const limpio = this.terminoBusqueda.trim();

    // Si estamos en modo OCR, el backend exige mínimo 3 caracteres
    if (this.modoMotorBusqueda === 'OCR' && limpio.length < 3) {
      this.esperandoTemporizador = false;
      this.buscando = false;
      this.limpiarResultados();
      this.cdr.detectChanges();
      return;
    }

    if (this.modoMotorBusqueda === 'PADRON' && limpio.length < 2 && !this.idCarreraFiltro) {
      this.esperandoTemporizador = false;
      this.buscando = false;
      this.limpiarResultados();
      this.cdr.detectChanges();
      return;
    }

    this.dispararTemporizadorBusqueda();
  }

  private dispararTemporizadorBusqueda(): void {
    this.esperandoTemporizador = true;
    this.cdr.detectChanges();
    this.buscadorSubject.next({
      termino: this.terminoBusqueda.trim(),
      idCarrera: this.idCarreraFiltro,
      modo: this.modoMotorBusqueda,
    });
  }

  // Permite ejecutar la búsqueda al instante al presionar Enter o el botón "Buscar ahora"
  ejecutarBusquedaInmediata(): void {
    const limpio = this.terminoBusqueda.trim();
    if (this.modoMotorBusqueda === 'OCR' && limpio.length < 3) {
      this.notificaciones.mostrar(
        'info',
        'Búsqueda OCR',
        'Ingresa al menos 3 caracteres para buscar dentro de los PDFs.',
      );
      return;
    }
    if (this.modoMotorBusqueda === 'PADRON' && limpio.length < 2 && !this.idCarreraFiltro) {
      return;
    }

    this.esperandoTemporizador = false;
    this.buscando = true;
    this.limpiarResultados();
    this.cdr.detectChanges();

    if (this.modoMotorBusqueda === 'OCR') {
      this.expedientesService
        .buscarEnContenidoPDF(limpio)
        .pipe(
          catchError(() =>
            of({ terminoBuscado: limpio, coincidenciasEncontradas: 0, resultados: [] }),
          ),
        )
        .subscribe((res) => {
          this.resultadosOcr = res?.resultados || [];
          this.buscando = false;
          this.cdr.detectChanges();
        });
    } else {
      this.expedientesService
        .buscarExpedientes({
          termino: limpio || undefined,
          id_carrera: this.idCarreraFiltro || undefined,
        })
        .pipe(catchError(() => of([])))
        .subscribe((res) => {
          this.resultadosExpedientes = res || [];
          this.buscando = false;
          this.cdr.detectChanges();
        });
    }
  }

  limpiarResultados(): void {
    this.resultadosExpedientes = [];
    this.resultadosOcr = [];
  }

  // =========================================================
  // 2. SELECCIÓN Y APERTURA DEL VISOR 360° (SIN DOBLE CONSULTA)
  // =========================================================
  seleccionarExpediente(exp: Expediente): void {
    this.expedienteSeleccionado = exp;
    this.vistaActual = 'visor';
    this.cargandoVisor = true;
    this.documentosDigitalizados = [];
    this.analiticaExpediente = null;

    // Gracias al LEFT JOIN de PostgreSQL, la persona ya viene dentro de exp.persona
    if (exp.persona) {
      this.nombreTitularSeleccionado =
        `${exp.persona.nombre || ''} ${exp.persona.primerApellido || ''} ${exp.persona.segundoApellido || ''}`.trim();
      this.curpTitularSeleccionado = exp.persona.curp || 'SIN CURP';
    } else {
      this.nombreTitularSeleccionado = 'Titular Registrado';
      this.curpTitularSeleccionado = 'N/A';
    }

    this.cdr.detectChanges();

    // Consultamos en paralelo la Analítica de Trayectoria y la Lista de PDFs en Bóveda
    this.cargarDetallesProfundosExpediente(exp.numControl);
  }

  // Si el usuario hizo clic en una coincidencia del buscador OCR (ej. "22041186 - Juan Perez")
  seleccionarResultadoOcr(itemOcr: {
    alumno: string;
    documentoEncontrado: string;
    idArchivo: string;
  }): void {
    const numControlExtraido = itemOcr.alumno.split(' - ')[0]?.trim();
    if (!numControlExtraido) return;

    this.buscando = true;
    this.cdr.detectChanges();

    this.expedientesService.consultarPorNumControl(numControlExtraido).subscribe({
      next: (exp) => {
        this.buscando = false;
        if (exp) {
          this.seleccionarExpediente(exp);
        } else {
          this.cdr.detectChanges();
        }
      },
      error: () => {
        this.buscando = false;
        this.cdr.detectChanges();
      },
    });
  }

  private cargarDetallesProfundosExpediente(numControl: string): void {
    // 1. Radiografía Analítica (Salud Documental y Antigüedad)
    this.expedientesService
      .obtenerAnaliticaAlumno(numControl)
      .pipe(catchError(() => of(null)))
      .subscribe((analitica) => {
        this.analiticaExpediente = analitica;
        this.cdr.detectChanges();
      });

    // 2. Acervo Documental (Lista de PDFs digitalizados)
    this.digitalizacionService
      .listarDocumentosPorNumControl(numControl)
      .pipe(catchError(() => of(null)))
      .subscribe((acervo) => {
        this.documentosDigitalizados = acervo?.documentos || [];
        if (this.expedienteSeleccionado) {
          this.expedienteSeleccionado.archivos = this.documentosDigitalizados;
        }
        this.cargandoVisor = false;
        this.cdr.detectChanges();
      });
  }

  // =========================================================
  // 3. VISOR DE PDF CON MARCA DE AGUA DINÁMICA ZERO-TRUST
  // =========================================================
  verDocumentoConMarcaDeAgua(doc: ArchivoDigital): void {
    if (!this.expedienteSeleccionado || this.cargandoPdf) return;

    this.cargandoPdf = true;
    this.documentoActivoNombre = doc.nombreOriginal;
    this.cdr.detectChanges();

    this.notificaciones.mostrarLoading(
      'Inyectando Marca de Agua',
      `Sellando "${doc.nombreOriginal}" con tu firma forense en tiempo real...`,
    );

    this.expedientesService
      .obtenerPdfConMarcaDeAgua(this.expedienteSeleccionado.numControl, doc.idArchivo)
      .subscribe({
        next: (pdfBlob: Blob) => {
          this.cargandoPdf = false;
          this.notificaciones.ocultarLoading();

          this.liberarMemoriaPdf();
          const blobConTipo = new Blob([pdfBlob], { type: 'application/pdf' });
          this.rawBlobUrl = URL.createObjectURL(blobConTipo);
          this.pdfSeguroUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.rawBlobUrl);

          this.vistaActual = 'lector-pdf';
          this.cdr.detectChanges();
        },
        error: () => {
          this.cargandoPdf = false;
          this.notificaciones.ocultarLoading();
          this.cdr.detectChanges();
        },
      });
  }

  abrirPdfEnNuevaPestana(): void {
    if (this.rawBlobUrl) {
      window.open(this.rawBlobUrl, '_blank');
    }
  }

  volverAlVisorExpediente(): void {
    this.liberarMemoriaPdf();
    this.vistaActual = 'visor';
    this.cdr.detectChanges();
  }

  private liberarMemoriaPdf(): void {
    if (this.rawBlobUrl) {
      URL.revokeObjectURL(this.rawBlobUrl);
      this.rawBlobUrl = null;
    }
    this.pdfSeguroUrl = null;
  }

  // =========================================================
  // 4. IMPRESIÓN DE CARÁTULA QR Y CONEXIÓN CON AUTO-PRÉSTAMO
  // =========================================================
  imprimirCaratula(): void {
    if (!this.expedienteSeleccionado) return;

    const operador =
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto || 'Operador de Ventanilla';

    // Garantizamos estructura de ubicación para pdfMake incluso en expedientes recién creados en Fase 1
    const expedienteParaPdf: Expediente = {
      ...this.expedienteSeleccionado,
      folioDigital:
        this.expedienteSeleccionado.folioDigital || `FD-${this.expedienteSeleccionado.numControl}`,
      generacion: this.expedienteSeleccionado.generacion || 'EN REGISTRO',
      ubicacion: this.expedienteSeleccionado.ubicacion || {
        edificio: 'Archivo Central ITD',
        estante: 'Por Asignar',
        caja: 'C-RECEPCION',
        carpeta: `EXP-${this.expedienteSeleccionado.numControl}`,
        estadoConservacion: 'BUENO',
      },
    };

    this.impresionService.imprimirCaratulaExpediente(
      expedienteParaPdf  );
  }

  abrirModalPrestamo(): void {
    this.mostrarModalPrestamo = true;
    this.cdr.detectChanges();
  }

  cerrarModalPrestamo(): void {
    this.mostrarModalPrestamo = false;
    this.cdr.detectChanges();
  }

  manejarPrestamoExitoso(): void {
    this.mostrarModalPrestamo = false;
    if (this.expedienteSeleccionado) {
      this.cargarDetallesProfundosExpediente(this.expedienteSeleccionado.numControl);
    }
    this.cdr.detectChanges();
  }

  volverABuscar(): void {
    this.liberarMemoriaPdf();
    this.vistaActual = 'buscar';
    this.expedienteSeleccionado = null;
    this.cdr.detectChanges();
  }

  cerrarModal(): void {
    this.liberarMemoriaPdf();
    this.close.emit();
  }

  // =========================================================
  // 5. MODAL HIJO DE COMPLETAR EXPEDIENTE (Fase 1)
  // =========================================================

  abrirModalCompletarExpediente(): void {
    this.mostrarModalCompletar = true;
    this.cdr.detectChanges();
  }

  alCompletarExpedienteExitoso(): void {
    this.mostrarModalCompletar = false;
    if (this.expedienteSeleccionado) {
      // Recargamos la información fresca del expediente desde PostgreSQL
      this.expedientesService
        .consultarPorNumControl(this.expedienteSeleccionado.numControl)
        .subscribe((expFresco) => {
          if (expFresco) {
            this.seleccionarExpediente(expFresco);
          }
        });
    }
    this.cdr.detectChanges();
  }

  get expedienteRequiereCompletarse(): boolean {
    if (!this.expedienteSeleccionado) return false;

    const curp = this.expedienteSeleccionado.persona?.curp;

    const yaEstaCompletado = this.expedienteSeleccionado.folioDigital !== `FD-${this.expedienteSeleccionado.numControl}`;

    return !yaEstaCompletado;
  }
  // =========================================================
}
