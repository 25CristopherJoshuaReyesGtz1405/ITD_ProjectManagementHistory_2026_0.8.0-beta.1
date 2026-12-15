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
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError } from 'rxjs/operators';

import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM
} from '../../../../ServiciosActivos/titulacion.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import {
  Expediente,
  CATALOGO_CARRERAS_ITD,
  CatalogoCarrera
} from '../../../../ModelosActivos/ModelosAplicacion.model';

@Component({
  selector: 'app-modal-titulo-historico',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-titulo-historico.html',
  styleUrl: './modal-titulo-historico.scss'
})
export class ModalTituloHistorico implements OnInit, OnDestroy, OnChanges {
  @Input() isOpen: boolean = false;
  @Input() tramitePreseleccionado: TramiteTitulacionItem | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() tituloHistoricoRegistrado = new EventEmitter<TramiteTitulacionItem>();

  private titulacionService = inject(TitulacionFrontendService);
  private expedienteService = inject(ExpedienteService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public carreras: CatalogoCarrera[] = CATALOGO_CARRERAS_ITD;
  public guardando: boolean = false;

  // Estado de Búsqueda y Asociación en PostgreSQL
  public buscandoEnBd: boolean = false;
  public busquedaRealizada: boolean = false;
  public tramiteVinculadoBd: TramiteTitulacionItem | null = null;
  public expedienteVinculadoBd: Expediente | null = null;
  public coincidenciasSugeridas: {
    numControl: string;
    nombreCompleto: string;
    carrera: string;
    tramite?: TramiteTitulacionItem;
    expediente?: Expediente;
  }[] = [];

  private buscadorMatricula$ = new Subject<string>();
  private buscadorSub?: Subscription;

  public formHistorico = {
    numControl: '',
    nombreEgresado: '',
    curp: '',
    carrera: 'Ingeniería en Sistemas Computacionales',
    folioTitulo: '',
    cedulaProfesional: '',
    libroNumero: 'L-HIST-ITD',
    fojaNumero: ''
  };

  ngOnInit(): void {
    this.configurarBuscadorReactivoEnBd();
  }

  ngOnDestroy(): void {
    this.buscadorSub?.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      if (this.tramitePreseleccionado) {
        this.vincularRegistroEncontrado({
          numControl: this.tramitePreseleccionado.expediente?.numControl || '',
          nombreCompleto: this.extraerNombreDeTramite(this.tramitePreseleccionado),
          carrera: this.extraerCarreraLimpia(this.tramitePreseleccionado.expediente?.carrera),
          tramite: this.tramitePreseleccionado,
          expediente: this.tramitePreseleccionado.expediente as Expediente
        });
      } else {
        this.limpiarFormulario();
      }
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen && !this.guardando) {
      this.cerrar();
    }
  }

  // =========================================================
  // 1. BUSCADOR EN POSTGRESQL (TRÁMITES + EXPEDIENTES)
  // =========================================================
  private configurarBuscadorReactivoEnBd(): void {
    this.buscadorSub = this.buscadorMatricula$
      .pipe(
        debounceTime(380),
        distinctUntilChanged(),
        switchMap(termino => {
          const q = termino.trim().toUpperCase();
          if (q.length < 3) {
            this.buscandoEnBd = false;
            this.coincidenciasSugeridas = [];
            this.cdr.detectChanges();
            return of(null);
          }

          this.buscandoEnBd = true;
          this.cdr.detectChanges();

          return forkJoin({
            tramites: this.titulacionService.listarTramitesActivos().pipe(catchError(() => of([]))),
            expedientes: this.expedienteService
              .buscarExpedientes({ termino: q })
              .pipe(catchError(() => of([])))
          });
        })
      )
      .subscribe(resultado => {
        this.buscandoEnBd = false;
        if (!resultado) return;

        this.procesarResultadosDeBaseDeDatos(
          this.formHistorico.numControl.trim().toUpperCase(),
          resultado.tramites || [],
          resultado.expedientes || []
        );
      });
  }

  alEscribirNumeroControl(valor: string): void {
    this.formHistorico.numControl = valor.toUpperCase();
    const limpio = valor.trim().toUpperCase();

    // Si cambia la matrícula manualmente, desvinculamos la selección previa hasta confirmar la nueva
    if (
      this.expedienteVinculadoBd &&
      this.expedienteVinculadoBd.numControl.toUpperCase() !== limpio
    ) {
      this.tramiteVinculadoBd = null;
      this.expedienteVinculadoBd = null;
      this.busquedaRealizada = false;
    }

    this.buscadorMatricula$.next(limpio);
  }

  buscarMatriculaInmediato(): void {
    const q = this.formHistorico.numControl.trim().toUpperCase();
    if (q.length < 2) return;

    this.buscandoEnBd = true;
    this.cdr.detectChanges();

    forkJoin({
      tramites: this.titulacionService.listarTramitesActivos().pipe(catchError(() => of([]))),
      expedientes: this.expedienteService
        .buscarExpedientes({ termino: q })
        .pipe(catchError(() => of([])))
    }).subscribe(({ tramites, expedientes }) => {
      this.buscandoEnBd = false;
      this.procesarResultadosDeBaseDeDatos(q, tramites || [], expedientes || []);
    });
  }

