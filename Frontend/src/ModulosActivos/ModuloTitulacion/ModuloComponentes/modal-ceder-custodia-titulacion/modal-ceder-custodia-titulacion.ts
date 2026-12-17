import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  Output,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  PrestamoService,
  OperadorVentanillaDestinoDTO,
  RespuestaCesionUrgenteDTO,
} from '../../../../ServiciosActivos/prestamo.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

export interface ExpedienteCesionInput {
  folio: string;
  numControl: string;
  nombreTitular: string;
  carrera?: string;
  cajaCarpetaTexto?: string;
  diasEnTitulacion?: number;
}

export type PasoCesionUrgente = 'OPERADOR' | 'MOTIVO' | 'TICKET_OTP';

export interface MotivoUrgenciaPreset {
  id: string;
  titulo: string;
  descripcion: string;
  icono: string;
}

@Component({
  selector: 'app-modal-ceder-custodia-titulacion',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-ceder-custodia-titulacion.html',
  styleUrl: './modal-ceder-custodia-titulacion.scss',
})
export class ModalCederCustodiaTitulacion implements OnInit, OnDestroy {
  @Input({ required: true }) expedienteCesion!: ExpedienteCesionInput;

  @Output() close = new EventEmitter<void>();
  @Output() cesionEmitida = new EventEmitter<RespuestaCesionUrgenteDTO>();

  private prestamoService = inject(PrestamoService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public pasoActual: PasoCesionUrgente = 'OPERADOR';
  public direccion: 'adelante' | 'atras' = 'adelante';

  // Paso 1: Operadores activos de Ventanilla
  public cargandoOperadores: boolean = true;
  public errorCargaOperadores: boolean = false;
  public operadoresVentanilla: OperadorVentanillaDestinoDTO[] = [];
  public filtroOperador: string = '';
  public operadorSeleccionado: OperadorVentanillaDestinoDTO | null = null;

  // Paso 2: Motivo y justificación forense
  public readonly motivosUrgencia: MotivoUrgenciaPreset[] = [
    {
      id: 'COTEJO_VENTANILLA',
      titulo: 'Cotejo Presencial Urgente',
      descripcion: 'Atención inmediata a estudiante o revisión física en mostrador.',
      icono: 'bi-person-check-fill',
    },
    {
      id: 'DIGITALIZACION_OCR',
      titulo: 'Escaneo / Digitalización Faltante',
      descripcion: 'Completar fojas o anexos en el Centro de Digitalización OCR.',
      icono: 'bi-upc-scan',
    },
    {
      id: 'VERIFICACION_KARDEX',
      titulo: 'Verificación de Historial',
      descripcion: 'Aclaración de actas, constancias o historial académico.',
      icono: 'bi-journal-text',
    },
    {
      id: 'OTRO_URGENTE',
      titulo: 'Otra Urgencia Operativa',
      descripcion: 'Especificar justificación normativa detallada abajo.',
      icono: 'bi-exclamation-diamond-fill',
    },
  ];

  public motivoSeleccionadoId: string = 'COTEJO_VENTANILLA';
  public observacionesForenses: string = '';

  // Paso 3: Emisión y Ticket OTP de No Repudio
  public enviandoCesion: boolean = false;
  public ticketGenerado: RespuestaCesionUrgenteDTO | null = null;
  public copiadoReciente: boolean = false;
  private timerCopiado?: ReturnType<typeof setTimeout>;

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    this.cerrarModal();
  }

  ngOnInit(): void {
    this.cargarOperadoresVentanilla();
  }

  ngOnDestroy(): void {
    if (this.timerCopiado) clearTimeout(this.timerCopiado);
  }

  // =========================================================
  // HELPERS DE MÁQUINA DE ESTADOS Y POKA-YOKE
  // =========================================================
  get pasosStepper() {
    const idx = this.pasoActual === 'OPERADOR' ? 1 : this.pasoActual === 'MOTIVO' ? 2 : 3;
    return [
      { numero: 1, etiqueta: 'Operador Ventanilla', activo: idx === 1, completado: idx > 1 },
      { numero: 2, etiqueta: 'Justificación', activo: idx === 2, completado: idx > 2 },
      { numero: 3, etiqueta: 'Ticket OTP', activo: idx === 3, completado: false },
    ];
  }

  get operadoresFiltrados(): OperadorVentanillaDestinoDTO[] {
    const q = this.filtroOperador.trim().toLowerCase();
    if (!q) return this.operadoresVentanilla;
    return this.operadoresVentanilla.filter(
      (op) =>
        op.nombreCompleto.toLowerCase().includes(q) ||
        op.email.toLowerCase().includes(q) ||
        (op.departamento || '').toLowerCase().includes(q),
    );
  }

