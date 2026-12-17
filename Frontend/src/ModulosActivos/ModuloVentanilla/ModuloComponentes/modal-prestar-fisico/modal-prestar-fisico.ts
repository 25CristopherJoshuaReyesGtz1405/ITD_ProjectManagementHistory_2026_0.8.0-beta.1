import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  Output,
  inject,
  OnInit,
  OnDestroy,
  ViewChildren,
  QueryList,
  ElementRef,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
  FormsModule,
} from '@angular/forms';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, tap } from 'rxjs/operators';

import {
  Expediente,
  Prestamo,
  CATALOGO_MOTIVOS_PRESTAMO_ITD,
  CATALOGO_ESTADO_CONSERVACION_ITD,
  SolicitarPrestamoDTO,
  EntregarExpedienteDTO,
  DevolverExpedienteDTO,
} from './../../../../ModelosActivos/ModelosAplicacion.model';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { PrestamoService } from '../../../../ServiciosActivos/prestamo.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { AlertasCampanaService } from '../../../../ServiciosActivos/alerta-campana.service';
import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM,
} from '../../../../ServiciosActivos/titulacion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

export type ModoVistaPrestamo =
  | 'BUSCAR'
  | 'FORM_SOLICITAR'
  | 'TICKET_OTP'
  | 'SELECCIONAR_OTP'
  | 'SIN_PENDIENTES_OTP'
  | 'ENTREGAR_OTP'
  | 'SELECCIONAR_DEVOLUCION'
  | 'SIN_PENDIENTES_DEVOLVER'
  | 'DEVOLVER'
  | 'EXITO_OPERACION';

export interface PasoStepperPrestamo {
  numero: number;
  etiqueta: string;
  activo: boolean;
  completado: boolean;
}

export interface ResumenExitoAnimado {
  titulo: string;
  subtitulo: string;
  folio: string;
  tono: 'custodia' | 'devolucion';
}

@Component({
  selector: 'app-modal-prestar-fisico',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './modal-prestar-fisico.html',
  styleUrls: ['./modal-prestar-fisico.scss'],
})
export class ModalPrestarFisico implements OnInit, OnDestroy {
  @Input() modoInicial: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER' = 'SOLICITAR';
  @Input() expedienteSeleccionado: Expediente | null = null;
  @Input() prestamoActivo: Prestamo | any = null;

