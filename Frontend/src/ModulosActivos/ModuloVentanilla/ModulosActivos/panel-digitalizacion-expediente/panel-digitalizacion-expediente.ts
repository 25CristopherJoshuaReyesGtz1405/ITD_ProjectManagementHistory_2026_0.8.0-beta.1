import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectorRef,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, tap } from 'rxjs/operators';

import { TarjetaStadistic } from '../../ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';

import { DigitalizacionService } from '../../../../ServiciosActivos/digitalizacion.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import {
  Expediente,
  ArchivoDigital,
  CATALOGO_TIPOS_ARCHIVO_ITD,
} from '../../../../ModelosActivos/ModelosAplicacion.model';

import {
  ResultadoOcrPreviewPdf,
  TextoOcrArchivoBoveda,
} from '../../../../ServiciosActivos/digitalizacion.service';

import {
  ComponenteConCambiosPendientes,
  protegerRecargaVentana,
} from '../../../../ConfiguracionesActivas/GuardiaActivo/cambios-sin-guardar.guard';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

export interface PaginaEscaneadaItem {
  idPagina: string;
  numeroPagina: number;
  originalDataUrl: string;
  procesadaDataUrl: string;
  filtroAplicado: 'MAGICO' | 'BN_OCR' | 'ORIGINAL';
  rotacionGrados: number;
  ancho: number;
  alto: number;
}

export interface JobBullMqItem {
  jobId: string;
  numControl: string;
  nombreArchivo: string;
  tipoDocumento: string;
  fechaEnvio: Date;
  estado: 'ENCOLADO_BULLMQ' | 'COMPLETADO_BOVEDA' | 'ERROR';
  caracteresOcr?: number;
}

