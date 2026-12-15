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
  OperadorInstitucionalItem
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import { TramiteTitulacionItem } from '../../../../ServiciosActivos/titulacion.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { Expediente, CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';

export type ModoModalSoporteFinops =
  | 'RESPONDER_TICKET'
  | 'EMITIR_COMUNICADO_GLOBAL'
  | 'DESBLOQUEAR_FINOPS_RENAPO';

export interface TicketSoporteOperativoItem {
  idTicket: string;
  folioTicket: string;
  moduloOrigen: 'VENTANILLA' | 'TITULACION' | 'BOVEDA_OCR' | 'FINOPS_RENAPO';
  prioridad: 'ALTA' | 'MEDIA' | 'NORMAL';
  estado: 'PENDIENTE' | 'ATENDIDO';
  numControl: string;
  solicitante: string;
  idUsuarioSolicitante?: string;
  asunto: string;
  descripcion: string;
  fechaCreacion: Date | string;
  respuestaJefatura?: string;
}

@Component({
  selector: 'app-modal-resolucion-soporte-finops-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-resolucion-soporte-finops-admin.html',
  styleUrl: './modal-resolucion-soporte-finops-admin.scss'
})
export class ModalResolucionSoporteFinopsAdmin implements OnInit, OnDestroy, OnChanges {
  @Input() isOpen: boolean = false;
  @Input() modo: ModoModalSoporteFinops = 'RESPONDER_TICKET';
  @Input() ticketSeleccionado: TicketSoporteOperativoItem | null = null;
  @Input() tramitePreseleccionado: TramiteTitulacionItem | null = null;
  @Input() listaTramitesActivos: TramiteTitulacionItem[] = [];
  @Input() operadoresDisponibles: OperadorInstitucionalItem[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() ticketResuelto = new EventEmitter<{
    idTicket: string;
    respuesta: string;
    accionEjecutada: string;
  }>();
  @Output() comunicadoEmitido = new EventEmitter<{
    destinatario: string;
    titulo: string;
    mensaje: string;
    prioridad: 'ALTA' | 'NORMAL';
  }>();
  @Output() finopsActualizado = new EventEmitter<void>();

  private adminService = inject(AdminGobernanzaService);
  private expedienteService = inject(ExpedienteService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public procesando: boolean = false;

  // Buscador Reactivo en Base de Datos para verificar matrícula antes de actuar
  public terminoBusquedaExp: string = '';
  public buscandoEnBd: boolean = false;
  public sugerenciasExpedientes: Expediente[] = [];
  public expedienteVerificado: Expediente | null = null;
  private searchSubject$ = new Subject<string>();
  private searchSub?: Subscription;

  // Formulario Modo 1: Responder Ticket de Soporte
  public formResolucionTicket = {
    accionCorrectivaAutomatica: 'SOLO_RESPONDER' as
      | 'SOLO_RESPONDER'
      | 'LIBERAR_CANDADO_RENAPO'
      | 'PURGAR_CACHE_RAM',
    dictamenRespuesta:
      'Requerimiento atendido y autorizado por Jefatura de Servicios Escolares.'
  };

  // Formulario Modo 2: Emitir Comunicado Oficial a Campanas
  public formComunicado = {
    idOperadorDestino: 'TODOS',
    prioridad: 'ALTA' as 'ALTA' | 'NORMAL',
    tituloAlerta: 'Aviso Operativo de Jefatura • Servicios Escolares',
    mensajeInstruccion: ''
  };

  // Formulario Modo 3: Desbloqueo FinOps RENAPO
  public formFinops = {
    numControlSeleccionado: '',
    justificacionFinops:
      'Autorización extraordinaria de Jefatura para segunda consulta de CURP en Verificamex RENAPO.'
  };

  public readonly plantillasRespuestasRapidas = [
    'Candado diario RENAPO desbloqueado; ya pueden reintentar la validación en Fase 1.',
    'Custodia física liberada momentáneamente en bóveda para cotejo en Ventanilla.',
    'Privilegios sincronizados en caché RAM (LRU); favor de actualizar su estación.'
  ];

  ngOnInit(): void {
    this.searchSub = this.searchSubject$
      .pipe(
        debounceTime(260),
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
      .subscribe(lista => {
        this.buscandoEnBd = false;
        this.sugerenciasExpedientes = (lista || []).slice(0, 6);
        this.cdr.detectChanges();
      });
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      this.inicializarEstadoModal();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen && !this.procesando) {
      this.cerrarModal();
    }
  }

  private inicializarEstadoModal(): void {
    this.procesando = false;
    this.terminoBusquedaExp = '';
    this.sugerenciasExpedientes = [];
    this.expedienteVerificado = null;

    if (this.modo === 'RESPONDER_TICKET' && this.ticketSeleccionado) {
      this.formResolucionTicket = {
        accionCorrectivaAutomatica:
          this.ticketSeleccionado.moduloOrigen === 'FINOPS_RENAPO'
            ? 'LIBERAR_CANDADO_RENAPO'
            : 'SOLO_RESPONDER',
        dictamenRespuesta:
          this.ticketSeleccionado.respuestaJefatura ||
          'Requerimiento atendido y autorizado por Jefatura de Servicios Escolares.'
      };

      const mat = this.ticketSeleccionado.numControl;
      if (mat && mat !== 'GLOBAL') {
        this.expedienteService.consultarPorNumControl(mat).subscribe(exp => {
          if (exp) {
            this.expedienteVerificado = exp;
            this.cdr.detectChanges();
          }
        });
      }
    } else if (this.modo === 'EMITIR_COMUNICADO_GLOBAL') {
      this.formComunicado = {
        idOperadorDestino: 'TODOS',
        prioridad: 'ALTA',
        tituloAlerta: 'Comunicado Oficial de Jefatura • SIGAH ITD',
        mensajeInstruccion: ''
      };
    } else if (this.modo === 'DESBLOQUEAR_FINOPS_RENAPO') {
      if (this.tramitePreseleccionado?.expediente?.numControl) {
        const mat = this.tramitePreseleccionado.expediente.numControl;
        this.formFinops.numControlSeleccionado = mat;
        this.expedienteService.consultarPorNumControl(mat).subscribe(exp => {
          if (exp) {
            this.expedienteVerificado = exp;
            this.cdr.detectChanges();
          }
        });
      } else if (this.listaTramitesActivos.length > 0) {
        this.formFinops.numControlSeleccionado =
          this.listaTramitesActivos[0].expediente?.numControl || '';
      }
      this.formFinops.justificacionFinops =
        'Autorización extraordinaria de Jefatura para segunda consulta de CURP en Verificamex RENAPO.';
    }
  }

  alTeclearBusquedaExp(valor: string): void {
    this.terminoBusquedaExp = valor;
    this.searchSubject$.next(valor);
  }

  seleccionarExpedienteDeBd(exp: Expediente): void {
    this.expedienteVerificado = exp;
    this.formFinops.numControlSeleccionado = exp.numControl;
    this.terminoBusquedaExp = exp.numControl;
    this.sugerenciasExpedientes = [];
    this.cdr.detectChanges();
  }

  limpiarExpedienteVerificado(): void {
    this.expedienteVerificado = null;
    this.terminoBusquedaExp = '';
    this.sugerenciasExpedientes = [];
    this.cdr.detectChanges();
  }

  obtenerNombreCompleto(exp: Expediente | null): string {
    const p: any = exp?.persona || {};
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Titular Registrado'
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

  get formularioListo(): boolean {
    if (this.procesando) return false;
    if (this.modo === 'RESPONDER_TICKET') {
      return Boolean(
        this.ticketSeleccionado &&
          this.formResolucionTicket.dictamenRespuesta.trim().length >= 5
      );
    }
    if (this.modo === 'EMITIR_COMUNICADO_GLOBAL') {
      return Boolean(
        this.formComunicado.tituloAlerta.trim().length >= 4 &&
          this.formComunicado.mensajeInstruccion.trim().length >= 5
      );
    }
    if (this.modo === 'DESBLOQUEAR_FINOPS_RENAPO') {
      return Boolean(
        (this.expedienteVerificado?.numControl ||
          this.formFinops.numControlSeleccionado.trim()) &&
          this.formFinops.justificacionFinops.trim().length >= 5
      );
    }
    return false;
  }

  confirmarAccionModal(): void {
    if (!this.formularioListo) return;
    this.procesando = true;

    // MODO 1: RESPONDER Y RESOLVER TICKET DE SOPORTE
    if (this.modo === 'RESPONDER_TICKET' && this.ticketSeleccionado) {
      const ticket = this.ticketSeleccionado;
      const accion = this.formResolucionTicket.accionCorrectivaAutomatica;

      this.notificaciones.iniciarCarga(
        'Emitiendo Dictamen de Soporte',
        `Resolviendo ticket ${ticket.folioTicket} y notificando a la estación solicitante...`
      );

      const finalizarResolucionLocal = () => {
        this.procesando = false;
        this.notificaciones.detenerCarga();
        this.ticketResuelto.emit({
          idTicket: ticket.idTicket,
          respuesta: this.formResolucionTicket.dictamenRespuesta.trim(),
          accionEjecutada: accion
        });
        this.close.emit();
      };

      if (accion === 'LIBERAR_CANDADO_RENAPO' && ticket.numControl && ticket.numControl !== 'GLOBAL') {
        this.adminService.liberarCandadoDiarioRenapo(ticket.numControl).subscribe({
          next: () => finalizarResolucionLocal(),
          error: () => finalizarResolucionLocal()
        });
      } else if (accion === 'PURGAR_CACHE_RAM') {
        this.adminService.purgarCacheRamLru().subscribe({
          next: () => finalizarResolucionLocal(),
          error: () => finalizarResolucionLocal()
        });
      } else {
        setTimeout(() => finalizarResolucionLocal(), 280);
      }
      return;
    }

    // MODO 2: EMITIR COMUNICADO OFICIAL A CAMPANAS DE OPERADORES
    if (this.modo === 'EMITIR_COMUNICADO_GLOBAL') {
      this.notificaciones.iniciarCarga(
        'Transmitiendo Comunicado Oficial',
        'Persistiendo notificación en PostgreSQL y despachando a las campanas activas...'
      );

      this.adminService
        .emitirComunicadoGlobal({
          destinatario: this.formComunicado.idOperadorDestino,
          prioridad: this.formComunicado.prioridad,
          titulo: this.formComunicado.tituloAlerta.trim(),
          mensaje: this.formComunicado.mensajeInstruccion.trim()
        })
        .subscribe({
          next: res => {
            this.procesando = false;
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar(
              'exito',
              'Comunicado Oficial Entregado',
              res.mensaje
            );
            this.comunicadoEmitido.emit({
              destinatario: `${res.data?.totalDestinatariosNotificados || 1} estación(es)`,
              titulo: this.formComunicado.tituloAlerta.trim(),
              mensaje: this.formComunicado.mensajeInstruccion.trim(),
              prioridad: this.formComunicado.prioridad
            });
            this.close.emit();
          },
          error: err => {
            this.procesando = false;
            this.notificaciones.detenerCarga();
            const esLatencia = err?.status === 0 || err?.name === 'TimeoutError';
            this.notificaciones.mostrar(
              'error',
              esLatencia ? 'Respuesta lenta del servidor' : 'Error al transmitir comunicado',
              esLatencia
                ? 'La respuesta tardó más de lo esperado. Verifica si el comunicado ya se reflejó antes de reenviar.'
                : err?.error?.message || 'No fue posible persistir la notificación en PostgreSQL.'
            );
            this.cdr.detectChanges();
          }
        });
      return;
    }

    // MODO 3: DESBLOQUEAR CANDADO DIARIO FINOPS RENAPO
    if (this.modo === 'DESBLOQUEAR_FINOPS_RENAPO') {
      const mat = (
        this.expedienteVerificado?.numControl ||
        this.formFinops.numControlSeleccionado
      )
        .trim()
        .toUpperCase();

      this.notificaciones.iniciarCarga(
        'Liberando Candado Diario FinOps',
        `Habilitando nueva consulta oficial en Verificamex RENAPO para ${mat}...`
      );

      this.adminService.liberarCandadoDiarioRenapo(mat).subscribe({
        next: res => {
          this.procesando = false;
          this.notificaciones.detenerCarga();
          this.notificaciones.mostrar('exito', 'Candado FinOps Desbloqueado', res.mensaje);
          this.finopsActualizado.emit();
          this.close.emit();
        },
        error: err => {
          this.procesando = false;
          this.notificaciones.detenerCarga();
          this.notificaciones.mostrar(
            'error',
            'No se pudo liberar el candado',
            err?.error?.message || 'Verifica que el expediente tenga un trámite de titulación activo.'
          );
          this.cdr.detectChanges();
        }
      });
    }
  }

  cerrarModal(): void {
    if (!this.procesando) {
      this.close.emit();
    }
  }
}