import { Component, EventEmitter, Output, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, tap } from 'rxjs/operators';

import { Expediente } from '../../../../ModelosActivos/ModelosAplicacion.model';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM
} from '../../../../ServiciosActivos/titulacion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';

@Component({
  selector: 'app-modal-iniciar-tramite',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-iniciar-tramite.html',
  styleUrl: './modal-iniciar-tramite.scss'
})
export class ModalIniciarTramite implements OnInit, OnDestroy {
  @Output() close = new EventEmitter<void>();
  @Output() tramiteIniciado = new EventEmitter<TramiteTitulacionItem>();

  private expedienteService = inject(ExpedienteService);
  private titulacionService = inject(TitulacionFrontendService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public terminoBusqueda: string = '';
  public esperandoTemporizador: boolean = false;
  public buscando: boolean = false;
  public procesando: boolean = false;

  public resultados: Expediente[] = [];
  public tramitesActivosMap = new Map<string, TramiteTitulacionItem>();
  public candidato: (Expediente & { titulacion?: any }) | null = null;
  public tramiteExistenteDelCandidato: TramiteTitulacionItem | null = null;

  public prestamosActivosSet = new Set<string>();

  public creditosGatekeeper = {
    inglesB1: false,
    servicioSocial: false,
    residenciaProfesional: false
  };

  private buscador$ = new Subject<string>();
  private sub?: Subscription;

  ngOnInit(): void {
    // 1. Cargamos los trámites activos para detectar amigablemente si una matrícula ya está en proceso
    this.titulacionService.listarTramitesActivos().subscribe(lista => {
      this.tramitesActivosMap.clear();
      (lista || []).forEach(t => {
        const mat = (t.expediente?.numControl || '').toUpperCase();
        if (mat && t.estatusActual !== EstadoTitulacionFSM.FINALIZADO_ENTREGADO) {
          this.tramitesActivosMap.set(mat, t);
        }
      });
      this.cdr.detectChanges();
    });

    // 2. Buscador reactivo con temporizador de 3 segundos
    this.sub = this.buscador$
      .pipe(
        debounceTime(3000),
        distinctUntilChanged(),
        tap(() => {
          this.esperandoTemporizador = false;
          this.buscando = true;
          this.candidatoEstaPrestadoEnVentanilla
          this.cdr.detectChanges();
        }),
        switchMap(term =>
          this.expedienteService.buscarExpedientes({ termino: term }).pipe(catchError(() => of([])))
        )
      )
      .subscribe(lista => {
        this.resultados = (lista || []).slice(0, 5);
        this.buscando = false;
        this.cdr.detectChanges();
      });
  }

  get candidatoEstaPrestadoEnVentanilla(): boolean {
    if (!this.candidato) return false;
    const est = String(this.candidato.estatus || '').toUpperCase();
    const tienePrestamoAbierto = Array.isArray((this.candidato as any).prestamos) &&
      (this.candidato as any).prestamos.some((p: any) => !p.fechaRetorno);
    return (
      est.includes('TRANSITO') ||
      est.includes('PRESTAMO') ||
      est.includes('CUSTODIA') ||
      tienePrestamoAbierto
    );
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  alEscribir(valor: string): void {
    this.terminoBusqueda = valor;
    const limpio = valor.trim();
    if (limpio.length < 2) {
      this.esperandoTemporizador = false;
      this.resultados = [];
      this.cdr.detectChanges();
      return;
    }
    this.esperandoTemporizador = true;
    this.cdr.detectChanges();
    this.buscador$.next(limpio);
  }

  buscarAhora(): void {
    const limpio = this.terminoBusqueda.trim();
    if (limpio.length < 2 || this.buscando) return;
    this.esperandoTemporizador = false;
    this.buscando = true;
    this.cdr.detectChanges();

    this.expedienteService
      .buscarExpedientes({ termino: limpio })
      .pipe(catchError(() => of([])))
      .subscribe(lista => {
        this.resultados = (lista || []).slice(0, 5);
        this.buscando = false;
        this.cdr.detectChanges();
      });
  }

  obtenerTramiteActivoPorMatricula(numControl: string): TramiteTitulacionItem | undefined {
    return this.tramitesActivosMap.get((numControl || '').toUpperCase());
  }

  seleccionarCandidato(exp: Expediente & { titulacion?: any }): void {
    this.candidato = exp;

    this.candidatoEstaPrestadoEnVentanilla; // Actualiza el estado de prestamosActivosSet
    this.resultados = [];
    this.tramiteExistenteDelCandidato =
      this.obtenerTramiteActivoPorMatricula(exp.numControl) || null;

    this.creditosGatekeeper = {
      inglesB1: Boolean(exp.titulacion?.inglesB1),
      servicioSocial: Boolean(exp.titulacion?.servicioSocial),
      residenciaProfesional: Boolean(exp.titulacion?.residenciaProfesional)
    };
    this.cdr.detectChanges();
  }

  cambiarCandidato(): void {
    this.candidato = null;
    this.tramiteExistenteDelCandidato = null;
    this.terminoBusqueda = '';
    this.resultados = [];
    this.cdr.detectChanges();
  }

  get gatekeeperListo(): boolean {
    return (
      !!this.candidato &&
      !this.tramiteExistenteDelCandidato &&
      !this.candidatoEstaPrestadoEnVentanilla &&
      this.creditosGatekeeper.inglesB1 &&
      this.creditosGatekeeper.servicioSocial &&
      this.creditosGatekeeper.residenciaProfesional
    );
  }

  obtenerNombreCompleto(exp: Expediente): string {
    const p = exp.persona;
    return (
      [p?.nombre, p?.primerApellido, p?.segundoApellido]
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Egresado Registrado'
    );
  }

  irAlTramiteExistente(): void {
    if (!this.tramiteExistenteDelCandidato) return;
    this.notificaciones.mostrar(
      'info',
      'Expediente en Proceso de Titulación',
      `Se enfocó el trámite activo ${this.tramiteExistenteDelCandidato.folio} (${this.tramiteExistenteDelCandidato.progresoPorcentaje}%).`
    );
    this.tramiteIniciado.emit(this.tramiteExistenteDelCandidato);
    this.close.emit();
  }

  confirmarEIniciarFSM(): void {
    if (!this.candidato || !this.gatekeeperListo || this.procesando) return;
    this.procesando = true;
    this.cdr.detectChanges();

    const numControl = this.candidato.numControl;

    this.titulacionService
      .actualizarRequisitosFase1(numControl, this.creditosGatekeeper)
      .pipe(switchMap(() => this.titulacionService.iniciarTramiteGatekeeper(numControl)))
      .subscribe({
        next: nuevoTramite => {
          this.procesando = false;
          this.notificaciones.mostrar(
            'exito',
            'Instancia FSM Inicializada',
            `Folio ${nuevoTramite.folio} registrado en PASO_1_REGISTRO (12.5%).`
          );
          this.tramiteIniciado.emit(nuevoTramite);
          this.close.emit();
        },
        error: () => {
          // El interceptor global o el pre-detector amigable ya informan al operador sin duplicar toasts
          this.procesando = false;
          this.cdr.detectChanges();
        }
      });
  }

  cerrar(): void {
    if (!this.procesando) this.close.emit();
  }
}