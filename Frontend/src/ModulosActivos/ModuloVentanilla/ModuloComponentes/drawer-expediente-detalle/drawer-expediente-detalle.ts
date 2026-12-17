import {
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
  OnChanges,
  SimpleChanges,
  OnDestroy,
  ChangeDetectorRef,
  HostListener,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import {
  Expediente,
  ArchivoDigital,
  AnaliticaTrayectoria,
} from '../../../../ModelosActivos/ModelosAplicacion.model';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { DigitalizacionService } from '../../../../ServiciosActivos/digitalizacion.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

export type TabDrawerExpediente = 'RESUMEN' | 'BOVEDA' | 'AUDITORIA';
export type EstadoVisualDrawer = 'COMPLETADO' | 'FASE_1_HISTORICO' | 'BAJA_DEFINITIVA';

@Component({
  selector: 'app-drawer-expediente-detalle',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './drawer-expediente-detalle.html',
  styleUrl: './drawer-expediente-detalle.scss',
  providers: [DatePipe],
})
export class DrawerExpedienteDetalle implements OnChanges, OnDestroy {
  @Input() expediente: Expediente | null = null;
  @Input() isOpen: boolean = false;

  @Output() close = new EventEmitter<void>();
  @Output() solicitarPrestamo = new EventEmitter<Expediente>();
  @Output() completarExpediente = new EventEmitter<Expediente>();

  private expedientesService = inject(ExpedienteService);
  private digitalizacionService = inject(DigitalizacionService);
  private impresionService = inject(ImpresionService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private sanitizer = inject(DomSanitizer);
  private cdr = inject(ChangeDetectorRef);

  private readonly ordenTabs: TabDrawerExpediente[] = ['RESUMEN', 'BOVEDA', 'AUDITORIA'];

  // Vistas principales: 'ficha' (3 pestañas) | 'lector-pdf'
  vistaInterna: 'ficha' | 'lector-pdf' = 'ficha';
  tabActiva: TabDrawerExpediente = 'RESUMEN';
  direccionTab: 'adelante' | 'atras' = 'adelante';

  cargandoDetalles: boolean = false;
  campoCopiado: string = '';
  eventoExpandidoId: string | null = null;

  // Datos enriquecidos desde PostgreSQL
  documentosDigitalizados: ArchivoDigital[] = [];
  analiticaExpediente: AnaliticaTrayectoria | null = null;
  historialForense: any[] = [];

  // Estado del Lector PDF Zero-Trust
  cargandoPdf: boolean = false;
  documentoActivoNombre: string = '';
  pdfSeguroUrl: SafeResourceUrl | null = null;
  private rawBlobUrl: string | null = null;
  private timerCopiado?: ReturnType<typeof setTimeout>;

  @HostListener('window:keydown.escape')
  alPresionarEscape(): void {
    if (!this.isOpen) return;
    if (this.vistaInterna === 'lector-pdf') {
      this.volverAFicha();
    } else {
      this.cerrarDrawer();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['expediente'] || changes['isOpen']) && this.isOpen && this.expediente) {
      this.vistaInterna = 'ficha';
      this.tabActiva = 'RESUMEN';
      this.direccionTab = 'adelante';
      this.eventoExpandidoId = null;
      this.liberarMemoriaPdf();
      this.cargarRadiografiaYDocumentos(this.expediente.numControl);
    }
  }

  ngOnDestroy(): void {
    if (this.timerCopiado) clearTimeout(this.timerCopiado);
    this.liberarMemoriaPdf();
  }

  // =========================================================
  // IDENTIDAD Y SEMÁFORO DE 3 ESTADOS (HOMOLOGADO CON CARD)
  // =========================================================
  get nombreCompleto(): string {
    const p = this.expediente?.persona;
    if (!p) return 'Titular Registrado';
    const partes = [p.nombre, p.primerApellido, p.segundoApellido]
      .map((val) => (val || '').trim())
      .filter((val) => val.length > 0 && val.toUpperCase() !== 'N/A');
    return partes.join(' ') || 'Titular Registrado';
  }

  get iniciales(): string {
    const p = this.expediente?.persona;
    const n = p?.nombre?.trim()?.charAt(0) || 'E';
    const apValido =
      p?.primerApellido && p.primerApellido.toUpperCase() !== 'N/A'
        ? p.primerApellido.trim().charAt(0)
        : p?.nombre?.trim()?.charAt(1) || 'X';
    return `${n}${apValido}`.toUpperCase();
  }

  get esBajaDefinitiva(): boolean {
    const est = this.expediente?.estatus;
    const texto = typeof est === 'object' ? est?.nombre : est;
    return String(texto || '').toUpperCase().includes('BAJA');
  }

  get esCurpProvisional(): boolean {
    const persona: any = this.expediente?.persona;
    const curp = (persona?.curp || '').trim().toUpperCase();
    if (!curp) return true;
    if (persona?.origenIdentidad === 'HISTORICO_SIN_CURP') return true;
    return curp.substring(6, 13) === '0101HDG';
  }

  get estadoVisual(): EstadoVisualDrawer {
    if (this.esBajaDefinitiva) return 'BAJA_DEFINITIVA';
    if (this.esCurpProvisional) return 'FASE_1_HISTORICO';
    return 'COMPLETADO';
  }

  get etiquetaEstadoVisual(): string {
    switch (this.estadoVisual) {
      case 'BAJA_DEFINITIVA':
        return 'Baja Definitiva';
      case 'FASE_1_HISTORICO':
        return 'Fase 1 / Histórico';
      default:
        return 'Expediente Completado';
    }
  }

  get documentoAlternoPersona(): string {
    const persona: any = this.expediente?.persona;
    return (persona?.documentoAlterno || '').trim();
  }

  cambiarTab(nuevaTab: TabDrawerExpediente): void {
    if (this.tabActiva === nuevaTab) return;
    const idxActual = this.ordenTabs.indexOf(this.tabActiva);
    const idxDestino = this.ordenTabs.indexOf(nuevaTab);
    this.direccionTab = idxDestino >= idxActual ? 'adelante' : 'atras';
    this.tabActiva = nuevaTab;
    this.cdr.detectChanges();
  }

  copiarDato(valor: string | undefined | null, etiqueta: string): void {
    const limpio = String(valor || '').trim();
    if (!limpio) return;
    void copiarTextoCompatibleHttp(limpio);
    this.campoCopiado = etiqueta;
    this.notificaciones.mostrar('info', 'Dato Copiado', `${etiqueta} copiado al portapapeles.`);
    this.cdr.detectChanges();

    if (this.timerCopiado) clearTimeout(this.timerCopiado);
    this.timerCopiado = setTimeout(() => {
      this.campoCopiado = '';
      this.cdr.detectChanges();
    }, 1800);
  }

  toggleDetalleEvento(idEvento: string): void {
    this.eventoExpandidoId = this.eventoExpandidoId === idEvento ? null : idEvento;
    this.cdr.detectChanges();
  }

  obtenerClavesDetalleEvento(evento: any): Array<{ clave: string; valor: string }> {
    const fuente = evento?.detalles?.despues || evento?.detalles || null;
    if (!fuente || typeof fuente !== 'object') return [];
    return Object.entries(fuente)
      .filter(([, val]) => val !== null && val !== undefined && typeof val !== 'object')
      .slice(0, 6)
      .map(([clave, val]) => ({
        clave: clave.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim(),
        valor: String(val),
      }));
  }

  // =========================================================
  // 1. CARGA PARALELA DE ANALÍTICA, BÓVEDA Y AUDITORÍA
  // =========================================================
  private cargarRadiografiaYDocumentos(numControl: string): void {
    this.cargandoDetalles = true;
    this.documentosDigitalizados = [];
    this.analiticaExpediente = null;
    this.historialForense = [];
    this.cdr.detectChanges();

    forkJoin({
      analitica: this.expedientesService
        .obtenerAnaliticaAlumno(numControl)
        .pipe(catchError(() => of(null))),
      acervo: this.digitalizacionService
        .listarDocumentosPorNumControl(numControl)
        .pipe(catchError(() => of(null))),
      auditoriaObj: this.expedientesService
        .obtenerHistorialForense(numControl)
        .pipe(catchError(() => of(null))),
    }).subscribe(({ analitica, acervo, auditoriaObj }) => {
      this.analiticaExpediente = analitica;
      this.documentosDigitalizados = acervo?.documentos || [];
      this.historialForense = Array.isArray(auditoriaObj)
        ? auditoriaObj
        : auditoriaObj?.lineaDeTiempo || auditoriaObj?.data?.lineaDeTiempo || [];

      this.cargandoDetalles = false;
      this.cdr.detectChanges();
    });
  }

  // =========================================================
  // 2. MOTOR VISUAL PARA LA LÍNEA DE TIEMPO FORENSE
  // =========================================================
  getIconoEventoForense(accion: string): { icon: string; bg: string; color: string } {
    const acc = (accion || '').toUpperCase();

    if (acc.includes('CREAD') || acc.includes('APERTURA') || acc.includes('INICIALIZ')) {
      return { icon: 'bi-stars', bg: 'bg-green-light', color: 'text-success' };
    }
    if (acc.includes('MODIFIC') || acc.includes('ACTUALIZ') || acc.includes('EVOLUCION')) {
      return { icon: 'bi-pencil-square', bg: 'bg-gold-light', color: 'text-warning' };
    }
    if (
      acc.includes('DIGITALIZ') ||
      acc.includes('PDF') ||
      acc.includes('MARCA') ||
      acc.includes('BOVEDA')
    ) {
      return { icon: 'bi-cloud-arrow-up-fill', bg: 'bg-blue-light', color: 'text-blue' };
    }
    if (acc.includes('PRESTAMO') || acc.includes('CUSTODIA') || acc.includes('OTP')) {
      return { icon: 'bi-journal-arrow-up', bg: 'bg-guinda-light', color: 'text-guinda' };
    }
    if (acc.includes('DEVOLUCION') || acc.includes('CHECK-IN')) {
      return { icon: 'bi-box-arrow-in-left', bg: 'bg-teal-light', color: 'text-teal' };
    }

    return { icon: 'bi-shield-check', bg: 'bg-gray-light', color: 'text-secondary' };
  }

  // =========================================================
  // 3. LECTOR DE PDF CON MARCA DE AGUA DENTRO DEL DRAWER
  // =========================================================
  abrirPdfConMarcaDeAgua(doc: ArchivoDigital): void {
    if (!this.expediente || this.cargandoPdf) return;

    this.cargandoPdf = true;
    this.documentoActivoNombre = doc.nombreOriginal;
    this.cdr.detectChanges();

    this.notificaciones.mostrarLoading(
      'Sellando Documento',
      `Inyectando marca de agua forense en "${doc.nombreOriginal}"...`,
    );

    this.expedientesService
      .obtenerPdfConMarcaDeAgua(this.expediente.numControl, doc.idArchivo)
      .subscribe({
        next: (pdfBlob: Blob) => {
          this.cargandoPdf = false;
          this.notificaciones.ocultarLoading();

          this.liberarMemoriaPdf();
          const blobConTipo = new Blob([pdfBlob], { type: 'application/pdf' });
          this.rawBlobUrl = URL.createObjectURL(blobConTipo);
          this.pdfSeguroUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.rawBlobUrl);

          this.vistaInterna = 'lector-pdf';
          this.cdr.detectChanges();
        },
        error: () => {
          this.cargandoPdf = false;
          this.notificaciones.ocultarLoading();
          this.cdr.detectChanges();
        },
      });
  }

  abrirEnNuevaPestana(): void {
    if (this.rawBlobUrl) {
      window.open(this.rawBlobUrl, '_blank');
    }
  }

  volverAFicha(): void {
    this.liberarMemoriaPdf();
    this.vistaInterna = 'ficha';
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
  // 4. ACCIONES OPERATIVAS DEL PIE DEL DRAWER
  // =========================================================
  imprimirCaratulaQr(): void {
    if (!this.expediente) return;

    const expParaPdf: Expediente = {
      ...this.expediente,
      folioDigital: this.expediente.folioDigital || `FD-${this.expediente.numControl}`,
      generacion: this.expediente.generacion || 'EN REGISTRO',
      ubicacion: this.expediente.ubicacion || {
        edificio: 'Archivo Central ITD',
        estante: 'E-01',
        caja: 'C-RECEPCION',
        carpeta: `EXP-${this.expediente.numControl}`,
        estadoConservacion: 'BUENO',
      },
    };

    this.impresionService.imprimirCaratulaExpediente(expParaPdf);
  }

  dispararCompletarExpediente(): void {
    if (this.expediente) {
      this.completarExpediente.emit(this.expediente);
    }
  }

  dispararPrestamoFisico(): void {
    if (this.expediente) {
      this.solicitarPrestamo.emit(this.expediente);
    }
  }

  cerrarDrawer(): void {
    this.liberarMemoriaPdf();
    this.close.emit();
  }
}