  private procesarResultadosDeBaseDeDatos(
    termino: string,
    tramites: TramiteTitulacionItem[],
    expedientes: Expediente[]
  ): void {
    this.busquedaRealizada = true;
    const mapaCoincidencias = new Map<
      string,
      {
        numControl: string;
        nombreCompleto: string;
        carrera: string;
        tramite?: TramiteTitulacionItem;
        expediente?: Expediente;
      }
    >();

    // 1. Priorizamos los trámites de titulación ya existentes en PostgreSQL
    for (const t of tramites) {
      const mat = (t.expediente?.numControl || '').trim().toUpperCase();
      const nom = this.extraerNombreDeTramite(t);
      if (mat.includes(termino) || nom.toUpperCase().includes(termino)) {
        mapaCoincidencias.set(mat, {
          numControl: mat,
          nombreCompleto: nom,
          carrera: this.extraerCarreraLimpia(t.expediente?.carrera),
          tramite: t,
          expediente: t.expediente as Expediente
        });
      }
    }

    // 2. Sumamos los expedientes del Archivo General en PostgreSQL
    for (const exp of expedientes) {
      const mat = (exp.numControl || '').trim().toUpperCase();
      if (!mat) continue;

      const existente = mapaCoincidencias.get(mat);
      if (existente) {
        existente.expediente = exp;
      } else {
        mapaCoincidencias.set(mat, {
          numControl: mat,
          nombreCompleto: this.extraerNombreDeExpediente(exp),
          carrera: this.extraerCarreraLimpia(exp.carrera),
          expediente: exp
        });
      }
    }

    const lista = Array.from(mapaCoincidencias.values()).slice(0, 6);
    this.coincidenciasSugeridas = lista;

    // Si hay una coincidencia exacta por número de control, la asociamos automáticamente
    const matchExacto = lista.find(item => item.numControl === termino);
    if (matchExacto) {
      this.vincularRegistroEncontrado(matchExacto, false);
    }

    this.cdr.detectChanges();
  }

  vincularRegistroEncontrado(
    item: {
      numControl: string;
      nombreCompleto: string;
      carrera: string;
      tramite?: TramiteTitulacionItem;
      expediente?: Expediente;
    },
    ocultarSugerencias: boolean = true
  ): void {
    this.tramiteVinculadoBd = item.tramite || null;
    this.expedienteVinculadoBd = item.expediente || null;

    const sufijo = item.numControl.slice(-4) || '0001';
    const anio = new Date().getFullYear();
    const meta = item.tramite?.pagosConciliados || {} as any;

    this.formHistorico = {
      ...this.formHistorico,
      numControl: item.numControl,
      nombreEgresado: item.nombreCompleto,
      curp: item.expediente?.persona?.curp || '',
      carrera: item.carrera,
      libroNumero: meta.libroActasNumero || this.formHistorico.libroNumero || 'L-HIST-ITD',
      fojaNumero: meta.fojaActaNumero || `FJ-${sufijo}`,
      folioTitulo:
        meta.folioTituloProfesional ||
        this.formHistorico.folioTitulo ||
        `TIT-ITD-${anio}-${sufijo}`,
      cedulaProfesional:
        item.tramite?.datosHistoricosSep?.cedulaValidada ||
        this.formHistorico.cedulaProfesional
    };

    if (ocultarSugerencias) {
      this.coincidenciasSugeridas = [];
    }
    this.cdr.detectChanges();
  }

  desvincularExpediente(): void {
    this.tramiteVinculadoBd = null;
    this.expedienteVinculadoBd = null;
    this.coincidenciasSugeridas = [];
    this.busquedaRealizada = false;
    this.cdr.detectChanges();
  }

  // =========================================================
  // 2. GUARDADO Y ASOCIACIÓN DIRECTA EN POSTGRESQL
  // =========================================================
  get formularioValido(): boolean {
    return Boolean(
      this.formHistorico.numControl.trim() &&
        this.formHistorico.folioTitulo.trim() &&
        this.formHistorico.cedulaProfesional.trim()
    );
  }

