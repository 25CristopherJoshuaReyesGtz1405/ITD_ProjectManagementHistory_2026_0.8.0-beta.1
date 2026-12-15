import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef,
  HostListener
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { EstacionActoProtocolarioFase3 } from '../../ModuloComponentes/modal-fase3-acto-protocolario/estacion-acto-protocolario-fase3';
import { ModalAsentarActaLibro } from '../../ModuloComponentes/modal-asentar-acta-libro/modal-asentar-acta-libro';
import { ModalTituloHistorico } from '../../ModuloComponentes/modal-titulo-historico/modal-titulo-historico';

import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM,
  FirmaSinodalItem
} from '../../../../ServiciosActivos/titulacion.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import {
  Expediente,
  PerfilUsuarioDTO,
  CATALOGO_CARRERAS_ITD,
  CatalogoCarrera
} from '../../../../ModelosActivos/ModelosAplicacion.model';
import { ComponenteConCambiosPendientes, protegerRecargaVentana } from '../../../../ConfiguracionesActivas/GuardiaActivo/cambios-sin-guardar.guard';

export interface NodoRubroFase3 {
  numero: number;
  titulo: string;
  icono: string;
  completado: boolean;
}

export interface ResumenParticipacionDocente {
  nombreDocente: string;
  totalActas: number;
  comoPresidente: number;
  comoSecretario: number;
  comoVocal: number;
  comoSuplente: number;
}

type ResultadoEntregaLote =
  | { ok: true; numControl: string }
  | { ok: false; numControl: string; motivo: string };

@Component({
  selector: 'app-panel-sinodal-actas',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    DrawerExpedienteDetalle,
    EstacionActoProtocolarioFase3,
    ModalAsentarActaLibro,
    ModalTituloHistorico
  ],
  templateUrl: './panel-sinodal-actas.html',
  styleUrl: './panel-sinodal-actas.scss',
  providers: [DatePipe]
})
export class PanelSinodalActas implements OnInit, ComponenteConCambiosPendientes {
  private titulacionService = inject(TitulacionFrontendService);
  private impresionService = inject(ImpresionService);
  private notificaciones = inject(NotificacionesService);
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  private readonly STORAGE_HIST_KEY = 'sigah_titulos_historicos_entregados_v1';

  public usuario$: PerfilUsuarioDTO | null;
  public today: Date = new Date();
  public EstadoFSM = EstadoTitulacionFSM;
  public catalogoCarreras: CatalogoCarrera[] = CATALOGO_CARRERAS_ITD;

  // Lista exclusiva de trámites en Fase 3 y Expediente enfocado en la Barra Dinámica
  public listaTramitesFase3: TramiteTitulacionItem[] = [];
  public tramiteActivoBarra: TramiteTitulacionItem | null = null;
  public seleccionMasiva: TramiteTitulacionItem[] = [];
  public actasProcesandoSet = new Set<string>();
  public procesandoLoteMasivo: boolean = false;
  public estaCargando: boolean = true;
  public animarCambioLista: boolean = false;

  // Toolbar: Omnibuscador (Matrícula / Alumno / Libro / Docente), Carrera y Filtros
  public terminoBusqueda: string = '';
  public carreraFiltro: string = 'TODAS';
  public docenteFiltro: string = 'TODOS';
  public modoLectorQrActivo: boolean = false;
  public soloPendientesFirma: boolean = false;
  public filtroEtapa:
    | 'TODOS'
    | 'PROGRAMADOS_006_03'
    | 'QUORUM_SHA256'
    | 'TRAMITE_SEP'
    | 'ENTREGADOS' = 'TODOS';

  // Contadores Animados para los 4 KPIs Superiores
  public kpisAnimados = {
    actosProgramados: 0,
    enQuorumSinodal: 0,
    enValidacionSep: 0,
    titulosEntregados: 0
  };

  // Widget Derecha: Seguimiento de Firmas Sinodales
  public radarSinodal = {
    faltaPresidente: 0,
    faltaSecretario: 0,
    faltaVocal: 0,
    pendienteCedulaSep: 0
  };

  // Control Independiente de cada Modal Especializado (1 Tarea por Modal)
  public mostrarModalAsentarActa: boolean = false;
  public mostrarModalTituloHistorico: boolean = false;
  public mostrarEstacionFase3: boolean = false;
  public mostrarDrawerVisor360: boolean = false;
  public expedienteSeleccionadoDrawer: Expediente | null = null;

  constructor() {
    this.usuario$ = this.authService.usuarioActual();
    protegerRecargaVentana(() => this.tieneCambiosSinGuardar());
  }

// =========================================================
  // 0. FUNCIONES PARA LA IMPLEMENTACIÓN DE LOS CAMBIOS SIN GUARDAR
  // =========================================================