@Component({
  selector: 'app-panel-digitalizacion-expediente',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    DrawerExpedienteDetalle,
  ],
  templateUrl: './panel-digitalizacion-expediente.html',
  styleUrl: './panel-digitalizacion-expediente.scss',
  providers: [DatePipe],
})
export class PanelDigitalizacionExpediente
  implements OnInit, OnDestroy, ComponenteConCambiosPendientes
{
  private digitalizacionService = inject(DigitalizacionService);
  private expedienteService = inject(ExpedienteService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  // Escaneo automático OCR al subir PDF + Inspector OCR de Bóveda
  public escaneandoOcrPdf: boolean = false;
  public resultadoOcrPdf: ResultadoOcrPreviewPdf | null = null;
  public mostrarTextoOcrExpandido: boolean = true;
  public copiadoTextoOcr: boolean = false;

  public cargandoInspectorOcrBoveda: boolean = false;
  public documentoOcrBovedaActivo: TextoOcrArchivoBoveda | null = null;

  @ViewChild('videoCamara') videoCamaraRef?: ElementRef<HTMLVideoElement>;

  public today: Date = new Date();
  public tiposDocumento = CATALOGO_TIPOS_ARCHIVO_ITD;

  // Layout adaptativo y pestañas de columna derecha
  public modoEnfoqueAncho: boolean = false;
  public tabMonitorDerecho: 'BOVEDA' | 'BULLMQ' = 'BOVEDA';

  // 1. Selección de Expediente con Temporizador de 3 Segundos
  public terminoBusqueda: string = '';
  public esperandoTemporizador3s: boolean = false;
  public buscandoExpediente: boolean = false;
  public sugerenciasExpedientes: Expediente[] = [];
  public expedienteActivo: Expediente | null = null;
  private buscador$ = new Subject<string>();
  private buscadorSub?: Subscription;
  private timeoutsActivos: ReturnType<typeof setTimeout>[] = [];

  // 2. Acervo Digital del Expediente Seleccionado
  public documentosExpediente: ArchivoDigital[] = [];
  public cargandoBoveda: boolean = false;
  public mostrarDrawer360: boolean = false;

  // 3. Configuración del Documento a Digitalizar
  public modoCaptura: 'ESCANER_CAMARA' | 'ARCHIVO_PDF' = 'ESCANER_CAMARA';
  public idTipoArchivoSeleccionado: number = 1;
  public observacionesCaptura: string = '';

  // 4. Modo A: Subida Directa de PDF
  public archivoPdfDirecto: File | null = null;
  public arrastrandoArchivo: boolean = false;

  // 5. Modo B: Escáner Inteligente Estilo Adobe Scan (Cámara Web / Fotos Celular)
  public camaraActiva: boolean = false;
  public filtroGlobalEscaneo: 'MAGICO' | 'BN_OCR' | 'ORIGINAL' = 'MAGICO';
  public paginasEscaneadas: PaginaEscaneadaItem[] = [];
  public paginaActivaIndex: number = 0;
  public procesandoImagenCanvas: boolean = false;
  private mediaStream: MediaStream | null = null;

  // 6. Envío a BullMQ y Telemetría de Trabajos (202 Accepted)
  public enviandoABullMq: boolean = false;
  public colaTrabajosBullMq: JobBullMqItem[] = [];

  public errorOcrPdf: string | null = null;

  constructor() {
    protegerRecargaVentana(() => this.tieneCambiosSinGuardar());
  }

  tieneCambiosSinGuardar(): boolean {
    return (
      this.enviandoABullMq ||
      this.paginasEscaneadas.length > 0 ||
      this.archivoPdfDirecto !== null ||
      this.observacionesCaptura.trim().length > 0
    );
  }

  obtenerMensajeCambiosPendientes(): string {
    if (this.enviandoABullMq) {
      return 'Hay un documento enviándose a la cola BullMQ en este momento. Salir ahora puede interrumpir la carga.';
    }
    if (this.paginasEscaneadas.length > 0) {
      return `Tienes ${this.paginasEscaneadas.length} página(s) escaneada(s) sin enviar a la Bóveda Digital.`;
    }
    if (this.archivoPdfDirecto) {
      return `El PDF "${this.archivoPdfDirecto.name}" aún no se ha enviado a digitalización.`;
    }
    return 'Tienes observaciones de captura sin enviar en esta estación.';
  }

  ngOnInit(): void {
    this.configurarBuscador3Segundos();
  }

  ngOnDestroy(): void {
    this.detenerCamaraWeb();
    this.buscadorSub?.unsubscribe();
    this.timeoutsActivos.forEach((t) => clearTimeout(t));
    this.timeoutsActivos = [];
  }

  private programarTimeout(fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      this.timeoutsActivos = this.timeoutsActivos.filter((t) => t !== id);
      fn();
    }, ms);
    this.timeoutsActivos.push(id);
  }

  // =========================================================
  // GETTERS DE EXPERIENCIA DE USUARIO Y STEPPER VISUAL
  // =========================================================
  get fechaFormateadaEs(): string {
    const texto = new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    }).format(this.today);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  get nombreTitularActivo(): string {
    const p = this.expedienteActivo?.persona;
    if (!p) return 'Seleccione un expediente';
    const partes = [p.nombre, p.primerApellido, p.segundoApellido]
      .map((v) => (v || '').trim())
      .filter((v) => v && v.toUpperCase() !== 'N/A');
    return partes.join(' ') || 'Titular Registrado';
  }

  get hayMaterialEnMesa(): boolean {
    return this.modoCaptura === 'ESCANER_CAMARA'
      ? this.paginasEscaneadas.length > 0
      : this.archivoPdfDirecto !== null;
  }

  get pasoActualFlujo(): 1 | 2 | 3 {
    if (!this.expedienteActivo) return 1;
    if (!this.hayMaterialEnMesa) return 2;
    return 3;
  }

  get trabajosActivosBullMqCount(): number {
    return this.colaTrabajosBullMq.filter((j) => j.estado === 'ENCOLADO_BULLMQ').length;
  }

  get pesoArchivoPdfFormateado(): string {
    if (!this.archivoPdfDirecto) return '';
    const bytes = this.archivoPdfDirecto.size;
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  toggleModoEnfoqueAncho(): void {
    this.modoEnfoqueAncho = !this.modoEnfoqueAncho;
    this.cdr.detectChanges();
  }

  cambiarTabMonitorDerecho(tab: 'BOVEDA' | 'BULLMQ'): void {
    if (this.tabMonitorDerecho === tab) return;
    this.tabMonitorDerecho = tab;
    this.cdr.detectChanges();
  }

  enfocarDesdeKpi(zona: 'BOVEDA' | 'MESA' | 'BULLMQ' | 'PDF'): void {
    if (zona === 'BOVEDA') {
      this.modoEnfoqueAncho = false;
      this.tabMonitorDerecho = 'BOVEDA';
      if (this.expedienteActivo && this.documentosExpediente.length > 0) {
        this.mostrarDrawer360 = true;
      }
    } else if (zona === 'MESA') {
      this.cambiarModoCaptura('ESCANER_CAMARA');
    } else if (zona === 'BULLMQ') {
      this.modoEnfoqueAncho = false;
      this.tabMonitorDerecho = 'BULLMQ';
    } else if (zona === 'PDF') {
      this.cambiarModoCaptura('ARCHIVO_PDF');
    }
    this.cdr.detectChanges();
  }

  // =========================================================
  // 1. BUSCADOR DE EXPEDIENTE DESTINO (3 SEGUNDOS + ENTER)
  // =========================================================
  private configurarBuscador3Segundos(): void {
    this.buscadorSub = this.buscador$
      .pipe(
        debounceTime(3000),
        distinctUntilChanged(),
        tap(() => {
          this.esperandoTemporizador3s = false;
          this.buscandoExpediente = true;
          this.cdr.detectChanges();
        }),
        switchMap((termino) =>
          this.expedienteService.buscarExpedientes({ termino }).pipe(catchError(() => of([]))),
        ),
      )
      .subscribe((resultados) => {
        this.sugerenciasExpedientes = (resultados || []).slice(0, 8);
        this.buscandoExpediente = false;
        this.cdr.detectChanges();
      });
  }

  alEscribirBusqueda(): void {
    const limpio = this.terminoBusqueda.trim();
    if (limpio.length < 2) {
      this.esperandoTemporizador3s = false;
      this.sugerenciasExpedientes = [];
      this.cdr.detectChanges();
      return;
    }
    this.esperandoTemporizador3s = true;
    this.cdr.detectChanges();
    this.buscador$.next(limpio);
  }

  forzarBusquedaInmediata(): void {
    const limpio = this.terminoBusqueda.trim();
    if (limpio.length < 2) return;
    this.esperandoTemporizador3s = false;
    this.buscandoExpediente = true;
    this.cdr.detectChanges();

    this.expedienteService
      .buscarExpedientes({ termino: limpio })
      .pipe(catchError(() => of([])))
      .subscribe((resultados) => {
        this.sugerenciasExpedientes = (resultados || []).slice(0, 8);
        this.buscandoExpediente = false;
        this.cdr.detectChanges();
      });
  }

  limpiarBusqueda(): void {
    this.terminoBusqueda = '';
    this.esperandoTemporizador3s = false;
    this.sugerenciasExpedientes = [];
    this.cdr.detectChanges();
  }

  seleccionarExpedienteDestino(exp: Expediente, mostrarToast: boolean = true): void {
    this.expedienteActivo = exp;
    this.sugerenciasExpedientes = [];
    this.terminoBusqueda = '';
    this.esperandoTemporizador3s = false;
    this.tabMonitorDerecho = 'BOVEDA';
    this.cargarDocumentosDelExpediente(exp.numControl);

    if (mostrarToast) {
      this.notificaciones.mostrar(
        'info',
        'Expediente Vinculado',
        `Mesa de digitalización conectada a la matrícula ${exp.numControl}.`,
      );
    }
    this.cdr.detectChanges();
  }

  desvincularExpediente(): void {
    this.expedienteActivo = null;
    this.documentosExpediente = [];
    this.cdr.detectChanges();
  }

  cargarDocumentosDelExpediente(numControl: string): void {
    this.cargandoBoveda = true;
    this.cdr.detectChanges();

    this.digitalizacionService
      .listarDocumentosPorNumControl(numControl)
      .pipe(catchError(() => of(null)))
      .subscribe((acervo) => {
        this.documentosExpediente = acervo?.documentos || [];
        this.cargandoBoveda = false;
        this.cdr.detectChanges();
      });
  }

  // =========================================================
  // 2. MOTOR DE ESCÁNER INTELIGENTE TIPO "ADOBE SCAN"
  // =========================================================
  cambiarModoCaptura(modo: 'ESCANER_CAMARA' | 'ARCHIVO_PDF'): void {
    if (this.modoCaptura === modo) return;
    this.modoCaptura = modo;
    if (modo === 'ARCHIVO_PDF') {
      this.detenerCamaraWeb();
    }
    this.cdr.detectChanges();
  }

  async iniciarCamaraWeb(): Promise<void> {
    try {
      this.detenerCamaraWeb();
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      this.camaraActiva = true;
      this.cdr.detectChanges();

      this.programarTimeout(() => {
        if (this.videoCamaraRef?.nativeElement && this.mediaStream) {
          this.videoCamaraRef.nativeElement.srcObject = this.mediaStream;
          this.videoCamaraRef.nativeElement.play();
        }
      }, 100);
    } catch {
      this.notificaciones.mostrar(
        'info',
        'Cámara Directa No Detectada',
        'Puedes usar el botón "Tomar / Subir Foto" para escanear tus hojas desde celular o galería.',
      );
    }
  }

  detenerCamaraWeb(): void {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    this.camaraActiva = false;
    this.cdr.detectChanges();
  }

  capturarFotoDesdeVisorWeb(): void {
    const video = this.videoCamaraRef?.nativeElement;
    if (!video || !this.camaraActiva) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const baseDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    this.agregarHojaAlEscaner(baseDataUrl);
  }

  alSeleccionarFotosCelular(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    Array.from(input.files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          this.agregarHojaAlEscaner(reader.result);
        }
      };
      reader.readAsDataURL(file);
    });

    input.value = '';
  }

  private async agregarHojaAlEscaner(originalDataUrl: string): Promise<void> {
    this.procesandoImagenCanvas = true;
    this.cdr.detectChanges();

    const resultado = await this.procesarImagenConFiltroAdobeScan(
      originalDataUrl,
      this.filtroGlobalEscaneo,
      0,
    );

    const nuevaPagina: PaginaEscaneadaItem = {
      idPagina: `PAG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      numeroPagina: this.paginasEscaneadas.length + 1,
      originalDataUrl,
      procesadaDataUrl: resultado.dataUrl,
      filtroAplicado: this.filtroGlobalEscaneo,
      rotacionGrados: 0,
      ancho: resultado.ancho,
      alto: resultado.alto,
    };

    this.paginasEscaneadas.push(nuevaPagina);
    this.paginaActivaIndex = this.paginasEscaneadas.length - 1;
    this.procesandoImagenCanvas = false;
    this.cdr.detectChanges();
  }

  get paginaEscaneadaActiva(): PaginaEscaneadaItem | null {
    return this.paginasEscaneadas[this.paginaActivaIndex] || null;
  }

  async aplicarFiltroAPaginaActiva(filtro: 'MAGICO' | 'BN_OCR' | 'ORIGINAL'): Promise<void> {
    this.filtroGlobalEscaneo = filtro;
    const activa = this.paginaEscaneadaActiva;
    if (!activa) return;

    this.procesandoImagenCanvas = true;
    this.cdr.detectChanges();

    const res = await this.procesarImagenConFiltroAdobeScan(
      activa.originalDataUrl,
      filtro,
      activa.rotacionGrados,
    );

    activa.filtroAplicado = filtro;
    activa.procesadaDataUrl = res.dataUrl;
    activa.ancho = res.ancho;
    activa.alto = res.alto;
    this.procesandoImagenCanvas = false;
    this.cdr.detectChanges();
  }

  async rotarPaginaActiva90Grados(): Promise<void> {
    const activa = this.paginaEscaneadaActiva;
    if (!activa) return;

    activa.rotacionGrados = (activa.rotacionGrados + 90) % 360;
    this.procesandoImagenCanvas = true;
    this.cdr.detectChanges();

    const res = await this.procesarImagenConFiltroAdobeScan(
      activa.originalDataUrl,
      activa.filtroAplicado,
      activa.rotacionGrados,
    );

    activa.procesadaDataUrl = res.dataUrl;
    activa.ancho = res.ancho;
    activa.alto = res.alto;
    this.procesandoImagenCanvas = false;
    this.cdr.detectChanges();
  }

  moverPaginaEscaneada(index: number, delta: -1 | 1, event?: Event): void {
    event?.stopPropagation();
    const destino = index + delta;
    if (destino < 0 || destino >= this.paginasEscaneadas.length) return;

    const copia = [...this.paginasEscaneadas];
    [copia[index], copia[destino]] = [copia[destino], copia[index]];
    copia.forEach((p, idx) => (p.numeroPagina = idx + 1));

    this.paginasEscaneadas = copia;
    this.paginaActivaIndex = destino;
    this.cdr.detectChanges();
  }

  eliminarPaginaEscaneada(index: number, event?: Event): void {
    event?.stopPropagation();
    this.paginasEscaneadas.splice(index, 1);
    this.paginasEscaneadas.forEach((p, idx) => (p.numeroPagina = idx + 1));
    if (this.paginaActivaIndex >= this.paginasEscaneadas.length) {
      this.paginaActivaIndex = Math.max(0, this.paginasEscaneadas.length - 1);
    }
    this.cdr.detectChanges();
  }

  limpiarMesaEscaneo(): void {
    this.paginasEscaneadas = [];
    this.paginaActivaIndex = 0;
    this.archivoPdfDirecto = null;
    this.resultadoOcrPdf = null;
    this.errorOcrPdf = null;
    this.cdr.detectChanges();
  }

  private procesarImagenConFiltroAdobeScan(
    srcDataUrl: string,
    filtro: 'MAGICO' | 'BN_OCR' | 'ORIGINAL',
    rotacionGrados: number,
  ): Promise<{ dataUrl: string; ancho: number; alto: number }> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1650;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }

        const rotar90o270 = rotacionGrados === 90 || rotacionGrados === 270;
        const canvas = document.createElement('canvas');
        canvas.width = rotar90o270 ? h : w;
        canvas.height = rotar90o270 ? w : h;

        const ctx = canvas.getContext('2d')!;
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotacionGrados * Math.PI) / 180);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();

        if (filtro !== 'ORIGINAL') {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;

          for (let i = 0; i < d.length; i += 4) {
            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;

            if (filtro === 'BN_OCR') {
              const val = lum > 152 ? 255 : lum < 95 ? 0 : Math.round(((lum - 95) / 57) * 255);
              d[i] = val;
              d[i + 1] = val;
              d[i + 2] = val;
            } else if (filtro === 'MAGICO') {
              if (lum > 175) {
                d[i] = 255;
                d[i + 1] = 255;
                d[i + 2] = 255;
              } else {
                const factorContraste = 1.28;
                d[i] = Math.min(255, Math.max(0, (r - 128) * factorContraste + 128));
                d[i + 1] = Math.min(255, Math.max(0, (g - 128) * factorContraste + 128));
                d[i + 2] = Math.min(255, Math.max(0, (b - 128) * factorContraste + 128));
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }

        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.88),
          ancho: canvas.width,
          alto: canvas.height,
        });
      };
      img.src = srcDataUrl;
    });
  }

  private ensamblarPaginasEnArchivoPdf(
    paginas: PaginaEscaneadaItem[],
    nombreArchivo: string,
  ): File {
    const encoder = new TextEncoder();
    const offsetsObjetos: number[] = [];
    let longitudActual = 0;
    const partesBinarias: Uint8Array<ArrayBuffer>[] = [];

    const escribirBytes = (bytes: Uint8Array<ArrayBuffer>) => {
      partesBinarias.push(bytes);
      longitudActual += bytes.length;
    };

    const escribirTexto = (txt: string) => {
      const bytes = encoder.encode(txt);
      partesBinarias.push(bytes);
      longitudActual += bytes.length;
    };

    escribirTexto('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    const numPaginas = paginas.length;
    const idsPaginas: number[] = [];
    for (let i = 0; i < numPaginas; i++) {
      idsPaginas.push(3 + i * 3);
    }

    offsetsObjetos[1] = longitudActual;
    escribirTexto(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);

    offsetsObjetos[2] = longitudActual;
    const kidsRef = idsPaginas.map((id) => `${id} 0 R`).join(' ');
    escribirTexto(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRef} ] /Count ${numPaginas} >>\nendobj\n`);

    for (let i = 0; i < numPaginas; i++) {
      const pag = paginas[i];
      const pageObjId = 3 + i * 3;
      const contentObjId = pageObjId + 1;
      const imgObjId = pageObjId + 2;

      const base64Jpeg = pag.procesadaDataUrl.split(',')[1];
      const binStr = atob(base64Jpeg);
      const jpegBytes = new Uint8Array(binStr.length);
      for (let j = 0; j < binStr.length; j++) {
        jpegBytes[j] = binStr.charCodeAt(j);
      }

      const pageW = 595;
      const pageH = 842;

      offsetsObjetos[pageObjId] = longitudActual;
      escribirTexto(
        `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im${i} ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
      );

      const comandoDibujo = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im${i} Do\nQ\n`;
      offsetsObjetos[contentObjId] = longitudActual;
      escribirTexto(
        `${contentObjId} 0 obj\n<< /Length ${comandoDibujo.length} >>\nstream\n${comandoDibujo}endstream\nendobj\n`,
      );

      offsetsObjetos[imgObjId] = longitudActual;
      escribirTexto(
        `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pag.ancho} /Height ${pag.alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
      );
      escribirBytes(jpegBytes);
      escribirTexto(`\nendstream\nendobj\n`);
    }

    const totalObjetos = 2 + numPaginas * 3 + 1;
    const startXref = longitudActual;
    escribirTexto(`xref\n0 ${totalObjetos}\n0000000000 65535 f \n`);
    for (let id = 1; id < totalObjetos; id++) {
      const offsetPad = String(offsetsObjetos[id]).padStart(10, '0');
      escribirTexto(`${offsetPad} 00000 n \n`);
    }
    escribirTexto(
      `trailer\n<< /Size ${totalObjetos} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF`,
    );

    const blobPdf = new Blob(partesBinarias, { type: 'application/pdf' });
    return new File([blobPdf], nombreArchivo, { type: 'application/pdf' });
  }

  // =========================================================
  // 3. MODO ARCHIVO PDF DIRECTO (DRAG & DROP)
  // =========================================================
  alSeleccionarPdfDirecto(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.validarYAsignarPdf(input.files[0]);
      input.value = '';
    }
  }

  alSoltarArchivo(event: DragEvent): void {
    event.preventDefault();
    this.arrastrandoArchivo = false;
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.validarYAsignarPdf(event.dataTransfer.files[0]);
    }
  }

  quitarPdfDirecto(): void {
    this.archivoPdfDirecto = null;
    this.errorOcrPdf = null;
    this.cdr.detectChanges();
  }

  private validarYAsignarPdf(file: File): void {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      this.notificaciones.mostrar(
        'error',
        'Formato Inválido',
        'El escudo forense solo admite archivos en formato PDF.',
      );
      return;
    }
    this.archivoPdfDirecto = file;
    this.cdr.detectChanges();
  }

  // =========================================================
  // 4. ENVÍO AL ENDPOINT POST /digitalizar (COLA BULLMQ 202)
  // =========================================================
  get listoParaDigitalizar(): boolean {
    if (!this.expedienteActivo || this.enviandoABullMq) return false;
    return this.hayMaterialEnMesa;
  }

  ejecutarDigitalizacionEnBullMq(): void {
    if (!this.expedienteActivo || !this.listoParaDigitalizar) return;

    this.enviandoABullMq = true;
    this.cdr.detectChanges();

    const tipoDocObj = this.tiposDocumento.find(
      (t) => Number(t.idTipoArchivo) === Number(this.idTipoArchivoSeleccionado),
    );
    const etiquetaDoc = (tipoDocObj?.nombre || 'DOCUMENTO').replace(/\s+/g, '_').toUpperCase();

    let archivoFinalPdf: File;
    if (this.modoCaptura === 'ESCANER_CAMARA') {
      const nombreGenerado = `SCAN_${this.expedienteActivo.numControl}_${etiquetaDoc}_${Date.now()}.pdf`;
      archivoFinalPdf = this.ensamblarPaginasEnArchivoPdf(this.paginasEscaneadas, nombreGenerado);
    } else {
      archivoFinalPdf = this.archivoPdfDirecto!;
    }

    this.notificaciones.mostrarLoading(
      'Inyectando a Cola BullMQ',
      `Verificando firma de archivo y encolando "${archivoFinalPdf.name}"...`,
    );

    this.digitalizacionService
      .subirDocumentoDigital({
        idExpediente: this.expedienteActivo.idExpediente,
        idTipoArchivo: Number(this.idTipoArchivoSeleccionado),
        observaciones: this.observacionesCaptura,
        archivo: archivoFinalPdf,
      })
      .subscribe({
        next: (res) => {
          this.enviandoABullMq = false;
          this.notificaciones.ocultarLoading();
          this.detenerCamaraWeb();

          const nuevoJob: JobBullMqItem = {
            jobId: res.jobId || `JOB-${Date.now()}`,
            numControl: this.expedienteActivo!.numControl,
            nombreArchivo: archivoFinalPdf.name,
            tipoDocumento: tipoDocObj?.nombre || 'Documento Oficial',
            fechaEnvio: new Date(),
            estado: 'ENCOLADO_BULLMQ',
          };

          this.colaTrabajosBullMq.unshift(nuevoJob);
          this.tabMonitorDerecho = 'BULLMQ';
          this.limpiarMesaEscaneo();
          this.observacionesCaptura = '';

          this.notificaciones.mostrar(
            'exito',
            'Encolado en BullMQ (202 Accepted)',
            res.mensaje ||
              'El Worker está procesando el PDF y extrayendo el texto OCR en segundo plano.',
          );
          this.cdr.detectChanges();

          const controlRef = this.expedienteActivo!.numControl;
          this.monitorearTrabajoBullMq(nuevoJob, controlRef, 0);
        },
        error: () => {
          this.enviandoABullMq = false;
          this.notificaciones.ocultarLoading();
          this.cdr.detectChanges();
        },
      });
  }

  // =========================================================
  // 5. PREVISUALIZACIÓN DE DOCUMENTO EN BÓVEDA LOCAL
  // =========================================================
  abrirDocumentoEnNuevaPestana(doc: ArchivoDigital): void {
    if (!this.expedienteActivo) return;

    this.digitalizacionService
      .obtenerPdfBovedaLocal(this.expedienteActivo.idExpediente, doc.nombreOriginal)
      .subscribe({
        next: (blob) => {
          const pdfBlob = new Blob([blob], { type: 'application/pdf' });
          const url = URL.createObjectURL(pdfBlob);
          window.open(url, '_blank');
        },
        error: () => {
          this.mostrarDrawer360 = true;
          this.cdr.detectChanges();
        },
      });
  }

  dispararEscaneoOcrAutomatico(file: File): void {
    this.escaneandoOcrPdf = true;
    this.resultadoOcrPdf = null;
    this.errorOcrPdf = null;
    this.cdr.detectChanges();

    this.digitalizacionService.escanearOcrPreviewPdf(file).subscribe({
      next: (ocr) => {
        this.escaneandoOcrPdf = false;
        this.resultadoOcrPdf = ocr;

        if (ocr.tipoDocumentoSugerido) {
          this.idTipoArchivoSeleccionado = ocr.tipoDocumentoSugerido.idTipoArchivo;
        }

        if (ocr.caracteresExtraidos > 0) {
          this.notificaciones.mostrar(
            'exito',
            'Escaneo OCR Automático Completado',
            `Se extrajeron ${ocr.caracteresExtraidos.toLocaleString('es-MX')} caracteres en ${ocr.paginasLeidas} página(s).`,
          );
        } else {
          this.notificaciones.mostrar(
            'info',
            'PDF Escaneado sin Texto Extraído',
            ocr.diagnosticoOcr ||
              'No se detectaron caracteres legibles en el documento.',
          );
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.escaneandoOcrPdf = false;
        const status = err?.status ? `HTTP ${err.status}` : 'Error de red';
        const detalle =
          err?.error?.message ||
          err?.message ||
          'No se pudo contactar /digitalizacion/escanear-ocr-preview. Verifica que el backend esté reiniciado.';
        this.errorOcrPdf = `${status}: ${Array.isArray(detalle) ? detalle.join(' | ') : detalle}`;
        this.notificaciones.mostrar('error', 'Fallo en Escaneo OCR', this.errorOcrPdf);
        this.cdr.detectChanges();
      },
    });
  }

  vincularPorCurpDetectadaPorOcr(curp: string): void {
    this.buscandoExpediente = true;
    this.cdr.detectChanges();
    this.expedienteService
      .buscarExpedientes({ termino: curp })
      .pipe(catchError(() => of([])))
      .subscribe((res) => {
        this.buscandoExpediente = false;
        const encontrado =
          (res || []).find(
            (e) => (e.persona?.curp || '').toUpperCase() === curp.toUpperCase(),
          ) || res?.[0];

        if (encontrado) {
          this.seleccionarExpedienteDestino(encontrado, true);
        } else {
          this.notificaciones.mostrar(
            'info',
            'CURP No Localizada',
            `No se encontró un expediente activo asociado a la CURP ${curp}.`,
          );
        }
        this.cdr.detectChanges();
      });
  }

  vincularMatriculaDetectadaPorOcr(matricula: string): void {
    this.buscandoExpediente = true;
    this.cdr.detectChanges();
    this.expedienteService
      .buscarExpedientes({ termino: matricula })
      .pipe(catchError(() => of([])))
      .subscribe((res) => {
        this.buscandoExpediente = false;
        const exacto = (res || []).find(
          (e) => e.numControl.toUpperCase() === matricula.toUpperCase(),
        );
        if (exacto) {
          this.seleccionarExpedienteDestino(exacto, true);
        } else {
          this.notificaciones.mostrar(
            'info',
            'Matrícula No Localizada',
            `No se encontró un expediente activo con el número de control ${matricula}.`,
          );
        }
        this.cdr.detectChanges();
      });
  }

  copiarTextoOcr(texto: string): void {
    if (!texto) return;
    void copiarTextoCompatibleHttp(texto);
    this.copiadoTextoOcr = true;
    this.notificaciones.mostrar(
      'exito',
      'Texto OCR Copiado',
      'Los caracteres extraídos se copiaron al portapapeles.',
    );
    this.cdr.detectChanges();
    this.programarTimeout(() => {
      this.copiadoTextoOcr = false;
      this.cdr.detectChanges();
    }, 1800);
  }

  inspeccionarOcrDeBoveda(doc: ArchivoDigital, event: Event): void {
    event.stopPropagation();
    if (!doc.idArchivo) return;
    this.cargandoInspectorOcrBoveda = true;
    this.documentoOcrBovedaActivo = null;
    this.cdr.detectChanges();

    this.digitalizacionService.obtenerTextoOcrArchivo(doc.idArchivo).subscribe({
      next: (data) => {
        this.cargandoInspectorOcrBoveda = false;
        this.documentoOcrBovedaActivo = data;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargandoInspectorOcrBoveda = false;
        this.cdr.detectChanges();
      },
    });
  }

  cerrarInspectorOcrBoveda(): void {
    this.documentoOcrBovedaActivo = null;
    this.cdr.detectChanges();
  }

  private monitorearTrabajoBullMq(job: JobBullMqItem, numControl: string, intento: number): void {
    if (intento >= 8) {
      job.estado = 'COMPLETADO_BOVEDA';
      if (this.expedienteActivo?.numControl === numControl) {
        this.cargarDocumentosDelExpediente(numControl);
      }
      this.cdr.detectChanges();
      return;
    }

    this.programarTimeout(() => {
      this.digitalizacionService
        .consultarEstadoTrabajoBullMq(job.jobId)
        .pipe(catchError(() => of(null)))
        .subscribe((info) => {
          if (!info || info.estado === 'completed' || info.estado === 'COMPLETADO_O_PURGADO') {
            job.estado = 'COMPLETADO_BOVEDA';
            job.caracteresOcr = info?.resultado?.ocr?.caracteresExtraidos;
            if (this.expedienteActivo?.numControl === numControl) {
              this.cargarDocumentosDelExpediente(numControl);
            }
            this.cdr.detectChanges();
          } else if (info.estado === 'failed') {
            job.estado = 'ERROR';
            this.cdr.detectChanges();
          } else {
            this.monitorearTrabajoBullMq(job, numControl, intento + 1);
          }
        });
    }, 1400);
  }
}