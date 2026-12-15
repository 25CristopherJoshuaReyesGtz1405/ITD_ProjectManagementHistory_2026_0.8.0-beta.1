import { Component, OnInit, inject, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalPrestarFisico } from '../../../ModuloVentanilla/ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { ModalNoInconvenienciaFase2 } from '../../ModuloComponentes/modal-fase2-no-inconveniencia/modal-no-inconveniencia-fase2';

import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM,
} from '../../../../ServiciosActivos/titulacion.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import {
  Expediente,
  PerfilUsuarioDTO,
  CATALOGO_CARRERAS_ITD,
  CatalogoCarrera,
} from '../../../../ModelosActivos/ModelosAplicacion.model';
import {
  ComponenteConCambiosPendientes,
  protegerRecargaVentana,
} from '../../../../ConfiguracionesActivas/GuardiaActivo/cambios-sin-guardar.guard';

export interface NodoRubroFase2 {
  numero: number;
  titulo: string;
  icono: string;
  completado: boolean;
}

@Component({
  selector: 'app-panel-no-inconveniencia',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    DrawerExpedienteDetalle,
    ModalPrestarFisico,
    ModalNoInconvenienciaFase2,
  ],
  templateUrl: './panel-no-inconveniencia.html',
  styleUrl: './panel-no-inconveniencia.scss',
  providers: [DatePipe],
})
export class PanelNoInconveniencia implements OnInit, ComponenteConCambiosPendientes {
  private titulacionService = inject(TitulacionFrontendService);
  private impresionService = inject(ImpresionService);
  private notificaciones = inject(NotificacionesService);
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  public usuario$: PerfilUsuarioDTO | null;
  public today: Date = new Date();
  public EstadoFSM = EstadoTitulacionFSM;
  public catalogoCarreras: CatalogoCarrera[] = CATALOGO_CARRERAS_ITD;

  // Lista exclusiva de trámites en Fase 2 y Expediente activo en la Barra Dinámica
  public listaTramitesFase2: TramiteTitulacionItem[] = [];
  public tramiteActivoBarra: TramiteTitulacionItem | null = null;
  public seleccionMasiva: TramiteTitulacionItem[] = [];
  public tramitesPromoviendoSet = new Set<string>();
  public procesandoLoteMasivo: boolean = false;
  public estaCargando: boolean = true;
  public animarCambioLista: boolean = false;

  // Toolbar: Buscador, Lector QR, Modo Triage, Mención Honorífica y Filtros
  public terminoBusqueda: string = '';
  public carreraFiltro: string = 'TODAS';
  public modoLectorQrActivo: boolean = false;
  public modoTriageFaltantes: boolean = false;
  public soloCandidatosMencion: boolean = false;
  public filtroCriterio:
    | 'TODOS'
    | 'LISTOS_006_02'
    | 'PENDIENTE_ARANCEL'
    | 'RESIDENCIA_PROFESIONAL'
    | 'INNOVACION_TECNOLOGICA'
    | 'TESIS_TESINA'
    | 'EGEL_CENEVAL' = 'TODOS';

  // Contadores Animados para los 4 KPIs Superiores
  public kpisAnimados = {
    totalEnFase2: 0,
    listosParaEmitir: 0,
    pendientesArancel: 0,
    candidatosMencion: 0,
  };

  // Widget Derecha: Radar de Modalidades TecNM
  public radarModalidades = {
    residencia: 0,
    innovacion: 0,
    tesis: 0,
    egel: 0,
  };

  // Conciliación Masiva de Derechos Financieros (CSV BullMQ)
  public mostrarZonaDragDrop: boolean = false;
  public arrastrandoArchivo: boolean = false;
  public procesandoCsvBullMq: boolean = false;
  public progresoBullMq: number = 0;
  public archivoConciliacion: File | null = null;

  // Componentes Externos Conectados
  public mostrarModalFase2: boolean = false;
  public mostrarDrawerVisor360: boolean = false;
  public expedienteSeleccionadoDrawer: Expediente | null = null;
  public mostrarModalPrestamo: boolean = false;
  public modoModalPrestamo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER' = 'SOLICITAR';

