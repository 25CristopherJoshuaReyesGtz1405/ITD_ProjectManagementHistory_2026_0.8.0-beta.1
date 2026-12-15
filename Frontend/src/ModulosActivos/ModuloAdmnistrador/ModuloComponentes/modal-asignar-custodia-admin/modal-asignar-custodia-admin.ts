import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnInit,
  OnDestroy,
  OnChanges,
  SimpleChanges,
  HostListener,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError } from 'rxjs/operators';

import {
  AdminGobernanzaService,
  OperadorInstitucionalItem,
  PrestamoGlobalAdminItem
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { Expediente, CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';

@Component({
  selector: 'app-modal-asignar-custodia-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-asignar-custodia-admin.html',
  styleUrl: './modal-asignar-custodia-admin.scss'
})
export class ModalAsignarCustodiaAdmin implements OnInit, OnDestroy, OnChanges {
  @Input() isOpen: boolean = false;
  @Input() operadoresDisponibles: OperadorInstitucionalItem[] = [];
  @Input() prestamosActivosGlobal: PrestamoGlobalAdminItem[] = [];
  @Input() operadorPreseleccionado: OperadorInstitucionalItem | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() custodiaAsignada = new EventEmitter<void>();

  private adminService = inject(AdminGobernanzaService);
  private expedienteService = inject(ExpedienteService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  // Buscador Reactivo de Expedientes en PostgreSQL
  public terminoBusquedaExp: string = '';
  public buscandoEnBd: boolean = false;
  public busquedaEjecutada: boolean = false;
  public sugerenciasExpedientes: Expediente[] = [];
  public expedienteVerificado: Expediente | null = null;
  public prestamoConflictoDetectado: PrestamoGlobalAdminItem | null = null;

  private searchSubject$ = new Subject<string>();
  private searchSub?: Subscription;

  public enviandoAsignacion: boolean = false;
  public formAsignacion = {
    idUsuarioOperadorDestino: '',
    idMotivo: 5, // 5 = Auditoría / Cotejo de Jefatura
    observacionesJefatura: 'Extracción autorizada por Jefatura para cotejo normativo.'
  };

  ngOnInit(): void {
    this.searchSub = this.searchSubject$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap(termino => {
          const q = termino.trim();
          if (q.length < 2) {
            this.buscandoEnBd = false;
            this.sugerenciasExpedientes = [];
            this.cdr.detectChanges();
            return of([]);
          }
          this.buscandoEnBd = true;
          this.cdr.detectChanges();
          return this.expedienteService.buscarExpedientes({ termino: q }).pipe(catchError(() => of([])));
        })
      )
      .subscribe(resultados => {
        this.buscandoEnBd = false;
        this.busquedaEjecutada = true;
        this.sugerenciasExpedientes = (resultados || []).slice(0, 6);

        // Si escribió exactamente el número de control y coincide 100%, lo pre-selecciona
        const qUpper = this.terminoBusquedaExp.trim().toUpperCase();
        const exacto = this.sugerenciasExpedientes.find(
          e => (e.numControl || '').toUpperCase() === qUpper
        );
        if (exacto && this.sugerenciasExpedientes.length === 1) {
          this.seleccionarExpedienteDeBd(exacto);
        }
        this.cdr.detectChanges();
      });
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      this.reiniciarEstadoModal();
      if (this.operadorPreseleccionado) {
        this.formAsignacion.idUsuarioOperadorDestino = this.operadorPreseleccionado.idUsuario;
      } else if (this.operadoresDisponibles.length > 0) {
        this.formAsignacion.idUsuarioOperadorDestino = this.operadoresDisponibles[0].idUsuario;
      }
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen && !this.enviandoAsignacion) {
      this.cerrarModal();
    }
  }

  alTeclearBusqueda(valor: string): void {
    this.terminoBusquedaExp = valor;
    if (
      this.expedienteVerificado &&
      this.expedienteVerificado.numControl.toUpperCase() !== valor.trim().toUpperCase()
    ) {
      this.expedienteVerificado = null;
      this.prestamoConflictoDetectado = null;
    }
    this.searchSubject$.next(valor);
  }

  ejecutarBusquedaManual(): void {
    const q = this.terminoBusquedaExp.trim();
    if (q.length < 2) return;
    this.buscandoEnBd = true;
    this.cdr.detectChanges();

    this.expedienteService
      .buscarExpedientes({ termino: q })
      .pipe(catchError(() => of([])))
      .subscribe(resultados => {
        this.buscandoEnBd = false;
        this.busquedaEjecutada = true;
        this.sugerenciasExpedientes = (resultados || []).slice(0, 6);
        this.cdr.detectChanges();
      });
  }

  seleccionarExpedienteDeBd(exp: Expediente): void {
    this.expedienteVerificado = exp;
    this.terminoBusquedaExp = exp.numControl;
    this.sugerenciasExpedientes = [];

    // Verificamos si ya se encuentra prestado en alguna ventanilla o en Titulación
    const matUpper = (exp.numControl || '').toUpperCase();
    this.prestamoConflictoDetectado =
      this.prestamosActivosGlobal.find(
        p => (p.expediente?.numControl || '').toUpperCase() === matUpper
      ) || null;

    this.cdr.detectChanges();
  }

  limpiarExpedienteSeleccionado(): void {
    this.expedienteVerificado = null;
    this.prestamoConflictoDetectado = null;
    this.terminoBusquedaExp = '';
    this.sugerenciasExpedientes = [];
    this.busquedaEjecutada = false;
    this.cdr.detectChanges();
  }

  obtenerPrestamoActivoDeSugerencia(exp: Expediente): PrestamoGlobalAdminItem | undefined {
    const mat = (exp.numControl || '').toUpperCase();
    return this.prestamosActivosGlobal.find(
      p => (p.expediente?.numControl || '').toUpperCase() === mat
    );
  }

  obtenerNombreCompleto(exp: Expediente | null): string {
    const p: any = exp?.persona || {};
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Estudiante Registrado'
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

  get formularioListoParaEmitir(): boolean {
    return Boolean(
      this.expedienteVerificado &&
        !this.prestamoConflictoDetectado &&
        this.formAsignacion.idUsuarioOperadorDestino &&
        !this.enviandoAsignacion
    );
  }

  confirmarYEnviarOtp(): void {
    if (!this.formularioListoParaEmitir || !this.expedienteVerificado) return;

    this.enviandoAsignacion = true;
    this.notificaciones.iniciarCarga(
      'Generando Firma de No Repudio OTP',
      `Encriptando token de 6 dígitos y asignando custodia de ${this.expedienteVerificado.numControl}...`
    );
    this.cdr.detectChanges();

    this.adminService
      .asignarCustodiaDirectaConNoRepudio({
        numControl: this.expedienteVerificado.numControl,
        idUsuarioOperadorDestino: this.formAsignacion.idUsuarioOperadorDestino,
        idMotivo: Number(this.formAsignacion.idMotivo) || 5,
        observacionesJefatura: this.formAsignacion.observacionesJefatura.trim()
      })
      .subscribe({
        next: res => {
          this.enviandoAsignacion = false;
          this.notificaciones.detenerCarga();
          this.notificaciones.mostrar(
            'exito',
            `Préstamo ${res.data.folio} Emitido con No Repudio`,
            `Se envió el código OTP [${res.data.otpGenerado}] a la campana de ${res.data.operadorAsignado}.`
          );
          this.custodiaAsignada.emit();
          this.cerrarModal();
        },
        error: err => {
          this.enviandoAsignacion = false;
          this.notificaciones.detenerCarga();
          this.notificaciones.mostrar(
            'error',
            'No se pudo asignar el préstamo',
            err?.error?.message || 'El expediente ya cuenta con una custodia activa.'
          );
          this.cdr.detectChanges();
        }
      });
  }

  private reiniciarEstadoModal(): void {
    this.terminoBusquedaExp = '';
    this.buscandoEnBd = false;
    this.busquedaEjecutada = false;
    this.sugerenciasExpedientes = [];
    this.expedienteVerificado = null;
    this.prestamoConflictoDetectado = null;
    this.enviandoAsignacion = false;
    this.formAsignacion.idMotivo = 5;
    this.formAsignacion.observacionesJefatura =
      'Extracción autorizada por Jefatura para cotejo normativo.';
  }

  cerrarModal(): void {
    if (!this.enviandoAsignacion) {
      this.close.emit();
    }
  }
}