  @Output() close = new EventEmitter<void>();
  @Output() prestamoExitoso = new EventEmitter<void>();

  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);
  private notificaciones = inject(NotificacionesService);
  private prestamosService = inject(PrestamoService);
  private expedientesService = inject(ExpedienteService);
  private alertasCampana = inject(AlertasCampanaService);
  private titulacionService = inject(TitulacionFrontendService);
  private authService = inject(AuthService);

  public tramitesTitulacionMap = new Map<string, TramiteTitulacionItem>();
  public tramiteTitulacionBloqueante: TramiteTitulacionItem | null = null;

  modoVistaActual: ModoVistaPrestamo = 'BUSCAR';
  direccionTransicion: 'adelante' | 'atras' = 'adelante';

  procesando: boolean = false;
  regenerandoOtp: boolean = false;
  esTicketRegenerado: boolean = false;
  copiadoReciente: boolean = false;
  errorOtpShake: boolean = false;
  mensajeErrorOtp: string = '';
  resumenExitoAnimado: ResumenExitoAnimado | null = null;

  // Listas y selección por checkbox para Devolución y OTP
  cargandoPendientesModal: boolean = false;
  listaPendientesOtpModal: any[] = [];
  listaEnCustodiaModal: any[] = [];
  prestamosSeleccionadosDevolucion: any[] = [];
  folioOtpSeleccionadoCheckbox: any = null;
  folioActivoParaValidar: string = '';

  ticketOtpGenerado: { folio: string; otp: string; expira: string | Date } | null = null;

  motivos = CATALOGO_MOTIVOS_PRESTAMO_ITD;
  estadosConservacion = CATALOGO_ESTADO_CONSERVACION_ITD;

  prestamoForm!: FormGroup;
  devolucionForm!: FormGroup;
  idEstadoSeleccionado: number | null = 1; // 1 = BUENO por defecto

  // Buscador con temporizador de 3s
  terminoBusqueda: string = '';
  esperandoTemporizador: boolean = false;
  buscandoExpediente: boolean = false;
  resultadosExpedientes: Expediente[] = [];
  private buscadorExpedientes$ = new Subject<string>();
  private buscadorSub?: Subscription;
  private timersActivos: ReturnType<typeof setTimeout>[] = [];

  // Cajas de validación OTP
  otpArray: string[] = ['', '', '', '', '', ''];
  indiceCajaActiva: number = 0;
  @ViewChildren('otpInput') otpInputs!: QueryList<ElementRef<HTMLInputElement>>;

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    this.cerrarModal();
  }

  ngOnInit(): void {
    this.inicializarFormularios();
    this.configurarBuscadorConTemporizador3Segundos();
    this.determinarFlujoInicial();
    this.cargarMapaTramitesTitulacionActivos();
  }

  ngOnDestroy(): void {
    this.buscadorSub?.unsubscribe();
    this.timersActivos.forEach((t) => clearTimeout(t));
    this.timersActivos = [];
  }

  private programarTimer(fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      this.timersActivos = this.timersActivos.filter((t) => t !== id);
      fn();
    }, ms);
    this.timersActivos.push(id);
  }

  private cambiarVista(
    destino: ModoVistaPrestamo,
    direccion: 'adelante' | 'atras' = 'adelante',
  ): void {
    this.direccionTransicion = direccion;
    this.modoVistaActual = destino;
    this.cdr.detectChanges();
  }

  // =======================================================
  // HELPERS VISUALES DCU (CABECERA, STEPPER, POKA-YOKE)
  // =======================================================
  get varianteCabecera(): 'guinda' | 'otp' | 'devolver' {
    if (
      this.modoVistaActual === 'ENTREGAR_OTP' ||
      this.modoVistaActual === 'SELECCIONAR_OTP' ||
      this.modoVistaActual === 'TICKET_OTP'
    ) {
      return 'otp';
    }
    if (
      this.modoVistaActual === 'DEVOLVER' ||
      this.modoVistaActual === 'SELECCIONAR_DEVOLUCION' ||
      this.modoVistaActual === 'EXITO_OPERACION'
    ) {
      return 'devolver';
    }
    return 'guinda';
  }

  get pasosStepper(): PasoStepperPrestamo[] {
    if (
      this.modoVistaActual === 'BUSCAR' ||
      this.modoVistaActual === 'FORM_SOLICITAR' ||
      this.modoVistaActual === 'TICKET_OTP'
    ) {
      const idx =
        this.modoVistaActual === 'BUSCAR'
          ? 1
          : this.modoVistaActual === 'FORM_SOLICITAR'
            ? 2
            : 3;
      return [
        { numero: 1, etiqueta: 'Localizar', activo: idx === 1, completado: idx > 1 },
        { numero: 2, etiqueta: 'Motivo', activo: idx === 2, completado: idx > 2 },
        { numero: 3, etiqueta: 'Ticket OTP', activo: idx === 3, completado: false },
        { numero: 4, etiqueta: 'Custodia', activo: false, completado: false },
      ];
    }

    if (
      this.modoVistaActual === 'SELECCIONAR_OTP' ||
      this.modoVistaActual === 'ENTREGAR_OTP'
    ) {
      const idx = this.modoVistaActual === 'SELECCIONAR_OTP' ? 1 : 2;
      return [
        { numero: 1, etiqueta: 'Elegir Folio', activo: idx === 1, completado: idx > 1 },
        { numero: 2, etiqueta: 'Firma OTP (6)', activo: idx === 2, completado: false },
      ];
    }

    if (
      this.modoVistaActual === 'SELECCIONAR_DEVOLUCION' ||
      this.modoVistaActual === 'DEVOLVER'
    ) {
      const idx = this.modoVistaActual === 'SELECCIONAR_DEVOLUCION' ? 1 : 2;
      return [
        { numero: 1, etiqueta: 'Carpetas', activo: idx === 1, completado: idx > 1 },
        { numero: 2, etiqueta: 'Check-in Físico', activo: idx === 2, completado: false },
      ];
    }

    return [];
  }

  get motivoSeleccionadoId(): number {
    return Number(this.prestamoForm?.value?.idMotivo || 1);
  }

  get cantidadDigitosOtp(): number {
    return this.otpArray.filter((d) => d !== '').length;
  }

  get vigenciaTicketTexto(): string {
    if (!this.ticketOtpGenerado?.expira) return '24 horas';
    const diffMs = new Date(this.ticketOtpGenerado.expira).getTime() - Date.now();
    if (!Number.isFinite(diffMs) || diffMs <= 0) return '24 horas';
    const horas = Math.floor(diffMs / 3_600_000);
    const mins = Math.floor((diffMs % 3_600_000) / 60_000);
    return horas > 0 ? `${horas}h ${mins}m restantes` : `${Math.max(1, mins)} min restantes`;
  }

  get requiereObservacionesDevolucion(): boolean {
    return Boolean(this.idEstadoSeleccionado && this.idEstadoSeleccionado !== 1);
  }

  get longitudObservacionesRetorno(): number {
    return String(this.devolucionForm?.value?.observacionesRetorno || '').trim().length;
  }

  get puedeConfirmarDevolucion(): boolean {
    if (this.procesando || !this.idEstadoSeleccionado || this.devolucionForm?.invalid) return false;
    if (this.requiereObservacionesDevolucion) {
      return this.longitudObservacionesRetorno >= 5;
    }
    return true;
  }

  obtenerIconoMotivo(idMotivo: number): string {
    switch (Number(idMotivo)) {
      case 1:
        return 'bi-search-heart';
      case 2:
        return 'bi-mortarboard-fill';
      case 3:
        return 'bi-people-fill';
      case 4:
        return 'bi-upc-scan';
      case 5:
        return 'bi-shield-check';
      default:
        return 'bi-folder-symlink';
    }
  }

  seleccionarMotivoPrestamo(idMotivo: number): void {
    this.prestamoForm.patchValue({ idMotivo });
    this.cdr.detectChanges();
  }

  private determinarFlujoInicial(): void {
    if (this.modoInicial === 'SOLICITAR') {
      this.cambiarVista(this.expedienteSeleccionado ? 'FORM_SOLICITAR' : 'BUSCAR', 'adelante');
      return;
    }

    if (this.modoInicial === 'ENTREGAR_OTP') {
      if (this.prestamoActivo?.folio) {
        this.folioActivoParaValidar = this.prestamoActivo.folio;
        this.cambiarVista('ENTREGAR_OTP', 'adelante');
        this.enfocarPrimeraCajaOtp();
      } else {
        this.cargarOpcionesParaSelectorInterno('OTP');
      }
      return;
    }

    if (this.modoInicial === 'DEVOLVER') {
      if (this.prestamoActivo?.folio && this.expedienteSeleccionado) {
        this.prestamosSeleccionadosDevolucion = [this.prestamoActivo];
        this.idEstadoSeleccionado = 1;
        this.cambiarVista('DEVOLVER', 'adelante');
      } else {
        this.cargarOpcionesParaSelectorInterno('DEVOLVER');
      }
    }
  }

  // =======================================================
  // 1. SELECTOR CON CHECKBOXES DE PRÉSTAMOS ACTIVOS / OTP
  // =======================================================
  cargarOpcionesParaSelectorInterno(tipo: 'OTP' | 'DEVOLVER'): void {
    this.cargandoPendientesModal = true;
    this.prestamosSeleccionadosDevolucion = [];
    this.folioOtpSeleccionadoCheckbox = null;
    this.cdr.detectChanges();

    this.prestamosService.obtenerMisPrestamosActivos().subscribe({
      next: (res: any) => {
        const todos = Array.isArray(res) ? res : res?.data || res?.prestamos || [];
        this.cargandoPendientesModal = false;

        if (tipo === 'OTP') {
          this.listaPendientesOtpModal = todos.filter((p: any) => {
            const idEst = Number(p.estatusPrestamo?.idEstatusPrestamo ?? p.idEstatusPrestamo ?? 0);
            const est = String(
              p.estatusPrestamo?.nombre || p.estatus?.nombre || p.estatus || '',
            ).toUpperCase();
            return (
              idEst === 1 ||
              est.includes('SOLICITAD') ||
              est.includes('PENDIENTE') ||
              (!p.fechaSalida && idEst !== 4 && idEst !== 5)
            );
          });

          this.cambiarVista(
            this.listaPendientesOtpModal.length > 0 ? 'SELECCIONAR_OTP' : 'SIN_PENDIENTES_OTP',
            'adelante',
          );
        } else {
          this.listaEnCustodiaModal = todos.filter((p: any) => {
            const idEst = Number(p.estatusPrestamo?.idEstatusPrestamo ?? p.idEstatusPrestamo ?? 0);
            const est = String(
              p.estatusPrestamo?.nombre || p.estatus?.nombre || p.estatus || '',
            ).toUpperCase();
            const esOtp =
              idEst === 1 ||
              est.includes('SOLICITAD') ||
              est.includes('PENDIENTE') ||
              !p.fechaSalida;
            const esDevuelto = idEst === 5 || est.includes('DEVUELT');
            return !esOtp && !esDevuelto;
          });

          this.cambiarVista(
            this.listaEnCustodiaModal.length > 0
              ? 'SELECCIONAR_DEVOLUCION'
              : 'SIN_PENDIENTES_DEVOLVER',
            'adelante',
          );
        }
      },
      error: () => {
        this.cargandoPendientesModal = false;
        this.cambiarVista(
          tipo === 'OTP' ? 'SIN_PENDIENTES_OTP' : 'SIN_PENDIENTES_DEVOLVER',
          'adelante',
        );
      },
    });
  }

  esPrestamoMarcadoParaDevolver(item: any): boolean {
    const idObj = item.folio || item.idPrestamo || item.expediente?.numControl || item.numControl;
    return this.prestamosSeleccionadosDevolucion.some(
      (p) => (p.folio || p.idPrestamo || p.expediente?.numControl || p.numControl) === idObj,
    );
  }

  toggleCheckboxDevolucion(item: any): void {
    const idObj = item.folio || item.idPrestamo || item.expediente?.numControl || item.numControl;
    const idx = this.prestamosSeleccionadosDevolucion.findIndex(
      (p) => (p.folio || p.idPrestamo || p.expediente?.numControl || p.numControl) === idObj,
    );

    if (idx > -1) {
      this.prestamosSeleccionadosDevolucion.splice(idx, 1);
    } else {
      this.prestamosSeleccionadosDevolucion.push(item);
    }
    this.cdr.detectChanges();
  }

  get todosMarcadosParaDevolver(): boolean {
    return (
      this.listaEnCustodiaModal.length > 0 &&
      this.prestamosSeleccionadosDevolucion.length === this.listaEnCustodiaModal.length
    );
  }

  toggleSeleccionarTodosDevolucion(): void {
    this.prestamosSeleccionadosDevolucion = this.todosMarcadosParaDevolver
      ? []
      : [...this.listaEnCustodiaModal];
    this.cdr.detectChanges();
  }

  pasarDeCheckboxesADevolucion(): void {
    if (this.prestamosSeleccionadosDevolucion.length === 0) return;

    const primero = this.prestamosSeleccionadosDevolucion[0];
    this.prestamoActivo = primero;
    this.expedienteSeleccionado =
      primero.expediente ||
      ({
        idExpediente: primero.idExpediente || '',
        numControl: primero.expediente?.numControl || primero.numControl || 'S/N',
        carrera: primero.expediente?.carrera || primero.carrera || '',
        persona: primero.expediente?.persona ||
          primero.persona || { nombre: primero.nombreAlumno || 'Titular' },
      } as any);

    this.idEstadoSeleccionado = 1;
    this.cambiarVista('DEVOLVER', 'adelante');
  }

  volverAListaCheckboxesDevolucion(): void {
    if (this.listaEnCustodiaModal.length === 0) {
      this.cargarOpcionesParaSelectorInterno('DEVOLVER');
    } else {
      this.cambiarVista('SELECCIONAR_DEVOLUCION', 'atras');
    }
  }

  seleccionarCheckboxOtp(item: any): void {
    this.folioOtpSeleccionadoCheckbox = item;
    this.cdr.detectChanges();
  }

  pasarDeCheckboxAValidarOtp(): void {
    if (!this.folioOtpSeleccionadoCheckbox) return;
    const item = this.folioOtpSeleccionadoCheckbox;
    this.prestamoActivo = item;
    this.folioActivoParaValidar =
      item.folio ||
      `PR-2026-${(item.expediente?.numControl || item.numControl || '0000').slice(-4)}`;
    this.expedienteSeleccionado =
      item.expediente ||
      ({
        numControl: item.numControl || 'S/N',
        persona: item.persona || { nombre: item.nombreAlumno || 'Titular' },
      } as any);
    this.otpArray = ['', '', '', '', '', ''];
    this.mensajeErrorOtp = '';
    this.cambiarVista('ENTREGAR_OTP', 'adelante');
    this.enfocarPrimeraCajaOtp();
  }

  cambiarASolicitarNuevoDesdeModal(): void {
    this.prestamoActivo = null;
    this.expedienteSeleccionado = null;
    this.cambiarVista('BUSCAR', 'adelante');
  }

  obtenerNombreLimpioModal(item: any): string {
    const p = item?.expediente?.persona || item?.persona || {};
    const partes = [p.nombre, p.primerApellido, p.segundoApellido]
      .map((v: string) => (v || '').trim())
      .filter((v: string) => v && v.toUpperCase() !== 'N/A');
    return partes.join(' ') || item?.nombreTitular || item?.nombreAlumno || 'Titular Registrado';
  }

  obtenerMatriculaModal(item: any): string {
    return item?.expediente?.numControl || item?.numControl || item?.matricula || 'S/N';
  }

  obtenerFolioModal(item: any): string {
    const mat = this.obtenerMatriculaModal(item);
    return item?.folio || item?.folioCustodia || `PR-2026-${mat.slice(-4)}`;
  }

  private inicializarFormularios(): void {
    this.prestamoForm = this.fb.group({
      idMotivo: [1, [Validators.required, Validators.min(1)]],
      observacionesSalida: ['', [Validators.maxLength(500)]],
    });

    this.devolucionForm = this.fb.group({
      observacionesRetorno: ['', [Validators.maxLength(500)]],
    });
  }

  // =======================================================
  // 2. BUSCADOR (PARA NUEVO AUTO-PRÉSTAMO)
  // =======================================================
  private configurarBuscadorConTemporizador3Segundos(): void {
    this.buscadorSub = this.buscadorExpedientes$
      .pipe(
        debounceTime(3000),
        distinctUntilChanged(),
        tap(() => {
          this.esperandoTemporizador = false;
          this.buscandoExpediente = true;
          this.cdr.detectChanges();
        }),
        switchMap((termino) => {
          const term = termino.trim();
          if (term.length < 2) {
            this.buscandoExpediente = false;
            this.cdr.detectChanges();
            return of([]);
          }
          return this.expedientesService
            .buscarExpedientes({ termino: term })
            .pipe(catchError(() => of([])));
        }),
      )
      .subscribe((resultados) => {
        this.resultadosExpedientes = resultados;
        this.buscandoExpediente = false;
        this.cdr.detectChanges();
      });
  }

  alCambiarTextoBusqueda(nuevoValor: string): void {
    this.terminoBusqueda = nuevoValor;
    const limpio = nuevoValor.trim();

    if (limpio.length < 2) {
      this.esperandoTemporizador = false;
      this.buscandoExpediente = false;
      this.resultadosExpedientes = [];
      this.cdr.detectChanges();
      return;
    }

    this.esperandoTemporizador = true;
    this.cdr.detectChanges();
    this.buscadorExpedientes$.next(limpio);
  }

  ejecutarBusquedaInmediata(): void {
    const limpio = this.terminoBusqueda.trim();
    if (limpio.length < 2 || this.buscandoExpediente) return;

    this.esperandoTemporizador = false;
    this.buscandoExpediente = true;
    this.cdr.detectChanges();

    this.expedientesService
      .buscarExpedientes({ termino: limpio })
      .pipe(catchError(() => of([])))
      .subscribe((resultados) => {
        this.resultadosExpedientes = resultados;
        this.buscandoExpediente = false;
        this.cdr.detectChanges();
      });
  }

  seleccionarExpediente(exp: Expediente): void {
    if (exp.estatus === 'TRANSITO') {
      this.notificaciones.mostrar(
        'error',
        'No Disponible',
        'Esta carpeta ya se encuentra en custodia fuera del archivo.',
      );
      return;
    }

    if (this.evaluarCandadoTitulacion(exp)) {
      this.expedienteSeleccionado = exp;
      this.resultadosExpedientes = [];
      this.cambiarVista('FORM_SOLICITAR', 'adelante');
      this.notificaciones.mostrar(
        'info',
        'Expediente Reservado por Titulación',
        `La matrícula ${exp.numControl} ya inició protocolo de Titulación (${this.tramiteTitulacionBloqueante?.folio}).`,
      );
      return;
    }

    this.expedienteSeleccionado = exp;
    this.resultadosExpedientes = [];
    this.cambiarVista('FORM_SOLICITAR', 'adelante');
  }

  volverABuscar(): void {
    this.expedienteSeleccionado = null;
    this.tramiteTitulacionBloqueante = null;
    this.terminoBusqueda = '';
    this.resultadosExpedientes = [];
    this.prestamoForm.reset({ idMotivo: 1, observacionesSalida: '' });
    this.cambiarVista('BUSCAR', 'atras');
  }

  // =======================================================
  // 3. SOLICITUD DE AUTO-PRÉSTAMO Y TICKET DIGITAL
  // =======================================================
  autorizarSalida(): void {
    if (this.procesando || this.prestamoForm.invalid || !this.expedienteSeleccionado) return;
    if (this.tramiteTitulacionBloqueante && this.esOperadorDeVentanilla) {
      this.notificaciones.mostrar(
        'error',
        'Operación Bloqueada',
        `El expediente está reservado por Titulación (${this.tramiteTitulacionBloqueante.folio}).`,
      );
      return;
    }
    if (this.prestamoForm.invalid || !this.expedienteSeleccionado) return;
    this.procesando = true;
    this.cdr.detectChanges();

    const dto: SolicitarPrestamoDTO = {
      idExpediente: this.expedienteSeleccionado.idExpediente,
      idMotivo: Number(this.prestamoForm.value.idMotivo),
      observacionesSalida: this.prestamoForm.value.observacionesSalida || undefined,
    };

    this.prestamosService.solicitarPrestamo(dto).subscribe({
      next: (res) => {
        this.procesando = false;
        this.esTicketRegenerado = false;
        this.ticketOtpGenerado = {
          folio: res.data.folio,
          otp: res.data.otp,
          expira: res.data.expira,
        };

        this.prestamoActivo = {
          idPrestamo: '',
          folio: res.data.folio,
          expediente: this.expedienteSeleccionado || undefined,
          otpExpiracion: res.data.expira,
        };

        this.alertasCampana.registrarSolicitudPrestamoIncompletaLocal({
          folio: res.data.folio,
          otp: res.data.otp,
          numControl: this.expedienteSeleccionado?.numControl || 'S/N',
          nombreTitular: this.obtenerNombreLimpioModal({ expediente: this.expedienteSeleccionado }),
        });

        this.cambiarVista('TICKET_OTP', 'adelante');
        this.notificaciones.mostrar(
          'exito',
          'Solicitud Registrada',
          `Folio ${res.data.folio} generado con éxito.`,
        );
        this.prestamoExitoso.emit();
      },
      error: () => {
        this.procesando = false;
        this.cdr.detectChanges();
      },
    });
  }

  copiarAlPortapapeles(): void {
    if (!this.ticketOtpGenerado || this.copiadoReciente) return;

    const codigo = this.ticketOtpGenerado.otp;
    this.folioActivoParaValidar = this.ticketOtpGenerado.folio;
    void copiarTextoCompatibleHttp(codigo);

    this.copiadoReciente = true;
    this.cdr.detectChanges();

    this.notificaciones.mostrar(
      'exito',
      'Código Copiado',
      'Pega (Ctrl + V) el código en las 6 casillas para activar la custodia.',
    );

    this.programarTimer(() => {
      this.copiadoReciente = false;
      this.ticketOtpGenerado = null;
      this.otpArray = ['', '', '', '', '', ''];
      this.mensajeErrorOtp = '';
      this.cambiarVista('ENTREGAR_OTP', 'adelante');
      this.enfocarPrimeraCajaOtp();
    }, 380);
  }

  pasarDeTicketAValidacionOtp(): void {
    if (this.ticketOtpGenerado) {
      this.folioActivoParaValidar = this.ticketOtpGenerado.folio;
    }
    this.ticketOtpGenerado = null;
    this.otpArray = ['', '', '', '', '', ''];
    this.mensajeErrorOtp = '';
    this.cambiarVista('ENTREGAR_OTP', 'adelante');
    this.enfocarPrimeraCajaOtp();
  }

  // =======================================================
  // 4. REGENERACIÓN Y VALIDACIÓN DE OTP
  // =======================================================
  solicitarRegeneracionOtp(): void {
    const folioObjetivo = this.prestamoActivo?.folio || this.folioActivoParaValidar;
    if (!folioObjetivo || this.regenerandoOtp) return;

    this.regenerandoOtp = true;
    this.mensajeErrorOtp = '';
    this.cdr.detectChanges();
    this.notificaciones.mostrarLoading(
      'Regenerando OTP',
      `Emitiendo nueva firma de 6 dígitos para el folio ${folioObjetivo}...`,
    );

    this.prestamosService.regenerarOtp({ folio: folioObjetivo }).subscribe({
      next: (res) => {
        this.regenerandoOtp = false;
        this.notificaciones.ocultarLoading();

        this.esTicketRegenerado = true;
        this.folioActivoParaValidar = res.data.folio;
        this.ticketOtpGenerado = {
          folio: res.data.folio,
          otp: res.data.nuevoOtp,
          expira: res.data.expira,
        };

        this.otpArray = ['', '', '', '', '', ''];
        this.cambiarVista('TICKET_OTP', 'atras');

        this.notificaciones.mostrar(
          'exito',
          'Nuevo Código OTP Generado',
          'Al presionar "Copiar Código OTP" pasarás automáticamente a las casillas de validación.',
        );
      },
      error: () => {
        this.regenerandoOtp = false;
        this.notificaciones.ocultarLoading();
        this.cdr.detectChanges();
      },
    });
  }

  get otpCompletoValido(): boolean {
    return /^\d{6}$/.test(this.otpArray.join(''));
  }

  private enfocarPrimeraCajaOtp(): void {
    this.programarTimer(() => {
      const inputs = this.otpInputs?.toArray();
      if (inputs && inputs.length > 0) {
        inputs[0].nativeElement.focus();
        this.cdr.detectChanges();
      }
    }, 180);
  }

  alEnfocarCaja(index: number): void {
    this.indiceCajaActiva = index;
    this.cdr.detectChanges();
  }

  alEscribirEnCajaOtp(index: number, event: KeyboardEvent): void {
    const input = event.target as HTMLInputElement;
    if (this.mensajeErrorOtp) this.mensajeErrorOtp = '';

    if (event.key === 'Backspace') {
      this.otpArray[index] = '';
      input.value = '';
      if (index > 0) {
        this.otpInputs.toArray()[index - 1].nativeElement.focus();
      }
      this.cdr.detectChanges();
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      this.otpInputs.toArray()[index - 1].nativeElement.focus();
      return;
    }

    if (event.key === 'ArrowRight' && index < 5) {
      this.otpInputs.toArray()[index + 1].nativeElement.focus();
      return;
    }

    const soloDigito = input.value.replace(/\D/g, '').slice(-1);
    this.otpArray[index] = soloDigito;
    input.value = soloDigito;
    this.cdr.detectChanges();

    if (soloDigito && index < 5) {
      this.otpInputs.toArray()[index + 1].nativeElement.focus();
    }

    if (this.otpCompletoValido) {
      this.canjearCodigoOtp();
    }
  }

  alPegarCodigoOtp(event: ClipboardEvent): void {
    event.preventDefault();
    if (this.mensajeErrorOtp) this.mensajeErrorOtp = '';
    const textoPegado = event.clipboardData?.getData('text') || '';
    const soloNumeros = textoPegado.replace(/\D/g, '').slice(0, 6);
    if (!soloNumeros) return;

    const cajas = this.otpInputs.toArray();
    for (let i = 0; i < 6; i++) {
      this.otpArray[i] = soloNumeros[i] || '';
      if (cajas[i]) {
        cajas[i].nativeElement.value = this.otpArray[i];
      }
    }
    this.cdr.detectChanges();

    if (soloNumeros.length === 6) {
      this.canjearCodigoOtp();
    } else {
      cajas[soloNumeros.length]?.nativeElement.focus();
    }
  }

  canjearCodigoOtp(): void {
    const codigoCompleto = this.otpArray.join('');
    const folioObjetivo = this.prestamoActivo?.folio || this.folioActivoParaValidar;
    if (codigoCompleto.length !== 6 || !folioObjetivo || this.procesando) return;

    this.mensajeErrorOtp = '';
    this.procesando = true;
    this.cdr.detectChanges();
    this.notificaciones.mostrarLoading(
      'Validando Firma Criptográfica',
      'Verificando código OTP en PostgreSQL...',
    );

    const dto: EntregarExpedienteDTO = {
      folio: folioObjetivo,
      otp: codigoCompleto,
    };

    this.prestamosService.entregarExpediente(dto).subscribe({
      next: () => {
        this.procesando = false;
        this.notificaciones.ocultarLoading();
        this.alertasCampana.notificarPrestamoCompletadoConOtp(folioObjetivo);
        this.prestamoExitoso.emit();

        this.resumenExitoAnimado = {
          titulo: 'Custodia Física Activada',
          subtitulo: 'Firma criptográfica OTP validada y asentada en PostgreSQL.',
          folio: folioObjetivo,
          tono: 'custodia',
        };
        this.cambiarVista('EXITO_OPERACION', 'adelante');

        this.programarTimer(() => {
          this.resumenExitoAnimado = null;
          this.cerrarModal();
        }, 950);
      },
      error: (err) => {
        this.procesando = false;
        this.notificaciones.ocultarLoading();
        this.errorOtpShake = true;
        this.mensajeErrorOtp =
          err?.error?.message ||
          'Código OTP incorrecto o expirado. Verifica los dígitos o genera uno nuevo.';
        this.cdr.detectChanges();

        this.programarTimer(() => {
          this.errorOtpShake = false;
          this.otpArray = ['', '', '', '', '', ''];
          this.otpInputs?.forEach((el) => (el.nativeElement.value = ''));
          this.cdr.detectChanges();
          this.enfocarPrimeraCajaOtp();
        }, 420);
      },
    });
  }

  // =======================================================
  // 5. CONFIRMACIÓN DE DEVOLUCIÓN FORENSE (INDIVIDUAL O MÚLTIPLE)
  // =======================================================
  seleccionarEstadoConservacion(idEstado: number): void {
    this.idEstadoSeleccionado = idEstado;
    this.cdr.detectChanges();
  }

  confirmarDevolucionFisica(): void {
    if (!this.puedeConfirmarDevolucion) return;

    const listaADevolver =
      this.prestamosSeleccionadosDevolucion.length > 0
        ? this.prestamosSeleccionadosDevolucion
        : this.prestamoActivo
          ? [this.prestamoActivo]
          : [];

    if (listaADevolver.length === 0) return;

    this.procesando = true;
    this.cdr.detectChanges();

    const peticiones = listaADevolver.map((item) => {
      const dto: DevolverExpedienteDTO = {
        folio: this.obtenerFolioModal(item),
        idEstadoConservacionRetorno: this.idEstadoSeleccionado!,
        observacionesRetorno: this.devolucionForm.value.observacionesRetorno || undefined,
      };
      return this.prestamosService.devolverExpediente(dto);
    });

    forkJoin(peticiones).subscribe({
      next: () => {
        this.procesando = false;
        this.prestamoExitoso.emit();

        this.resumenExitoAnimado = {
          titulo:
            listaADevolver.length === 1
              ? 'Devolución Asentada en Archivo'
              : `${listaADevolver.length} Carpetas Devueltas al Archivo`,
          subtitulo: 'El dictamen físico de retorno quedó registrado en la cadena de custodia.',
          folio:
            listaADevolver.length === 1
              ? this.obtenerFolioModal(listaADevolver[0])
              : `${listaADevolver.length} FOLIOS`,
          tono: 'devolucion',
        };
        this.cambiarVista('EXITO_OPERACION', 'adelante');

        this.programarTimer(() => {
          this.resumenExitoAnimado = null;
          this.cerrarModal();
        }, 950);
      },
      error: () => {
        this.procesando = false;
        this.cdr.detectChanges();
      },
    });
  }

  cerrarModal(): void {
    if (!this.procesando && !this.regenerandoOtp) {
      this.close.emit();
    }
  }

  private cargarMapaTramitesTitulacionActivos(): void {
    this.titulacionService.listarTramitesActivos().subscribe((lista) => {
      this.tramitesTitulacionMap.clear();
      (lista || []).forEach((t) => {
        const mat = (t.expediente?.numControl || '').toUpperCase();
        if (mat && t.estatusActual !== EstadoTitulacionFSM.FINALIZADO_ENTREGADO) {
          this.tramitesTitulacionMap.set(mat, t);
        }
      });
      if (this.expedienteSeleccionado) {
        this.evaluarCandadoTitulacion(this.expedienteSeleccionado);
      }
      this.cdr.detectChanges();
    });
  }

  obtenerTramiteTitulacionPorMatricula(numControl: string): TramiteTitulacionItem | undefined {
    return this.tramitesTitulacionMap.get((numControl || '').toUpperCase());
  }

  get esOperadorDeVentanilla(): boolean {
    const rol = String(this.authService.rolActual() || '').toUpperCase();
    const depto = String(
      this.authService.usuarioActual()?.usuarioActual?.departamento || '',
    ).toUpperCase();
    return !rol.includes('TITULAC') && !depto.includes('TITULAC');
  }

  private evaluarCandadoTitulacion(exp: Expediente): boolean {
    const tramite = this.obtenerTramiteTitulacionPorMatricula(exp.numControl);
    this.tramiteTitulacionBloqueante = tramite || null;
    return Boolean(tramite && this.esOperadorDeVentanilla);
  }
}