  get motivoActualObj(): MotivoUrgenciaPreset {
    return (
      this.motivosUrgencia.find((m) => m.id === this.motivoSeleccionadoId) ||
      this.motivosUrgencia[0]
    );
  }

  get longitudObservaciones(): number {
    return this.observacionesForenses.trim().length;
  }

  get requiereJustificacionDetallada(): boolean {
    return this.motivoSeleccionadoId === 'OTRO_URGENTE';
  }

  get puedeEmitirCesion(): boolean {
    if (this.enviandoCesion || !this.operadorSeleccionado) return false;
    if (this.requiereJustificacionDetallada) {
      return this.longitudObservaciones >= 10;
    }
    return true;
  }

  get inicialesOperadorSeleccionado(): string {
    const nom = this.operadorSeleccionado?.nombreCompleto || 'OV';
    const partes = nom.trim().split(/\s+/);
    return ((partes[0]?.[0] || 'O') + (partes[1]?.[0] || partes[0]?.[1] || 'V')).toUpperCase();
  }

  obtenerIniciales(nombre: string): string {
    const partes = (nombre || 'OV').trim().split(/\s+/);
    return ((partes[0]?.[0] || 'O') + (partes[1]?.[0] || partes[0]?.[1] || 'V')).toUpperCase();
  }

  // =========================================================
  // 1. CARGA DE OPERADORES DE VENTANILLA
  // =========================================================
  cargarOperadoresVentanilla(): void {
    this.cargandoOperadores = true;
    this.errorCargaOperadores = false;
    this.cdr.detectChanges();

    this.prestamoService.listarOperadoresVentanillaDestino().subscribe({
      next: (lista) => {
        this.operadoresVentanilla = lista || [];
        this.cargandoOperadores = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.operadoresVentanilla = [];
        this.cargandoOperadores = false;
        this.errorCargaOperadores = true;
        this.cdr.detectChanges();
      },
    });
  }

  seleccionarOperador(op: OperadorVentanillaDestinoDTO): void {
    this.operadorSeleccionado = op;
    this.cdr.detectChanges();
  }

  irAPaso(destino: PasoCesionUrgente, direccion: 'adelante' | 'atras'): void {
    this.direccion = direccion;
    this.pasoActual = destino;
    this.cdr.detectChanges();
  }

  // =========================================================
  // 2. EMISIÓN DE CESIÓN TEMPORAL CON NO REPUDIO OTP
  // =========================================================
  emitirCesionTemporal(): void {
    if (!this.puedeEmitirCesion || !this.operadorSeleccionado || !this.expedienteCesion) return;

    this.enviandoCesion = true;
    this.cdr.detectChanges();

    this.prestamoService
      .cederExpedienteUrgenteAVentanilla({
        numControl: this.expedienteCesion.numControl,
        folioTramiteTitulacion: this.expedienteCesion.folio,
        idUsuarioVentanillaDestino: this.operadorSeleccionado.idUsuario,
        motivoUrgencia: this.motivoActualObj.titulo,
        observaciones: this.observacionesForenses.trim() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.enviandoCesion = false;
          this.ticketGenerado = res.data;
          this.irAPaso('TICKET_OTP', 'adelante');
          this.notificaciones.mostrar(
            'exito',
            'Cesión Temporal Emitida con OTP',
            `Se notificó a ${res.data.operadorDestino} para firmar la recepción del folio ${res.data.folioPrestamoTemporal}.`,
          );
          this.cesionEmitida.emit(res.data);
        },
        error: () => {
          this.enviandoCesion = false;
          this.cdr.detectChanges();
        },
      });
  }

  copiarOtpGenerado(): void {
    if (!this.ticketGenerado?.otpGenerado) return;
    void copiarTextoCompatibleHttp(this.ticketGenerado.otpGenerado);
    this.copiadoReciente = true;
    this.notificaciones.mostrar(
      'exito',
      'Código OTP Copiado',
      `Código ${this.ticketGenerado.otpGenerado} copiado al portapapeles.`,
    );
    this.cdr.detectChanges();

    if (this.timerCopiado) clearTimeout(this.timerCopiado);
    this.timerCopiado = setTimeout(() => {
      this.copiadoReciente = false;
      this.cdr.detectChanges();
    }, 1800);
  }

  cerrarModal(): void {
    if (!this.enviandoCesion) {
      this.close.emit();
    }
  }
}