  tieneCambiosSinGuardar(): boolean {
    return this.procesandoLoteMasivo || this.mostrarModalAsentarActa || this.mostrarModalTituloHistorico || this.mostrarEstacionFase3;
  }

  obtenerMensajeCambiosPendientes(): string {
    return 'Tienes un registro de Acto Protocolario o asentamiento en Libro/Foja abierto sin guardar.';
  }

  @HostListener('window:beforeunload', ['$event'])
  prevenirCierreAccidental(event: BeforeUnloadEvent): void {
    if (this.tieneCambiosSinGuardar()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  ngOnInit(): void {
    this.cargarDatosFase3();
  }

  trackByIdTramite(index: number, item: TramiteTitulacionItem): string {
    return item.idTramite || item.folio;
  }

  // =========================================================
  // 1. CARGA DESDE POSTGRESQL + REGISTROS HISTÓRICOS
  // =========================================================
  cargarDatosFase3(): void {
    this.estaCargando = true;
    this.cdr.detectChanges();

    this.titulacionService.listarTramitesActivos().subscribe({
      next: tramites => {
        const deServidor = (tramites || []).filter(
          t =>
            t.estatusActual === EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO ||
            t.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA ||
            t.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP ||
            t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO
        );

        const historicosLocales = this.obtenerTitulosHistoricosLocales();
        const idsServidor = new Set(deServidor.map(x => x.expediente?.numControl));
        const fusionados = [
          ...deServidor,
          ...historicosLocales.filter(h => !idsServidor.has(h.expediente?.numControl))
        ];

        this.listaTramitesFase3 = fusionados;
        this.seleccionMasiva = [];
        this.estaCargando = false;
        this.calcularKpisYRadarSinodal();

        if (this.tramiteActivoBarra) {
          const act = this.listaTramitesFase3.find(
            t => t.idTramite === this.tramiteActivoBarra?.idTramite
          );
          this.tramiteActivoBarra = act || null;
        }

        this.cdr.detectChanges();
      },
      error: () => {
        this.listaTramitesFase3 = this.obtenerTitulosHistoricosLocales();
        this.estaCargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  seleccionarExpedienteParaBarra(tramite: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    this.tramiteActivoBarra = tramite;
    this.cdr.detectChanges();
  }

  verResumenGlobalEnBarra(event: Event): void {
    event.stopPropagation();
    this.tramiteActivoBarra = null;
    this.cdr.detectChanges();
  }

  // =========================================================
  // 2. BUSCADOR INTELIGENTE POR DOCENTE SINODAL (HISTORIAL DE CARGOS)
  // =========================================================
  get listaNombresDocentesUnicos(): string[] {
    const nombres = new Set<string>();
    for (const t of this.listaTramitesFase3) {
      const m = t.pagosConciliados;
      const pres = m?.presidenteNombre || 'Dr. Marco Antonio Gurrola';
      const sec = m?.secretarioNombre || 'M.C. Claudia Elena Vázquez';
      const voc = m?.vocalNombre || 'Ing. Roberto Carlos Salinas';
      const sup = m?.suplenteNombre || 'M.I. Fernando Hernández';
      [pres, sec, voc, sup].forEach(n => {
        if (n && n.trim()) nombres.add(n.trim());
      });
    }
    return Array.from(nombres).sort();
  }

  alSeleccionarDocenteFiltro(): void {
    if (this.docenteFiltro !== 'TODOS') {
      this.terminoBusqueda = this.docenteFiltro;
    } else {
      this.terminoBusqueda = '';
    }
    this.animarTransicionTarjetas();
  }

  limpiarFiltroDocente(): void {
    this.docenteFiltro = 'TODOS';
    this.terminoBusqueda = '';
    this.animarTransicionTarjetas();
  }

  get resumenParticipacionDocente(): ResumenParticipacionDocente | null {
    const q = this.terminoBusqueda.trim().toLowerCase();
    if (q.length < 3) return null;

    const docenteCoincidente = this.listaNombresDocentesUnicos.find(d =>
      d.toLowerCase().includes(q)
    );
    if (!docenteCoincidente) return null;

    const docLower = docenteCoincidente.toLowerCase();
    let comoPresidente = 0;
    let comoSecretario = 0;
    let comoVocal = 0;
    let comoSuplente = 0;
    let totalActas = 0;

    for (const t of this.listaTramitesFase3) {
      const m = t.pagosConciliados;
      const p = (m?.presidenteNombre || 'Dr. Marco Antonio Gurrola').toLowerCase();
      const s = (m?.secretarioNombre || 'M.C. Claudia Elena Vázquez').toLowerCase();
      const v = (m?.vocalNombre || 'Ing. Roberto Carlos Salinas').toLowerCase();
      const sup = (m?.suplenteNombre || 'M.I. Fernando Hernández').toLowerCase();

      let participoEnEsta = false;
      if (p.includes(docLower)) { comoPresidente++; participoEnEsta = true; }
      if (s.includes(docLower)) { comoSecretario++; participoEnEsta = true; }
      if (v.includes(docLower)) { comoVocal++; participoEnEsta = true; }
      if (sup.includes(docLower)) { comoSuplente++; participoEnEsta = true; }
      if (participoEnEsta) totalActas++;
    }

    return {
      nombreDocente: docenteCoincidente,
      totalActas,
      comoPresidente,
      comoSecretario,
      comoVocal,
      comoSuplente
    };
  }

  obtenerRolDeDocenteBuscadoEnActa(t: TramiteTitulacionItem): string | null {
    const stats = this.resumenParticipacionDocente;
    if (!stats) return null;

    const docLower = stats.nombreDocente.toLowerCase();
    const m = t.pagosConciliados;
    const p = (m?.presidenteNombre || 'Dr. Marco Antonio Gurrola').toLowerCase();
    const s = (m?.secretarioNombre || 'M.C. Claudia Elena Vázquez').toLowerCase();
    const v = (m?.vocalNombre || 'Ing. Roberto Carlos Salinas').toLowerCase();
    const sup = (m?.suplenteNombre || 'M.I. Fernando Hernández').toLowerCase();

    if (p.includes(docLower)) return 'PRESIDENTE';
    if (s.includes(docLower)) return 'SECRETARIO';
    if (v.includes(docLower)) return 'VOCAL';
    if (sup.includes(docLower)) return 'SUPLENTE';
    return null;
  }

  // =========================================================
  // 3. APERTURA DE LOS 3 MODALES INDEPENDIENTES
  // =========================================================
  abrirModalAsentarActaLibro(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const objetivo = tramite || this.tramiteActivoBarra || this.listaTramitesFase3[0] || null;
    if (!objetivo) {
      this.notificaciones.mostrar(
        'info',
        'Sin acta seleccionada',
        'Selecciona una tarjeta para asentar su foja en el libro.'
      );
      return;
    }
    this.tramiteActivoBarra = objetivo;
    this.mostrarModalAsentarActa = true;
    this.cdr.detectChanges();
  }

  abrirModalRegistroTituloHistorico(event?: Event): void {
    event?.stopPropagation();
    this.mostrarModalTituloHistorico = true;
    this.cdr.detectChanges();
  }

  alRegistrarTituloHistorico(registroAsociado: TramiteTitulacionItem): void {
    const numCtrl = (registroAsociado.expediente?.numControl || '').toUpperCase();

    // Reemplaza en el storage local si existía o lo agrega como respaldo
    const locales = this.obtenerTitulosHistoricosLocales().filter(
      h => (h.expediente?.numControl || '').toUpperCase() !== numCtrl
    );
    locales.unshift(registroAsociado);
    localStorage.setItem(this.STORAGE_HIST_KEY, JSON.stringify(locales));

    this.filtroEtapa = 'ENTREGADOS';
    this.tramiteActivoBarra = registroAsociado;
    this.cargarDatosFase3();
  }

  private obtenerTitulosHistoricosLocales(): TramiteTitulacionItem[] {
    try {
      const raw = localStorage.getItem(this.STORAGE_HIST_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private guardarTituloHistoricoEnStorage(nuevo: TramiteTitulacionItem): void {
    const lista = this.obtenerTitulosHistoricosLocales();
    lista.unshift(nuevo);
    localStorage.setItem(this.STORAGE_HIST_KEY, JSON.stringify(lista));
  }

  // =========================================================
  // 4. IDENTIDAD DESGLOSADA PARA LAS TARJETAS (SIN RECORTE)
  // =========================================================
  obtenerIniciales(t: TramiteTitulacionItem): string {
    const p = (t.expediente?.persona || {}) as any;
    const n = (p.nombre || 'S').trim().charAt(0);
    const a =
      p.primerApellido && p.primerApellido.toUpperCase() !== 'N/A'
        ? p.primerApellido.trim().charAt(0)
        : (p.nombre || 'S').trim().split(' ')[1]?.charAt(0) || 'T';
    return `${n}${a}`.toUpperCase();
  }

  obtenerNombrePila(t: TramiteTitulacionItem): string {
    const p = (t.expediente?.persona || {}) as any;
    return (p.nombre || 'Sustentante').trim();
  }

  obtenerApellidos(t: TramiteTitulacionItem): string {
    const p = (t.expediente?.persona || {}) as any;
    const apellidos = [p.primerApellido, p.segundoApellido]
      .map(v => (v || '').trim())
      .filter(v => v.length > 0 && v.toUpperCase() !== 'N/A')
      .join(' ');
    return apellidos || 'Acto Protocolario';
  }

  obtenerNombreTitular(tramite: TramiteTitulacionItem): string {
    const p = (tramite.expediente?.persona || {}) as {
      nombre?: string;
      primerApellido?: string;
      segundoApellido?: string;
    };
    const partes = [p.nombre, p.primerApellido, p.segundoApellido]
      .map(v => (v || '').trim())
      .filter(v => v.length > 0 && v.toUpperCase() !== 'N/A');
    return partes.join(' ') || 'Egresado Registrado';
  }

  obtenerCarreraLimpia(tramite: TramiteTitulacionItem | null): string {
    const c: any = tramite?.expediente?.carrera;
    if (!c) return 'Ingeniería en Sistemas Computacionales';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  // =========================================================
  // 5. FIRMA RÁPIDA EN TARJETA Y OPERACIONES EN LOTE (CON GUARDAS FSM)
  // =========================================================
  esElegibleParaEntregaFinal(item: TramiteTitulacionItem): boolean {
    return item.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP;
  }

  get totalSeleccionadosElegiblesEntrega(): number {
    return this.seleccionMasiva.filter(item =>
      this.esElegibleParaEntregaFinal(item)
    ).length;
  }

  firmarRolRapidoEnTarjeta(
    item: TramiteTitulacionItem,
    rol: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL',
    event: Event
  ): void {
    event.stopPropagation();
    if (this.tieneRolFirmado(item, rol) || this.actasProcesandoSet.has(item.idTramite)) return;

    const meta = item.pagosConciliados;
    const nombreSinodal =
      rol === 'PRESIDENTE'
        ? meta?.presidenteNombre || 'Dr. Marco Antonio Gurrola'
        : rol === 'SECRETARIO'
          ? meta?.secretarioNombre || 'M.C. Claudia Elena Vázquez'
          : meta?.vocalNombre || 'Ing. Roberto Carlos Salinas';

    const tokenAutomatico = `FIRMA_${rol}_${nombreSinodal.replace(/\s+/g, '_').toUpperCase()}`;

    this.actasProcesandoSet.add(item.idTramite);
    this.cdr.detectChanges();

    this.titulacionService
      .estamparFirmaSinodalSmartContract(item.idTramite, {
        rolSinodal: rol,
        pinFirmaPlano: tokenAutomatico
      })
      .subscribe({
        next: res => {
          this.actasProcesandoSet.delete(item.idTramite);
          this.notificaciones.mostrar(
            'exito',
            res.quorumCompletado ? '¡Acta Firmada 3/3!' : `Firma de ${rol} Registrada`,
            `${nombreSinodal} (${item.expediente?.numControl})`
          );
          this.cargarDatosFase3();
        },
        error: () => {
          this.actasProcesandoSet.delete(item.idTramite);
          this.abrirEstacionProtocolaria(item);
        }
      });
  }

  concluirYEntregarEnUnClic(item: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    if (this.actasProcesandoSet.has(item.idTramite)) return;

    // Prevención de error FSM (Heurística #5): evita disparar un 409 innecesario
    if (!this.esElegibleParaEntregaFinal(item)) {
      const pasoFaltante =
        item.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA
          ? 'Primero registra la Cédula SEP (Paso 4) para avanzar al estado 8.'
          : 'Completa primero la programación, libro/foja, firmas 3/3 y registro de Cédula SEP.';

      this.notificaciones.mostrar(
        'info',
        'Etapa previa requerida (Protocolo FSM)',
        `${item.expediente?.numControl || item.folio}: ${pasoFaltante}`
      );
      this.abrirEstacionProtocolaria(item);
      return;
    }

    this.actasProcesandoSet.add(item.idTramite);
    this.cdr.detectChanges();

    this.titulacionService
      .avanzarFaseFSM(item.idTramite, EstadoTitulacionFSM.FINALIZADO_ENTREGADO)
      .subscribe({
        next: () => {
          this.actasProcesandoSet.delete(item.idTramite);
          this.notificaciones.mostrar(
            'exito',
            '¡Título Entregado y Protocolo Concluido (100%)!',
            `El expediente ${item.expediente?.numControl} ha completado su titulación.`
          );
          this.cargarDatosFase3();
        },
        error: err => {
          this.actasProcesandoSet.delete(item.idTramite);
          this.notificaciones.mostrar(
            'error',
            'No fue posible concluir el expediente',
            err?.error?.message || 'Verifica que el expediente cumpla todos los requisitos FSM.'
          );
          this.cdr.detectChanges();
        }
      });
  }

  toggleSeleccionActaLote(item: TramiteTitulacionItem, event: Event): void {
    event.stopPropagation();
    const idx = this.seleccionMasiva.findIndex(t => t.idTramite === item.idTramite);
    if (idx > -1) {
      this.seleccionMasiva.splice(idx, 1);
    } else {
      this.seleccionMasiva.push(item);
    }
    this.cdr.detectChanges();
  }

  esActaSeleccionadaLote(item: TramiteTitulacionItem): boolean {
    return this.seleccionMasiva.some(t => t.idTramite === item.idTramite);
  }

  limpiarSeleccionMasiva(): void {
    this.seleccionMasiva = [];
    this.cdr.detectChanges();
  }

  concluirLoteSeleccionado(): void {
    if (this.seleccionMasiva.length === 0 || this.procesandoLoteMasivo) return;

    const elegibles = this.seleccionMasiva.filter(item =>
      this.esElegibleParaEntregaFinal(item)
    );
    const omitidosPorFsm = this.seleccionMasiva.length - elegibles.length;

    // Bloqueo preventivo: si ningún acta está en Estado 8, no dispara peticiones condenadas a 409
    if (elegibles.length === 0) {
      this.notificaciones.mostrar(
        'info',
        'Ningún acta seleccionada está lista para entrega final',
        `Los ${omitidosPorFsm} expediente(s) seleccionados aún requieren completar el Paso 4 (Cédula Registrada / Estado 8) antes de marcar el Título como Entregado.`
      );
      return;
    }

    this.procesandoLoteMasivo = true;
    this.notificaciones.iniciarCarga(
      'Procesando Entrega Masiva de Títulos',
      `Validando transición FSM de ${elegibles.length} acta(s) elegible(s)...`
    );

    const peticiones = elegibles.map(item =>
      this.titulacionService
        .avanzarFaseFSM(item.idTramite, EstadoTitulacionFSM.FINALIZADO_ENTREGADO)
        .pipe(
          map(
            (): ResultadoEntregaLote => ({
              ok: true,
              numControl: item.expediente?.numControl || item.folio
            })
          ),
          catchError(err =>
            of<ResultadoEntregaLote>({
              ok: false,
              numControl: item.expediente?.numControl || item.folio,
              motivo: err?.error?.message || 'Transición rechazada por el servidor.'
            })
          )
        )
    );

    forkJoin(peticiones).subscribe({
      next: resultados => {
        this.procesandoLoteMasivo = false;
        this.notificaciones.detenerCarga();

        const exitosos = resultados.filter(
          (r): r is { ok: true; numControl: string } => r.ok
        );
        const fallidos = resultados.filter(
          (r): r is { ok: false; numControl: string; motivo: string } => !r.ok
        );
        const totalOmitidos = omitidosPorFsm + fallidos.length;

        this.limpiarSeleccionMasiva();

        if (exitosos.length > 0 && totalOmitidos === 0) {
          this.notificaciones.mostrar(
            'exito',
            'Entrega Masiva Completada (100%)',
            `Se marcaron ${exitosos.length} acta(s) como concluidas y entregadas.`
          );
        } else if (exitosos.length > 0 && totalOmitidos > 0) {
          this.notificaciones.mostrar(
            'info',
            `Entrega Parcial (${exitosos.length} completadas, ${totalOmitidos} omitidas)`,
            `Se concluyeron ${exitosos.length} acta(s). Las ${totalOmitidos} restantes requieren completar el Paso 4 (Cédula SEP).`
          );
        } else {
          this.notificaciones.mostrar(
            'error',
            'Entrega Masiva Abortada (0%)',
            fallidos[0]?.motivo || 'Ningún expediente cumplió la transición FSM requerida.'
          );
        }

        this.cargarDatosFase3();
      },
      error: () => {
        this.procesandoLoteMasivo = false;
        this.notificaciones.detenerCarga();
        this.cdr.detectChanges();
      }
    });
  }

  async imprimirLoteAvisos(): Promise<void> {
    const origen =
      this.seleccionMasiva.length > 0
        ? this.seleccionMasiva
        : this.tramiteActivoBarra
          ? [this.tramiteActivoBarra]
          : this.tramitesFiltrados.slice(0, 1);

    if (origen.length === 0) {
      this.notificaciones.mostrar(
        'info',
        'Sin selección',
        'Selecciona una tarjeta para imprimir su citatorio 006-03.'
      );
      return;
    }

    await this.descargarPdfAvisoSinodales006_03(origen[0]);
    if (this.seleccionMasiva.length > 0) {
      this.limpiarSeleccionMasiva();
    }
  }

  // =========================================================
  // 6. APERTURA DE ESTACIÓN FASE 3 Y AVISO 006-03 (SELLADO EN SERVIDOR)
  // =========================================================
  abrirEstacionProtocolaria(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const objetivo = tramite || this.tramiteActivoBarra || this.listaTramitesFase3[0];
    if (!objetivo) {
      this.notificaciones.mostrar(
        'info',
        'Sin actas seleccionadas',
        'Selecciona una tarjeta para configurar su jurado.'
      );
      return;
    }
    this.tramiteActivoBarra = objetivo;
    this.mostrarEstacionFase3 = true;
    this.cdr.detectChanges();
  }

  async descargarPdfAvisoSinodales006_03(
    tramiteParam?: TramiteTitulacionItem,
    event?: Event
  ): Promise<void> {
    event?.stopPropagation();
    const t = tramiteParam || this.tramiteActivoBarra || this.listaTramitesFase3[0];
    if (!t) return;

    const numCtrl = t.expediente?.numControl || 'S/N';
    const meta = t.pagosConciliados;

    this.notificaciones.iniciarCarga(
      'Sellando Aviso 006-03 con Fe Pública',
      `Generando firma HMAC-SHA256 en servidor para el expediente ${numCtrl}...`
    );

    try {
      await this.impresionService.imprimirAvisoActoProtocolario006_03({
        folioTramite: t.folio,
        folioAviso006_03: meta?.folioAvisoSinodales006_03 || `TecNM-006-03/${numCtrl}/2026`,
        numControl: numCtrl,
        nombreEgresado: this.obtenerNombreTitular(t),
        carrera: this.obtenerCarreraLimpia(t),
        fechaExamen: meta?.fechaExamenProtocolario || new Date().toISOString().split('T')[0],
        horaExamen: meta?.horaExamenProtocolario || '11:00',
        salaExamen: meta?.salaExamen || 'Sala de Titulación A • Edificio Central',
        presidente: meta?.presidenteNombre || 'Dr. Marco Antonio Gurrola',
        secretario: meta?.secretarioNombre || 'M.C. Claudia Elena Vázquez',
        vocal: meta?.vocalNombre || 'Ing. Roberto Carlos Salinas',
        suplente: meta?.suplenteNombre || 'M.I. Fernando Hernández',
        libroNumero: meta?.libroActasNumero || 'L-2026-IV',
        fojaNumero: meta?.fojaActaNumero || `FJ-${numCtrl.slice(-4)}`
      });

      this.notificaciones.detenerCarga();
    } catch (err: any) {
      this.notificaciones.detenerCarga();
      this.notificaciones.mostrar(
        'error',
        'No se pudo sellar el Aviso 006-03',
        err?.error?.message || 'Verifica la conexión con el servidor de Fe Pública.'
      );
    }
  }

  abrirVisor360Expediente(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const objetivo = tramite || this.tramiteActivoBarra || this.listaTramitesFase3[0];
    if (objetivo?.expediente) {
      this.expedienteSeleccionadoDrawer = {
        ...objetivo.expediente,
        carrera: this.obtenerCarreraLimpia(objetivo)
      } as Expediente;
      this.mostrarDrawerVisor360 = true;
      this.cdr.detectChanges();
    }
  }

  // =========================================================
  // 7. BARRA DINÁMICA Y FILTROS
  // =========================================================
  obtenerNodosRubrosFase3(t: TramiteTitulacionItem): NodoRubroFase3[] {
    const meta = t.pagosConciliados;
    const firmasCount = t.firmasSinodo?.length || 0;
    const avisoEmitido = Boolean(meta?.folioAvisoSinodales006_03 || meta?.fechaExamenProtocolario);
    const libroAsignado = Boolean(meta?.libroActasNumero);
    const quorum3de3 =
      firmasCount >= 3 ||
      t.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP ||
      t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO;
    const cedulaValidada =
      Boolean(t.datosHistoricosSep?.cedulaValidada) ||
      t.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP ||
      t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO;
    const entregado100 = t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO;

    return [
      { numero: 1, titulo: 'Citatorio Emitido', icono: 'bi-calendar2-week-fill', completado: avisoEmitido },
      { numero: 2, titulo: 'Libro y Foja', icono: 'bi-journal-bookmark-fill', completado: libroAsignado },
      { numero: 3, titulo: `Firmas Jurado (${firmasCount}/3)`, icono: 'bi-pen-fill', completado: quorum3de3 },
      { numero: 4, titulo: 'Cédula Registrada', icono: 'bi-patch-check-fill', completado: cedulaValidada },
      { numero: 5, titulo: 'Título Entregado', icono: 'bi-award-fill', completado: entregado100 }
    ];
  }

  calcularPuntosCumplidosFase3(t: TramiteTitulacionItem): number {
    return this.obtenerNodosRubrosFase3(t).filter(n => n.completado).length;
  }

  calcularPorcentajeFase3(t: TramiteTitulacionItem): number {
    return Math.round((this.calcularPuntosCumplidosFase3(t) / 5) * 100);
  }

  get porcentajeGlobalSaludFase3(): number {
    if (this.listaTramitesFase3.length === 0) return 0;
    const suma = this.listaTramitesFase3.reduce(
      (acc, item) => acc + this.calcularPorcentajeFase3(item),
      0
    );
    return Math.round(suma / this.listaTramitesFase3.length);
  }

  tieneRolFirmado(
    t: TramiteTitulacionItem | null,
    rol: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL'
  ): FirmaSinodalItem | undefined {
    return t?.firmasSinodo?.find(f => f.rolSinodal === rol);
  }

  obtenerLibroYFoja(t: TramiteTitulacionItem): string {
    const meta = t.pagosConciliados;
    const libro = meta?.libroActasNumero || 'L-2026-IV';
    const foja = meta?.fojaActaNumero || `FJ-${(t.expediente?.numControl || '0000').slice(-4)}`;
    return `${libro} • ${foja}`;
  }

  obtenerFechaHoraExamen(t: TramiteTitulacionItem): string {
    const meta = t.pagosConciliados;
    const fecha = meta?.fechaExamenProtocolario || 'Fecha asignada';
    const hora = meta?.horaExamenProtocolario || '11:00';
    return `${fecha} (${hora} hrs)`;
  }

  get agendaProximaActosList(): TramiteTitulacionItem[] {
    return this.listaTramitesFase3
      .filter(t => t.estatusActual !== EstadoTitulacionFSM.FINALIZADO_ENTREGADO)
      .slice(0, 5);
  }

  private calcularKpisYRadarSinodal(): void {
    let programados = 0;
    let enQuorum = 0;
    let enSep = 0;
    let entregados = 0;

    this.radarSinodal = {
      faltaPresidente: 0,
      faltaSecretario: 0,
      faltaVocal: 0,
      pendienteCedulaSep: 0
    };

    for (const t of this.listaTramitesFase3) {
      if (t.estatusActual === EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO) programados++;
      else if (t.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA) enQuorum++;
      else if (t.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP) enSep++;
      else if (t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO) entregados++;

      if (t.estatusActual !== EstadoTitulacionFSM.FINALIZADO_ENTREGADO) {
        if (!this.tieneRolFirmado(t, 'PRESIDENTE')) this.radarSinodal.faltaPresidente++;
        if (!this.tieneRolFirmado(t, 'SECRETARIO')) this.radarSinodal.faltaSecretario++;
        if (!this.tieneRolFirmado(t, 'VOCAL')) this.radarSinodal.faltaVocal++;
        if (
          !t.datosHistoricosSep?.cedulaValidada &&
          t.estatusActual !== EstadoTitulacionFSM.PASO_8_TRAMITE_SEP
        ) {
          this.radarSinodal.pendienteCedulaSep++;
        }
      }
    }

    this.animarContadorKpi('actosProgramados', programados);
    this.animarContadorKpi('enQuorumSinodal', enQuorum);
    this.animarContadorKpi('enValidacionSep', enSep);
    this.animarContadorKpi('titulosEntregados', entregados);
  }

  private animarContadorKpi(
    propiedad: 'actosProgramados' | 'enQuorumSinodal' | 'enValidacionSep' | 'titulosEntregados',
    objetivo: number
  ): void {
    if (!objetivo || objetivo <= 0) {
      this.kpisAnimados[propiedad] = 0;
      return;
    }
    let actual = 0;
    const paso = Math.max(1, Math.ceil(objetivo / 16));
    const timer = setInterval(() => {
      actual += paso;
      if (actual >= objetivo) {
        this.kpisAnimados[propiedad] = objetivo;
        clearInterval(timer);
      } else {
        this.kpisAnimados[propiedad] = actual;
      }
      this.cdr.detectChanges();
    }, 25);
  }

  get porcentajeFaltaPresidente(): number {
    const base = Math.max(1, this.listaTramitesFase3.length);
    return Math.round((this.radarSinodal.faltaPresidente / base) * 100);
  }

  get porcentajeFaltaSecretario(): number {
    const base = Math.max(1, this.listaTramitesFase3.length);
    return Math.round((this.radarSinodal.faltaSecretario / base) * 100);
  }

  get porcentajeFaltaVocal(): number {
    const base = Math.max(1, this.listaTramitesFase3.length);
    return Math.round((this.radarSinodal.faltaVocal / base) * 100);
  }

  toggleModoLectorQr(): void {
    this.modoLectorQrActivo = !this.modoLectorQrActivo;
    this.cdr.detectChanges();
  }

  toggleModoTriageFirmas(): void {
    this.animarTransicionTarjetas();
  }

  activarTriageDesdeRadar(): void {
    this.soloPendientesFirma = true;
    this.animarTransicionTarjetas();
  }

  animarTransicionTarjetas(): void {
    this.animarCambioLista = true;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.animarCambioLista = false;
      this.cdr.detectChanges();
    }, 280);
  }

  ejecutarAccionRapidaBuscador(): void {
    const q = this.terminoBusqueda.trim().toUpperCase();
    if (!q) return;
    const encontrado = this.listaTramitesFase3.find(
      t =>
        (t.expediente?.numControl || '').toUpperCase() === q ||
        (t.folio || '').toUpperCase() === q
    );
    if (encontrado) {
      this.terminoBusqueda = '';
      this.abrirEstacionProtocolaria(encontrado);
    }
  }

  setFiltroEtapa(
    etapa: 'TODOS' | 'PROGRAMADOS_006_03' | 'QUORUM_SHA256' | 'TRAMITE_SEP' | 'ENTREGADOS'
  ): void {
    this.filtroEtapa = this.filtroEtapa === etapa && etapa !== 'TODOS' ? 'TODOS' : etapa;
    this.animarTransicionTarjetas();
  }

  get tramitesFiltrados(): TramiteTitulacionItem[] {
    let lista = [...this.listaTramitesFase3];

    if (this.carreraFiltro !== 'TODAS') {
      lista = lista.filter(t => this.obtenerCarreraLimpia(t) === this.carreraFiltro);
    }

    if (this.filtroEtapa === 'PROGRAMADOS_006_03') {
      lista = lista.filter(t => t.estatusActual === EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO);
    } else if (this.filtroEtapa === 'QUORUM_SHA256') {
      lista = lista.filter(t => t.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA);
    } else if (this.filtroEtapa === 'TRAMITE_SEP') {
      lista = lista.filter(t => t.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP);
    } else if (this.filtroEtapa === 'ENTREGADOS') {
      lista = lista.filter(t => t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO);
    }

    if (this.soloPendientesFirma) {
      lista = lista.filter(
        t =>
          t.estatusActual !== EstadoTitulacionFSM.FINALIZADO_ENTREGADO &&
          (t.firmasSinodo?.length || 0) < 3
      );
    }

    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter(t => {
        const mat = (t.expediente?.numControl || '').toLowerCase();
        const fol = (t.folio || '').toLowerCase();
        const nom = this.obtenerNombreTitular(t).toLowerCase();
        const lib = this.obtenerLibroYFoja(t).toLowerCase();
        const ced = (t.datosHistoricosSep?.cedulaValidada || '').toLowerCase();

        const m = t.pagosConciliados;
        const pres = (m?.presidenteNombre || 'Dr. Marco Antonio Gurrola').toLowerCase();
        const sec = (m?.secretarioNombre || 'M.C. Claudia Elena Vázquez').toLowerCase();
        const voc = (m?.vocalNombre || 'Ing. Roberto Carlos Salinas').toLowerCase();
        const sup = (m?.suplenteNombre || 'M.I. Fernando Hernández').toLowerCase();

        return (
          mat.includes(q) ||
          fol.includes(q) ||
          nom.includes(q) ||
          lib.includes(q) ||
          ced.includes(q) ||
          pres.includes(q) ||
          sec.includes(q) ||
          voc.includes(q) ||
          sup.includes(q)
        );
      });
    }

    return lista;
  }

  exportarBitacoraLibroActasCsv(): void {
    const origen =
      this.seleccionMasiva.length > 0 ? this.seleccionMasiva : this.tramitesFiltrados;
    if (origen.length === 0) return;

    const filasPlanas = origen.map(t => ({
      Matricula: t.expediente?.numControl || 'S/N',
      Sustentante: this.obtenerNombreTitular(t),
      Carrera: this.obtenerCarreraLimpia(t),
      Libro_y_Foja: this.obtenerLibroYFoja(t),
      Presidente: t.pagosConciliados?.presidenteNombre || 'Dr. Marco Antonio Gurrola',
      Secretario: t.pagosConciliados?.secretarioNombre || 'M.C. Claudia Elena Vázquez',
      Vocal: t.pagosConciliados?.vocalNombre || 'Ing. Roberto Carlos Salinas',
      Cedula_SEP: t.datosHistoricosSep?.cedulaValidada || 'EN_TRAMITE',
      Estatus:
        t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO
          ? 'TITULO_ENTREGADO'
          : 'EN_SEGUIMIENTO'
    }));

    const cabeceras = Object.keys(filasPlanas[0]).join(',') + '\r\n';
    const filas = filasPlanas
      .map(obj => Object.values(obj).map(val => `"${val}"`).join(','))
      .join('\r\n');
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), cabeceras + filas], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Libro_Actas_Sinodo_SIGAH_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.limpiarSeleccionMasiva();
  }
}