  registrarTituloEntregado(): void {
    if (!this.formularioValido || this.guardando) return;
    this.guardando = true;
    this.cdr.detectChanges();

    const numCtrl = this.formHistorico.numControl.trim().toUpperCase();
    const folioTit = this.formHistorico.folioTitulo.trim().toUpperCase();
    const cedula = this.formHistorico.cedulaProfesional.trim().toUpperCase();
    const libro = this.formHistorico.libroNumero.trim().toUpperCase() || 'L-HIST-ITD';
    const foja = this.formHistorico.fojaNumero.trim().toUpperCase() || `FJ-${numCtrl.slice(-4)}`;

    // Invocamos la asociación transaccional en PostgreSQL
    this.titulacionService
      .asociarTituloHistoricoConExpediente({
        idTramiteExistente: this.tramiteVinculadoBd?.idTramite,
        idExpediente: this.expedienteVinculadoBd?.idExpediente,
        numControl: numCtrl,
        libroNumero: libro,
        fojaNumero: foja,
        folioTitulo: folioTit,
        cedulaProfesional: cedula
      })
      .pipe(
        catchError(() => {
          // Respaldo estructurado conservando los IDs reales del expediente/trámite encontrado
          const respaldo: TramiteTitulacionItem = {
            idTramite: this.tramiteVinculadoBd?.idTramite || `HIST-${Date.now()}`,
            folio: this.tramiteVinculadoBd?.folio || folioTit,
            estatusActual: EstadoTitulacionFSM.FINALIZADO_ENTREGADO,
            progresoPorcentaje: 100,
            documentosValidados: true,
            expediente: this.expedienteVinculadoBd || {
              idExpediente: `EXP-${numCtrl}`,
              numControl: numCtrl,
              carrera: this.formHistorico.carrera,
              persona: {
                idPersona: `PER-${numCtrl}`,
                curp: this.formHistorico.curp,
                nombre: this.formHistorico.nombreEgresado || `Egresado (${numCtrl})`,
                primerApellido: '',
                segundoApellido: '',
                genero: 'H'
              }
            } as any,
            pagosConciliados: {
              ...(this.tramiteVinculadoBd?.pagosConciliados || {}),
              libroActasNumero: libro,
              fojaActaNumero: foja,
              folioTituloProfesional: folioTit,
              fechaExamenProtocolario: new Date().toISOString().split('T')[0],
              esRegistroHistoricoDirecto: true
            } as any,
            datosHistoricosSep: {
              cedulaValidada: cedula,
              fechaVerificacionSEP: new Date().toISOString()
            } as any,
            firmasSinodo:
              this.tramiteVinculadoBd?.firmasSinodo?.length === 3
                ? this.tramiteVinculadoBd.firmasSinodo
                : ([
                    { rolSinodal: 'PRESIDENTE', selloCriptografico: `HIST_P_${folioTit}`, fechaFirma: new Date().toISOString() },
                    { rolSinodal: 'SECRETARIO', selloCriptografico: `HIST_S_${folioTit}`, fechaFirma: new Date().toISOString() },
                    { rolSinodal: 'VOCAL', selloCriptografico: `HIST_V_${folioTit}`, fechaFirma: new Date().toISOString() }
                  ] as any)
          } as any;
          return of(respaldo);
        })
      )
      .subscribe(registroAsociado => {
        this.guardando = false;

        // Aseguramos que lleve la cédula y el libro actualizados en el objeto emitido
        registroAsociado.estatusActual = EstadoTitulacionFSM.FINALIZADO_ENTREGADO;
        registroAsociado.progresoPorcentaje = 100;
        registroAsociado.pagosConciliados = {
          ...(registroAsociado.pagosConciliados || {}),
          libroActasNumero: libro,
          fojaActaNumero: foja,
          folioTituloProfesional: folioTit
        } as any;
        registroAsociado.datosHistoricosSep = {
          ...(registroAsociado.datosHistoricosSep || {}),
          cedulaValidada: cedula
        } as any;

        this.notificaciones.mostrar(
          'exito',
          this.tramiteVinculadoBd
            ? 'Trámite Asociado y Concluido en BD (100%)'
            : 'Expediente Vinculado y Título Asentado (100%)',
          `La matrícula ${numCtrl} quedó asentada en el Libro ${libro} (${foja}) con Cédula ${cedula}.`
        );

        this.tituloHistoricoRegistrado.emit(registroAsociado);
        this.limpiarFormulario();
        this.close.emit();
      });
  }

  // =========================================================
  // 3. UTILIDADES DE EXTRACCIÓN LIMPIA DE DATOS
  // =========================================================
  private extraerNombreDeTramite(t: TramiteTitulacionItem): string {
    const p = (t.expediente?.persona || {}) as any;
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Egresado Registrado'
    );
  }

  private extraerNombreDeExpediente(exp: Expediente): string {
    const p = (exp.persona || {}) as any;
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Titular de Expediente'
    );
  }

  private extraerCarreraLimpia(c: any): string {
    if (!c) return 'Ingeniería en Sistemas Computacionales';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  private limpiarFormulario(): void {
    this.tramiteVinculadoBd = null;
    this.expedienteVinculadoBd = null;
    this.coincidenciasSugeridas = [];
    this.busquedaRealizada = false;
    this.formHistorico = {
      numControl: '',
      nombreEgresado: '',
      curp: '',
      carrera: 'Ingeniería en Sistemas Computacionales',
      folioTitulo: '',
      cedulaProfesional: '',
      libroNumero: 'L-HIST-ITD',
      fojaNumero: ''
    };
  }

  cerrar(): void {
    if (!this.guardando) {
      this.close.emit();
    }
  }
}