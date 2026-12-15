import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  HostListener,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { of } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM
} from '../../../../ServiciosActivos/titulacion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';

@Component({
  selector: 'app-drawer-fiscalizacion-fase1',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './drawer-fiscalizacion-fase1.html',
  styleUrl: './drawer-fiscalizacion-fase1.scss'
})
export class DrawerFiscalizacionFase1 implements OnChanges {
  @Input() isOpen: boolean = false;
  @Input() tramite: TramiteTitulacionItem | null = null;
  @Input() listaTramitesDisponibles: TramiteTitulacionItem[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() tramiteSeleccionadoChange = new EventEmitter<TramiteTitulacionItem>();
  @Output() abrirVisor360 = new EventEmitter<TramiteTitulacionItem>();
  @Output() fiscalizacionCompletada = new EventEmitter<TramiteTitulacionItem>();
  @Output() abrirNuevoGatekeeper = new EventEmitter<void>();

  private titulacionService = inject(TitulacionFrontendService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public guardando: boolean = false;
  public animandoTransicionAlumno: boolean = false;
  public EstadoFSM = EstadoTitulacionFSM;

  // Selector de Expediente In-Drawer y Selección por Checkbox cuando abre vacío
  public mostrarSelectorExpediente: boolean = false;
  public terminoBusquedaInterna: string = '';
  public filtroRapidoSelector: 'FASE_1' | 'TODOS' = 'FASE_1';
  public idTramiteMarcadoCheckbox: string | null = null;

  // Checklist Normativo de los 10 Puntos de Control (Fase 1)
  public formFase1 = {
    tieneActaNacimiento: false,
    tieneCertificadoPrepa: false,
    tieneCertificadoLicenciatura: false,
    fechaTerminoPrepa: '2021-06-30',
    fechaIngresoItd: '2021-08-16',
    servicioSocial: true,
    residenciaProfesional: true,
    inglesB1: true,
    actividadesComplementarias: false,
    noAdeudoLaboratorios: false,
    noAdeudoBiblioteca: false,
    noAdeudoFinanzas: false
  };

  @HostListener('document:keydown.escape')
  onEscapePress(): void {
    if (this.isOpen && !this.guardando) {
      if (this.mostrarSelectorExpediente && this.tramite) {
        this.mostrarSelectorExpediente = false;
      } else {
        this.cerrarDrawer();
      }
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      // Si la lista de disponibles viene vacía desde algún padre, la hidratamos automáticamente
      if (!this.listaTramitesDisponibles || this.listaTramitesDisponibles.length === 0) {
        this.titulacionService.listarTramitesActivos().subscribe(lista => {
          this.listaTramitesDisponibles = lista || [];
          this.cdr.detectChanges();
        });
      }

      if (!this.tramite) {
        this.idTramiteMarcadoCheckbox = null;
        this.mostrarSelectorExpediente = false;
      }
    }

    if (changes['tramite'] && this.tramite) {
      this.idTramiteMarcadoCheckbox = this.tramite.idTramite;
      this.hidratarFormularioConAnimacion(this.tramite);
    }
  }

  // =========================================================
  // 1. SELECCIÓN MEDIANTE CHECKBOX CUANDO NO HAY EXPEDIENTE ACTIVO
  // =========================================================
  toggleCheckboxCandidato(item: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    this.idTramiteMarcadoCheckbox =
      this.idTramiteMarcadoCheckbox === item.idTramite ? null : item.idTramite;
    this.cdr.detectChanges();
  }

  confirmarSeleccionPorCheckbox(): void {
    if (!this.idTramiteMarcadoCheckbox) return;
    const elegido = this.listaTramitesDisponibles.find(
      t => t.idTramite === this.idTramiteMarcadoCheckbox
    );
    if (elegido) {
      this.seleccionarTramiteDesdeDrawer(elegido, true);
    }
  }

  toggleSelectorExpediente(): void {
    this.mostrarSelectorExpediente = !this.mostrarSelectorExpediente;
    if (this.mostrarSelectorExpediente) {
      this.terminoBusquedaInterna = '';
    }
    this.cdr.detectChanges();
  }

  seleccionarTramiteDesdeDrawer(
    nuevoTramite: TramiteTitulacionItem,
    cerrarBuscador: boolean = true
  ): void {
    this.tramite = nuevoTramite;
    this.idTramiteMarcadoCheckbox = nuevoTramite.idTramite;
    if (cerrarBuscador) {
      this.mostrarSelectorExpediente = false;
    }
    this.hidratarFormularioConAnimacion(nuevoTramite);
    this.tramiteSeleccionadoChange.emit(nuevoTramite);
  }

  get colaFase1Rapida(): TramiteTitulacionItem[] {
    return (this.listaTramitesDisponibles || []).filter(
      t =>
        t.estatusActual === EstadoTitulacionFSM.PASO_1_REGISTRO ||
        t.estatusActual === EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS
    );
  }

  get tramitesFiltradosEnSelector(): TramiteTitulacionItem[] {
    let base =
      this.filtroRapidoSelector === 'FASE_1'
        ? this.colaFase1Rapida
        : [...(this.listaTramitesDisponibles || [])];

    if (this.terminoBusquedaInterna.trim()) {
      const q = this.terminoBusquedaInterna.trim().toLowerCase();
      base = base.filter(t => {
        const mat = (t.expediente?.numControl || '').toLowerCase();
        const fol = (t.folio || '').toLowerCase();
        const nom = this.obtenerNombrePorTramite(t).toLowerCase();
        return mat.includes(q) || fol.includes(q) || nom.includes(q);
      });
    }
    return base.slice(0, 10);
  }

  private hidratarFormularioConAnimacion(t: TramiteTitulacionItem): void {
    this.animandoTransicionAlumno = true;
    const reqs = t.expediente?.titulacion;
    const meta = t.pagosConciliados;

    this.formFase1 = {
      tieneActaNacimiento: reqs?.tieneActaNacimiento ?? false,
      tieneCertificadoPrepa: reqs?.tieneCertificadoPrepa ?? false,
      tieneCertificadoLicenciatura: reqs?.tieneCertificadoLicenciatura ?? false,
      fechaTerminoPrepa: meta?.fechaTerminoBachillerato || '2021-06-30',
      fechaIngresoItd: meta?.fechaIngresoItd || '2021-08-16',
      servicioSocial: reqs?.servicioSocial ?? true,
      residenciaProfesional: reqs?.residenciaProfesional ?? true,
      inglesB1: reqs?.inglesB1 ?? true,
      actividadesComplementarias: reqs?.actividadesComplementarias ?? true,
      noAdeudoLaboratorios: meta?.noAdeudoLaboratorios ?? false,
      noAdeudoBiblioteca: meta?.noAdeudoBiblioteca ?? false,
      noAdeudoFinanzas: meta?.noAdeudoFinanzas ?? false
    };

    this.cdr.detectChanges();
    setTimeout(() => {
      this.animandoTransicionAlumno = false;
      this.cdr.detectChanges();
    }, 320);
  }

  // =========================================================
  // 2. REGLAS NORMATIVAS Y PREVENCIÓN DE INVASIÓN DE CICLOS
  // =========================================================
  get existeInvasionDeCiclos(): boolean {
    if (!this.formFase1.fechaTerminoPrepa || !this.formFase1.fechaIngresoItd) return false;
    return (
      new Date(this.formFase1.fechaTerminoPrepa).getTime() >=
      new Date(this.formFase1.fechaIngresoItd).getTime()
    );
  }

  get diasDiferenciaCiclos(): number {
    if (!this.formFase1.fechaTerminoPrepa || !this.formFase1.fechaIngresoItd) return 0;
    const diff =
      new Date(this.formFase1.fechaIngresoItd).getTime() -
      new Date(this.formFase1.fechaTerminoPrepa).getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  }

  get totalRequisitosMarcados(): number {
    const f = this.formFase1;
    const checks = [
      f.tieneActaNacimiento,
      f.tieneCertificadoPrepa,
      f.tieneCertificadoLicenciatura,
      f.servicioSocial,
      f.residenciaProfesional,
      f.inglesB1,
      f.actividadesComplementarias,
      f.noAdeudoLaboratorios,
      f.noAdeudoBiblioteca,
      f.noAdeudoFinanzas
    ];
    return checks.filter(Boolean).length;
  }

  get porcentajeChecklistFase1(): number {
    return Math.round((this.totalRequisitosMarcados / 10) * 100);
  }

  get strokeDashoffsetAnillo(): number {
    const circunferencia = 138.2;
    return circunferencia - (this.porcentajeChecklistFase1 / 100) * circunferencia;
  }

  get puedePromoverAFase2(): boolean {
    return this.totalRequisitosMarcados === 10 && !this.existeInvasionDeCiclos;
  }

  marcarTodoVerificado(): void {
    this.formFase1 = {
      ...this.formFase1,
      tieneActaNacimiento: true,
      tieneCertificadoPrepa: true,
      tieneCertificadoLicenciatura: true,
      servicioSocial: true,
      residenciaProfesional: true,
      inglesB1: true,
      actividadesComplementarias: true,
      noAdeudoLaboratorios: true,
      noAdeudoBiblioteca: true,
      noAdeudoFinanzas: true
    };
    this.cdr.detectChanges();
  }

  obtenerNombrePorTramite(t: TramiteTitulacionItem | null): string {
    const p = (t?.expediente?.persona as any) || {};
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Egresado Registrado'
    );
  }

  obtenerIniciales(t: TramiteTitulacionItem | null): string {
    const p = t?.expediente?.persona;
    const n = p?.nombre?.charAt(0) || 'I';
    const a = p?.primerApellido?.charAt(0) || 'T';
    return `${n}${a}`.toUpperCase();
  }

  obtenerCarreraLimpia(t?: TramiteTitulacionItem | null): string {
    const objetivo = t || this.tramite;
    const c: any = objetivo?.expediente?.carrera;
    if (!c) return 'Ingeniería ITD';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  // =========================================================
  // 3. PROMOCIÓN ENCADENADA A FASE 2 (SALE DE FISCALIZACIÓN AL CUMPLIR 10/10)
  // =========================================================
  guardarYPromoverFase1(): void {
    if (!this.tramite || this.guardando) return;

    if (this.existeInvasionDeCiclos) {
      this.notificaciones.mostrar(
        'error',
        'Bloqueo Legal: Invasión de Ciclos',
        'La fecha de término de bachillerato debe ser estrictamente anterior al ingreso al ITD.'
      );
      return;
    }

    const numControl = this.tramite.expediente?.numControl;
    if (!numControl) return;

    this.guardando = true;
    this.cdr.detectChanges();

    const metadatosFase1 = {
      fechaTerminoBachillerato: this.formFase1.fechaTerminoPrepa,
      fechaIngresoItd: this.formFase1.fechaIngresoItd,
      cicloLegalValido: !this.existeInvasionDeCiclos,
      noAdeudoLaboratorios: this.formFase1.noAdeudoLaboratorios,
      noAdeudoBiblioteca: this.formFase1.noAdeudoBiblioteca,
      noAdeudoFinanzas: this.formFase1.noAdeudoFinanzas
    };

    const estadoActual = this.tramite.estatusActual as EstadoTitulacionFSM;
    const idTramite = this.tramite.idTramite;

    // Si ya tiene los 10/10 requisitos validados, garantizamos que llegue a PASO_4_PAGO_EXAMEN (Fase 2)
    // respetando las transiciones del DAG en FSM_Titulacion.ts (1 -> 3 -> 4)
    this.titulacionService
      .actualizarRequisitosFase1(numControl, this.formFase1)
      .pipe(
        switchMap(() => {
          if (this.puedePromoverAFase2) {
            if (estadoActual === EstadoTitulacionFSM.PASO_1_REGISTRO) {
              return this.titulacionService
                .avanzarFaseFSM(idTramite, EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS, metadatosFase1)
                .pipe(
                  switchMap(() =>
                    this.titulacionService.avanzarFaseFSM(
                      idTramite,
                      EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN,
                      metadatosFase1
                    )
                  )
                );
            }
            return this.titulacionService.avanzarFaseFSM(
              idTramite,
              EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN,
              metadatosFase1
            );
          } else {
            // Avance parcial (< 10 requisitos): se guarda en PASO_3_TRIAGE_DOCS (25%) dentro de Fase 1
            if (estadoActual === EstadoTitulacionFSM.PASO_1_REGISTRO) {
              return this.titulacionService.avanzarFaseFSM(
                idTramite,
                EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS,
                metadatosFase1
              );
            }
            return of({
              ...this.tramite!,
              pagosConciliados: {
                ...(this.tramite!.pagosConciliados || {}),
                numeroActa: this.tramite!.pagosConciliados?.numeroActa ?? '',
                folioTituloProfesional:
                  this.tramite!.pagosConciliados?.folioTituloProfesional ?? '',
                ...metadatosFase1
              }
            });
          }
        })
      )
      .subscribe({
        next: tramiteActualizado => {
          this.guardando = false;
          if (this.puedePromoverAFase2) {
            this.notificaciones.mostrar(
              'exito',
              '¡Promovido a Fase 2 (No Inconveniencia)!',
              `El expediente ${numControl} completó el 100% de la Fiscalización Documental y pasó a Fase 2.`
            );
          } else {
            this.notificaciones.mostrar(
              'info',
              'Avance Parcial Guardado en Fase 1',
              `Se registraron ${this.totalRequisitosMarcados}/10 puntos normativos para la matrícula ${numControl}.`
            );
          }
          this.fiscalizacionCompletada.emit(tramiteActualizado as any);
          this.close.emit();
        },
        error: err => {
          this.guardando = false;
          this.notificaciones.mostrar(
            'error',
            'Transición Rechazada',
            err?.error?.message || 'Verifica el estado actual en la Máquina de Estados.'
          );
          this.cdr.detectChanges();
        }
      });
  }

  solicitarAperturaVisor360(): void {
    if (this.tramite) {
      this.abrirVisor360.emit(this.tramite);
    }
  }

  irANuevoGatekeeper(): void {
    this.close.emit();
    this.abrirNuevoGatekeeper.emit();
  }

  cerrarDrawer(): void {
    if (!this.guardando) {
      this.close.emit();
    }
  }
}