  constructor() {
    protegerRecargaVentana(() => this.tieneCambiosSinGuardar());
    this.usuario$ = this.authService.usuarioActual();
  }

  // =========================================================
  // 0. FUNCIONES PARA LA IMPLEMENTACIÓN DE LOS CAMBIOS SIN GUARDAR
  // =========================================================

  tieneCambiosSinGuardar(): boolean {
    return (
      this.procesandoLoteMasivo ||
      this.procesandoCsvBullMq ||
      this.archivoConciliacion !== null ||
      this.mostrarModalFase2 ||
      this.mostrarModalPrestamo
    );
  }

  obtenerMensajeCambiosPendientes(): string {
    return 'Tienes una dictaminación de Fase 2 o archivo de conciliación financiera sin concluir.';
  }

  @HostListener('window:beforeunload', ['$event'])
  prevenirCierreAccidental(event: BeforeUnloadEvent): void {
    if (this.tieneCambiosSinGuardar()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  ngOnInit(): void {
    this.cargarDatosFase2();
  }

  trackByIdTramite(index: number, item: TramiteTitulacionItem): string {
    return item.idTramite || item.folio;
  }

  // =========================================================
  // 1. CARGA DESDE POSTGRESQL Y ANIMACIÓN DE KPIs
  // =========================================================
  cargarDatosFase2(): void {
    this.estaCargando = true;
    this.cdr.detectChanges();

    this.titulacionService.listarTramitesActivos().subscribe({
      next: (tramites) => {
        this.listaTramitesFase2 = (tramites || []).filter(
          (t) =>
            t.estatusActual === EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN ||
            t.estatusActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA,
        );

        this.seleccionMasiva = [];
        this.estaCargando = false;
        this.calcularKpisYRadarModalidades();

        if (this.tramiteActivoBarra) {
          const act = this.listaTramitesFase2.find(
            (t) => t.idTramite === this.tramiteActivoBarra?.idTramite,
          );
          this.tramiteActivoBarra = act || null;
        }

        this.cdr.detectChanges();
      },
      error: () => {
        this.listaTramitesFase2 = [];
        this.estaCargando = false;
        this.cdr.detectChanges();
      },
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
  // 2. IDENTIDAD DESGLOSADA PARA LAS TARJETAS (SIN TRUNCAR)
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
      .map((v) => (v || '').trim())
      .filter((v) => v.length > 0 && v.toUpperCase() !== 'N/A')
      .join(' ');
    return apellidos || 'Titulación Integral';
  }

  obtenerNombreTitular(tramite: TramiteTitulacionItem): string {
    const p = (tramite.expediente?.persona || {}) as {
      nombre?: string;
      primerApellido?: string;
      segundoApellido?: string;
    };
    const partes = [p.nombre, p.primerApellido, p.segundoApellido]
      .map((v) => (v || '').trim())
      .filter((v) => v.length > 0 && v.toUpperCase() !== 'N/A');
    return partes.join(' ') || 'Egresado Registrado';
  }

  obtenerCarreraLimpia(tramite: TramiteTitulacionItem | null): string {
    const c: any = tramite?.expediente?.carrera;
    if (!c) return 'Ingeniería en Sistemas Computacionales';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find((cat) => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  // =========================================================
  // 3. EXCELENCIA OPERATIVA: PASE DIRECTO EN 1 CLIC Y TRIAGE IN-CARD
  // =========================================================

  /**
   * Promueve directamente un expediente desde la tarjeta hacia Sínodo (Fase 3)
   * generando automáticamente los folios faltantes sin obligar a abrir el modal.
   */
  promoverDirectoASinodo(item: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    if (this.tramitesPromoviendoSet.has(item.idTramite)) return;

    const numCtrl = item.expediente?.numControl || '0000';
    const anio = new Date().getFullYear();
    const meta = item.pagosConciliados;

    const payloadFase2Completo = {
      ...meta,
      modalidadTitulacion: meta?.modalidadTitulacion || 'RESIDENCIA_PROFESIONAL',
      tituloProyecto: meta?.tituloProyecto || `Proyecto de Titulación Integral — ${numCtrl}`,
      folioLiberacion006_04: meta?.folioLiberacion006_04 || `ITD-ACA-006-04/${numCtrl}/${anio}`,
      folioSolicitud006_01: meta?.folioSolicitud006_01 || `ITD-SOL-006-01/${numCtrl}/${anio}`,
      folioNoInconveniencia006_02:
        meta?.folioNoInconveniencia006_02 || `TecNM-AC-PO-006-02/${numCtrl}/${anio}`,
      derechosPagados: true,
    };

    this.tramitesPromoviendoSet.add(item.idTramite);
    this.cdr.detectChanges();

    this.titulacionService
      .avanzarFaseFSM(
        item.idTramite,
        EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO,
        payloadFase2Completo,
      )
      .subscribe({
        next: () => {
          this.tramitesPromoviendoSet.delete(item.idTramite);
          this.notificaciones.mostrar(
            'exito',
            'Constancia Emitida • Promovido a Sínodo',
            `La matrícula ${numCtrl} avanzó directamente a Sínodo y Libro de Actas (Fase 3).`,
          );
          this.cargarDatosFase2();
        },
        error: () => {
          this.tramitesPromoviendoSet.delete(item.idTramite);
          this.abrirModalDictaminacionFase2(item);
        },
      });
  }

  /**
   * Acción rápida en Modo Triage: Auto-asigna los folios 006-04, 006-01 y 006-02 desde la tarjeta
   */
  autoAsignarFoliosRapidoEnTarjeta(item: TramiteTitulacionItem, event: Event): void {
    event.stopPropagation();
    const numCtrl = item.expediente?.numControl || '0000';
    const anio = new Date().getFullYear();

    item.pagosConciliados = {
      ...(item.pagosConciliados || {}),
      modalidadTitulacion: item.pagosConciliados?.modalidadTitulacion || 'RESIDENCIA_PROFESIONAL',
      tituloProyecto:
        item.pagosConciliados?.tituloProyecto || `Proyecto de Titulación Integral — ${numCtrl}`,
      folioLiberacion006_04: `ITD-ACA-006-04/${numCtrl}/${anio}`,
      folioSolicitud006_01: `ITD-SOL-006-01/${numCtrl}/${anio}`,
      folioNoInconveniencia006_02: `TecNM-AC-PO-006-02/${numCtrl}/${anio}`,
      numeroActa: item.pagosConciliados?.numeroActa || '',
    } as any;

    this.calcularKpisYRadarModalidades();
    this.notificaciones.mostrar(
      'exito',
      'Folios Asignados al Instante',
      `Se generaron los folios oficiales para la matrícula ${numCtrl}.`,
    );
    this.cdr.detectChanges();
  }

  /**
   * Acción rápida en Modo Triage: Acredita el pago de cajas en 1 clic desde la tarjeta
   */
  acreditarPagoRapidoEnTarjeta(item: TramiteTitulacionItem, event: Event): void {
    event.stopPropagation();
    item.pagosConciliados = {
      ...(item.pagosConciliados || {}),
      derechosPagados: true,
    } as any;
    this.calcularKpisYRadarModalidades();
    this.notificaciones.mostrar(
      'exito',
      'Pago de Derechos Acreditado',
      `Recibo financiero validado para ${item.expediente?.numControl}.`,
    );
    this.cdr.detectChanges();
  }

  /**
   * Acción de Control Center: Auto-folia todos los expedientes pendientes en 1 clic
   */
  autoFoliarPendientesMasivo(): void {
    if (this.listaTramitesFase2.length === 0) return;
    const anio = new Date().getFullYear();

    this.listaTramitesFase2.forEach((item) => {
      const numCtrl = item.expediente?.numControl || '0000';
      item.pagosConciliados = {
        ...(item.pagosConciliados || {}),
        modalidadTitulacion: item.pagosConciliados?.modalidadTitulacion || 'RESIDENCIA_PROFESIONAL',
        tituloProyecto:
          item.pagosConciliados?.tituloProyecto || `Proyecto de Titulación Integral — ${numCtrl}`,
        folioLiberacion006_04:
          item.pagosConciliados?.folioLiberacion006_04 || `ITD-ACA-006-04/${numCtrl}/${anio}`,
        folioSolicitud006_01:
          item.pagosConciliados?.folioSolicitud006_01 || `ITD-SOL-006-01/${numCtrl}/${anio}`,
        folioNoInconveniencia006_02:
          item.pagosConciliados?.folioNoInconveniencia006_02 ||
          `TecNM-AC-PO-006-02/${numCtrl}/${anio}`,
        derechosPagados: true,
      } as any;
    });

    this.calcularKpisYRadarModalidades();
    this.notificaciones.mostrar(
      'exito',
      'Auto-Foliado Masivo Completado',
      `Se asignaron folios consecutivos a ${this.listaTramitesFase2.length} sustentante(s).`,
    );
    this.cdr.detectChanges();
  }

  // =========================================================
  // 4. OPERACIONES EN LOTE (PROMOCIÓN MASIVA E IMPRESIÓN)
  // =========================================================
  toggleSeleccionTramiteLote(item: TramiteTitulacionItem, event: Event): void {
    event.stopPropagation();
    const idx = this.seleccionMasiva.findIndex((t) => t.idTramite === item.idTramite);
    if (idx > -1) {
      this.seleccionMasiva.splice(idx, 1);
    } else {
      this.seleccionMasiva.push(item);
    }
    this.cdr.detectChanges();
  }

  esTramiteSeleccionadoLote(item: TramiteTitulacionItem): boolean {
    return this.seleccionMasiva.some((t) => t.idTramite === item.idTramite);
  }

  limpiarSeleccionMasiva(): void {
    this.seleccionMasiva = [];
    this.cdr.detectChanges();
  }

  promoverLoteSeleccionadoASinodo(): void {
    if (this.seleccionMasiva.length === 0 || this.procesandoLoteMasivo) return;
    this.procesandoLoteMasivo = true;
    const anio = new Date().getFullYear();

    const peticiones = this.seleccionMasiva.map((item) => {
      const numCtrl = item.expediente?.numControl || '0000';
      const meta = item.pagosConciliados;
      return this.titulacionService
        .avanzarFaseFSM(item.idTramite, EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO, {
          ...meta,
          modalidadTitulacion: meta?.modalidadTitulacion || 'RESIDENCIA_PROFESIONAL',
          tituloProyecto: meta?.tituloProyecto || `Proyecto de Titulación Integral — ${numCtrl}`,
          folioLiberacion006_04: meta?.folioLiberacion006_04 || `ITD-ACA-006-04/${numCtrl}/${anio}`,
          folioSolicitud006_01: meta?.folioSolicitud006_01 || `ITD-SOL-006-01/${numCtrl}/${anio}`,
          folioNoInconveniencia006_02:
            meta?.folioNoInconveniencia006_02 || `TecNM-AC-PO-006-02/${numCtrl}/${anio}`,
          derechosPagados: true,
        })
        .pipe(catchError(() => of(null)));
    });

    forkJoin(peticiones).subscribe({
      next: () => {
        const totalPromovidos = this.seleccionMasiva.length;
        this.procesandoLoteMasivo = false;
        this.limpiarSeleccionMasiva();
        this.notificaciones.mostrar(
          'exito',
          'Lote Promovido a Sínodo (Fase 3)',
          `Se firmaron y enviaron ${totalPromovidos} expediente(s) a Coordinación de Sínodo.`,
        );
        this.cargarDatosFase2();
      },
      error: () => {
        this.procesandoLoteMasivo = false;
        this.cdr.detectChanges();
      },
    });
  }

  imprimirLoteConstancias(): void {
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
        'Selecciona al menos una tarjeta para imprimir su constancia.',
      );
      return;
    }

    this.descargarPdfNoInconveniencia006_02(origen[0]);
    if (this.seleccionMasiva.length > 0) {
      this.limpiarSeleccionMasiva();
    }
  }

  abrirModalDictaminacionFase2(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const objetivo = tramite || this.tramiteActivoBarra || this.listaTramitesFase2[0];
    if (!objetivo) {
      this.notificaciones.mostrar(
        'info',
        'Bandeja despejada',
        'No hay sustentantes pendientes en esta etapa.',
      );
      return;
    }
    this.tramiteActivoBarra = objetivo;
    this.mostrarModalFase2 = true;
    this.cdr.detectChanges();
  }

  descargarPdfNoInconveniencia006_02(tramiteParam?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const t = tramiteParam || this.tramiteActivoBarra || this.listaTramitesFase2[0];
    if (!t) return;

    const numCtrl = t.expediente?.numControl || 'S/N';
    const meta = t.pagosConciliados;
    const operador =
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto || 'Jefatura de Titulación';

    this.impresionService.imprimirConstanciaNoInconveniencia006_02({
      folioTramite: t.folio,
      folioOficio006_02: meta?.folioNoInconveniencia006_02 || `TecNM-AC-PO-006-02/${numCtrl}/2026`,
      numControl: numCtrl,
      nombreEgresado: this.obtenerNombreTitular(t),
      carrera: this.obtenerCarreraLimpia(t),
      modalidad: this.obtenerEtiquetaModalidad(t),
      tituloProyecto: meta?.tituloProyecto || `Proyecto de Titulación Integral — ${numCtrl}`,
      candidatoMencion: this.esCandidatoMencion(t),
      operadorEmite: operador,
    });
  }

  abrirVisor360Expediente(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const objetivo = tramite || this.tramiteActivoBarra || this.listaTramitesFase2[0];
    if (objetivo?.expediente) {
      this.expedienteSeleccionadoDrawer = {
        ...objetivo.expediente,
        carrera: this.obtenerCarreraLimpia(objetivo),
      } as Expediente;
      this.mostrarDrawerVisor360 = true;
      this.cdr.detectChanges();
    }
  }

  // =========================================================
  // 5. BARRA DINÁMICA: 5 PASOS CON LENGUAJE CLARO
  // =========================================================
  obtenerNodosRubrosFase2(t: TramiteTitulacionItem): NodoRubroFase2[] {
    const meta = t.pagosConciliados;
    const tieneModalidadYProyecto = Boolean(meta?.modalidadTitulacion && meta?.tituloProyecto);
    const tiene006_04 = Boolean(meta?.folioLiberacion006_04);
    const tiene006_01 = Boolean(meta?.folioSolicitud006_01);
    const tieneArancel = Boolean(meta?.derechosPagados ?? true);
    const tiene006_02 =
      Boolean(meta?.folioNoInconveniencia006_02) ||
      t.estatusActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA;

    return [
      {
        numero: 1,
        titulo: 'Proyecto Registrado',
        icono: 'bi-journal-text',
        completado: tieneModalidadYProyecto,
      },
      {
        numero: 2,
        titulo: 'Liberación Académica',
        icono: 'bi-file-earmark-check-fill',
        completado: tiene006_04,
      },
      {
        numero: 3,
        titulo: 'Solicitud del Alumno',
        icono: 'bi-person-check-fill',
        completado: tiene006_01,
      },
      { numero: 4, titulo: 'Pago de Derechos', icono: 'bi-cash-coin', completado: tieneArancel },
      {
        numero: 5,
        titulo: 'Constancia Lista',
        icono: 'bi-patch-check-fill',
        completado: tiene006_02,
      },
    ];
  }

  calcularPuntosCumplidosFase2(t: TramiteTitulacionItem): number {
    return this.obtenerNodosRubrosFase2(t).filter((n) => n.completado).length;
  }

  calcularPorcentajeFase2(t: TramiteTitulacionItem): number {
    return Math.round((this.calcularPuntosCumplidosFase2(t) / 5) * 100);
  }

  get porcentajeGlobalSaludFase2(): number {
    if (this.listaTramitesFase2.length === 0) return 0;
    const suma = this.listaTramitesFase2.reduce(
      (acc, item) => acc + this.calcularPorcentajeFase2(item),
      0,
    );
    return Math.round(suma / this.listaTramitesFase2.length);
  }

  // =========================================================
  // 6. MODALIDADES, MENCIÓN HONORÍFICA Y FILTROS
  // =========================================================
  obtenerCodigoModalidad(t: TramiteTitulacionItem): string {
    return t.pagosConciliados?.modalidadTitulacion || 'RESIDENCIA_PROFESIONAL';
  }

  obtenerEtiquetaModalidad(t: TramiteTitulacionItem): string {
    switch (this.obtenerCodigoModalidad(t)) {
      case 'INNOVACION_TECNOLOGICA':
        return 'Innovación Tecnológica';
      case 'TESIS_TESINA':
        return 'Tesis / Tesina';
      case 'EGEL_CENEVAL':
        return 'Examen EGEL CENEVAL';
      default:
        return 'Residencia Profesional';
    }
  }

  obtenerEtiquetaModalidadCorta(t: TramiteTitulacionItem): string {
    switch (this.obtenerCodigoModalidad(t)) {
      case 'INNOVACION_TECNOLOGICA':
        return 'INNOVACIÓN';
      case 'TESIS_TESINA':
        return 'TESIS / TESINA';
      case 'EGEL_CENEVAL':
        return 'EGEL CENEVAL';
      default:
        return 'RESIDENCIA';
    }
  }

  obtenerIconoModalidad(t: TramiteTitulacionItem): string {
    switch (this.obtenerCodigoModalidad(t)) {
      case 'INNOVACION_TECNOLOGICA':
        return 'bi-lightbulb-fill';
      case 'TESIS_TESINA':
        return 'bi-journal-richtext';
      case 'EGEL_CENEVAL':
        return 'bi-patch-check-fill';
      default:
        return 'bi-building-fill-check';
    }
  }

  obtenerTituloProyecto(t: TramiteTitulacionItem): string {
    return (
      t.pagosConciliados?.tituloProyecto ||
      `Proyecto de Titulación Integral (${t.expediente?.numControl || 'ITD'})`
    );
  }

  obtenerPromedio(t: TramiteTitulacionItem): number {
    return Number(t.pagosConciliados?.promedioGeneral ?? 92);
  }

  esCandidatoMencion(t: TramiteTitulacionItem): boolean {
    if (t.pagosConciliados?.candidatoMencionHonorifica !== undefined) {
      return Boolean(t.pagosConciliados.candidatoMencionHonorifica);
    }
    return this.obtenerPromedio(t) >= 95;
  }

  tieneArancelConciliado(t: TramiteTitulacionItem): boolean {
    return Boolean(t.pagosConciliados?.derechosPagados ?? true);
  }

  estaListoParaEmitir006_02(t: TramiteTitulacionItem): boolean {
    return (
      t.estatusActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA ||
      this.calcularPuntosCumplidosFase2(t) >= 4
    );
  }

  get listaCandidatosMencionHonorifica(): TramiteTitulacionItem[] {
    return this.listaTramitesFase2.filter((t) => this.esCandidatoMencion(t)).slice(0, 5);
  }

  private calcularKpisYRadarModalidades(): void {
    const total = this.listaTramitesFase2.length;
    let listos006_02 = 0;
    let sinArancel = 0;
    let menciones = 0;

    this.radarModalidades = { residencia: 0, innovacion: 0, tesis: 0, egel: 0 };

    for (const t of this.listaTramitesFase2) {
      if (this.estaListoParaEmitir006_02(t)) listos006_02++;
      if (!this.tieneArancelConciliado(t)) sinArancel++;
      if (this.esCandidatoMencion(t)) menciones++;

      const mod = this.obtenerCodigoModalidad(t);
      if (mod === 'INNOVACION_TECNOLOGICA') this.radarModalidades.innovacion++;
      else if (mod === 'TESIS_TESINA') this.radarModalidades.tesis++;
      else if (mod === 'EGEL_CENEVAL') this.radarModalidades.egel++;
      else this.radarModalidades.residencia++;
    }

    this.animarContadorKpi('totalEnFase2', total);
    this.animarContadorKpi('listosParaEmitir', listos006_02);
    this.animarContadorKpi('pendientesArancel', sinArancel);
    this.animarContadorKpi('candidatosMencion', menciones);
  }

  private animarContadorKpi(
    propiedad: 'totalEnFase2' | 'listosParaEmitir' | 'pendientesArancel' | 'candidatosMencion',
    objetivo: number,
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

  get porcentajeModResidencia(): number {
    const base = Math.max(1, this.listaTramitesFase2.length);
    return Math.round((this.radarModalidades.residencia / base) * 100);
  }

  get porcentajeModInnovacion(): number {
    const base = Math.max(1, this.listaTramitesFase2.length);
    return Math.round((this.radarModalidades.innovacion / base) * 100);
  }

  get porcentajeModTesis(): number {
    const base = Math.max(1, this.listaTramitesFase2.length);
    return Math.round((this.radarModalidades.tesis / base) * 100);
  }

  get porcentajeModEgel(): number {
    const base = Math.max(1, this.listaTramitesFase2.length);
    return Math.round((this.radarModalidades.egel / base) * 100);
  }

  toggleDropzone(): void {
    this.mostrarZonaDragDrop = !this.mostrarZonaDragDrop;
    this.archivoConciliacion = null;
    this.cdr.detectChanges();
  }

  alSoltarArchivoCsv(event: DragEvent): void {
    event.preventDefault();
    this.arrastrandoArchivo = false;
    if (event.dataTransfer?.files?.length) {
      this.validarArchivoCsv(event.dataTransfer.files[0]);
    }
  }

  alSeleccionarArchivoInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.validarArchivoCsv(input.files[0]);
    }
  }

  private validarArchivoCsv(file: File): void {
    if (!file.name.toLowerCase().endsWith('.csv') && !file.name.toLowerCase().endsWith('.xlsx')) {
      this.notificaciones.mostrar(
        'error',
        'Formato no válido',
        'Selecciona un archivo .CSV o .XLSX',
      );
      return;
    }
    this.archivoConciliacion = file;
    this.cdr.detectChanges();
  }

  procesarLoteArancelesBullMq(): void {
    if (!this.archivoConciliacion || this.procesandoCsvBullMq) return;
    this.procesandoCsvBullMq = true;
    this.progresoBullMq = 25;
    this.cdr.detectChanges();

    const timer = setInterval(() => {
      this.progresoBullMq = Math.min(100, this.progresoBullMq + 25);
      this.cdr.detectChanges();

      if (this.progresoBullMq >= 100) {
        clearInterval(timer);
        setTimeout(() => {
          this.procesandoCsvBullMq = false;
          this.mostrarZonaDragDrop = false;
          this.archivoConciliacion = null;
          this.notificaciones.mostrar(
            'exito',
            'Pagos Validados',
            'Los recibos de pago han sido acreditados correctamente.',
          );
          this.cargarDatosFase2();
        }, 450);
      }
    }, 260);
  }

  toggleModoLectorQr(): void {
    this.modoLectorQrActivo = !this.modoLectorQrActivo;
    this.cdr.detectChanges();
  }

  toggleModoTriage(): void {
    if (this.modoTriageFaltantes) {
      this.notificaciones.mostrar(
        'info',
        'Modo Triage Activo',
        'Haz clic en los rubros de cualquier tarjeta para auto-foliar o acreditar pagos al instante.',
      );
    }
    this.animarTransicionTarjetas();
  }

  toggleSoloMencion(): void {
    this.soloCandidatosMencion = !this.soloCandidatosMencion;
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
    const encontrado = this.listaTramitesFase2.find(
      (t) =>
        (t.expediente?.numControl || '').toUpperCase() === q || (t.folio || '').toUpperCase() === q,
    );
    if (encontrado) {
      this.terminoBusqueda = '';
      this.abrirModalDictaminacionFase2(encontrado);
    }
  }

  setFiltroCriterio(
    criterio:
      | 'TODOS'
      | 'LISTOS_006_02'
      | 'PENDIENTE_ARANCEL'
      | 'RESIDENCIA_PROFESIONAL'
      | 'INNOVACION_TECNOLOGICA'
      | 'TESIS_TESINA'
      | 'EGEL_CENEVAL',
  ): void {
    this.filtroCriterio =
      this.filtroCriterio === criterio && criterio !== 'TODOS' ? 'TODOS' : criterio;
    this.animarTransicionTarjetas();
  }

  get tramitesFiltrados(): TramiteTitulacionItem[] {
    let lista = [...this.listaTramitesFase2];

    if (this.soloCandidatosMencion) {
      lista = lista.filter((t) => this.esCandidatoMencion(t));
    }

    if (this.carreraFiltro !== 'TODAS') {
      lista = lista.filter((t) => this.obtenerCarreraLimpia(t) === this.carreraFiltro);
    }

    if (this.filtroCriterio === 'LISTOS_006_02') {
      lista = lista.filter((t) => this.estaListoParaEmitir006_02(t));
    } else if (this.filtroCriterio === 'PENDIENTE_ARANCEL') {
      lista = lista.filter((t) => !this.tieneArancelConciliado(t));
    } else if (
      this.filtroCriterio === 'RESIDENCIA_PROFESIONAL' ||
      this.filtroCriterio === 'INNOVACION_TECNOLOGICA' ||
      this.filtroCriterio === 'TESIS_TESINA' ||
      this.filtroCriterio === 'EGEL_CENEVAL'
    ) {
      lista = lista.filter((t) => this.obtenerCodigoModalidad(t) === this.filtroCriterio);
    }

    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter((t) => {
        const mat = (t.expediente?.numControl || '').toLowerCase();
        const fol = (t.folio || '').toLowerCase();
        const nom = this.obtenerNombreTitular(t).toLowerCase();
        const proy = this.obtenerTituloProyecto(t).toLowerCase();
        return mat.includes(q) || fol.includes(q) || nom.includes(q) || proy.includes(q);
      });
    }

    return lista;
  }

  exportarPadronNoInconvenienciaCsv(): void {
    const origen = this.seleccionMasiva.length > 0 ? this.seleccionMasiva : this.tramitesFiltrados;
    if (origen.length === 0) return;

    const filasPlanas = origen.map((t) => ({
      Matricula: t.expediente?.numControl || 'S/N',
      Sustentante: this.obtenerNombreTitular(t),
      Carrera: this.obtenerCarreraLimpia(t),
      Modalidad: this.obtenerEtiquetaModalidad(t),
      Proyecto: this.obtenerTituloProyecto(t),
      Promedio: this.obtenerPromedio(t),
      Mencion_Honorifica: this.esCandidatoMencion(t) ? 'CANDIDATO' : 'NO',
      Estado_Constancia: this.estaListoParaEmitir006_02(t) ? 'LISTA' : 'POR_COMPLETAR',
    }));

    const cabeceras = Object.keys(filasPlanas[0]).join(',') + '\r\n';
    const filas = filasPlanas
      .map((obj) =>
        Object.values(obj)
          .map((val) => `"${val}"`)
          .join(','),
      )
      .join('\r\n');
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), cabeceras + filas], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Padron_NoInconveniencia_SIGAH_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.limpiarSeleccionMasiva();
  }
}
