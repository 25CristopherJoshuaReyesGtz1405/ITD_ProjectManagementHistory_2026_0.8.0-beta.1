import {
  Component,
  inject,
  OnInit,
  OnDestroy,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError, tap } from 'rxjs/operators';

import { TarjetaStadistic } from '../../ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { ExpedienteCard } from '../../ModuloComponentes/expediente-card/expediente-card';
import { ModalNuevoExpediente } from '../../ModuloComponentes/modal-nuevo-expediente/modal-nuevo-expediente';
import { ModalPrestarFisico } from '../../ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { DrawerExpedienteDetalle } from '../../ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalImportadorHistorico } from '../../ModuloComponentes/modal-importador-historico/modal-importador-historico';

import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import {
  Expediente,
  CATALOGO_CARRERAS_ITD,
  CatalogoCarrera,
} from '../../../../ModelosActivos/ModelosAplicacion.model';
import {
  ComponenteConCambiosPendientes,
  protegerRecargaVentana,
} from '../../../../ConfiguracionesActivas/GuardiaActivo/cambios-sin-guardar.guard';

export type FiltroExpedientesGeneral =
  | 'TODOS'
  | 'PRESENCIAL'
  | 'VIRTUAL_DISTANCIA'
  | 'COMPLETOS'
  | 'FASE_1'
  | 'BAJAS'
  | 'SIN_PDF';

export interface SegmentoDonutCarrera {
  idCarrera: number | null;
  clave: string;
  etiqueta: string;
  cantidad: number;
  porcentaje: number;
  colorHex: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

@Component({
  selector: 'app-panel-expedientes-generales',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    ExpedienteCard,
    ModalNuevoExpediente,
    ModalPrestarFisico,
    DrawerExpedienteDetalle,
    ModalImportadorHistorico,
  ],
  templateUrl: './panel-expedientes-generales.html',
  styleUrl: './panel-expedientes-generales.scss',
  providers: [DatePipe],
})
export class PanelExpedientesGenerales
  implements OnInit, OnDestroy, ComponenteConCambiosPendientes
{
  private expedienteService = inject(ExpedienteService);
  private impresionService = inject(ImpresionService);
  private notificaciones = inject(NotificacionesService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);

  public carreras: CatalogoCarrera[] = CATALOGO_CARRERAS_ITD;
  public listaExpedientes: Expediente[] = [];
  public totalGlobalDemografia: number = 0;

  public estaCargando: boolean = true;
  public buscandoServidor: boolean = false;
  public esperandoTemporizador3s: boolean = false;
  public animandoCambioVista: boolean = false;
  public today: Date = new Date();

  public terminoBusqueda: string = '';
  public idCarreraFiltro: number | null = null;
  public filtroActivo: FiltroExpedientesGeneral = 'TODOS';
  public modoTriage: boolean = false;

  public estadisticasAnimadas = {
    activos: 0,
    completados: 0,
    enTriage: 0,
  };

  // Control de Modales Conectados
  public mostrarModalAperturaRapida: boolean = false;
  public mostrarModalCompletar: boolean = false;
  public mostrarModalVisor360: boolean = false;
  public mostrarModalPrestamo: boolean = false;
  public mostrarModalImportarExcel: boolean = false;
  public expedienteSeleccionado: Expediente | null = null;

  // Gestión Masiva (Bulk Actions) y Telemetría
  public seleccionMasiva: Expediente[] = [];
  public procesandoLote: boolean = false;
  public expedientesProcesandoAsincrono = new Set<string>();

  private buscadorServidor$ = new Subject<{ termino: string; idCarrera: number | null }>();
  private buscadorSub?: Subscription;
  private querySub?: Subscription;
  private timersAnimacion: ReturnType<typeof setInterval>[] = [];

  private readonly CIRCUNFERENCIA_DONUT = 2 * Math.PI * 58; // r = 58
  private readonly PALETA_DONUT_ITD = [
    '#5a121c', // Guinda ITD (Top 1)
    '#c5a059', // Oro Institucional (Top 2)
    '#2563eb', // Azul Técnico (Top 3)
    '#059669', // Esmeralda (Top 4)
    '#9333ea', // Púrpura (Top 5)
    '#64748b', // Pizarra (Otras)
  ];

  // Estado de tarjeta destacada (1 clic) y hover del Donut
  public expedienteDestacado: Expediente | null = null;
  public segmentoCarreraHover: SegmentoDonutCarrera | null = null;
  public segmentosDonutCarreras: SegmentoDonutCarrera[] = [];
  public totalCarrerasDonut: number = 0;
  private demografiaCarrerasServidor: Array<{ carrera: string; total: number }> = [];

  constructor() {
    protegerRecargaVentana(() => this.tieneCambiosSinGuardar());
  }

  ngOnInit(): void {
    this.configurarBuscadorConTemporizador3Segundos();

    this.querySub = this.route.queryParams.subscribe((params) => {
      const q = String(params['q'] || params['buscar'] || '').trim();
      if (q) {
        this.terminoBusqueda = q;
        this.forzarBusquedaInmediata();
      } else {
        this.cargarAcervoInicial();
      }
    });
  }

  ngOnDestroy(): void {
    this.buscadorSub?.unsubscribe();
    this.querySub?.unsubscribe();
    this.timersAnimacion.forEach((t) => clearInterval(t));
  }

  // =========================================================
  // 0. CONTRATO CANDEACTIVATE (CAMBIOS SIN GUARDAR)
  // =========================================================
  tieneCambiosSinGuardar(): boolean {
    return (
      this.mostrarModalAperturaRapida ||
      this.mostrarModalCompletar ||
      this.mostrarModalPrestamo ||
      this.mostrarModalImportarExcel
    );
  }

  obtenerMensajeCambiosPendientes(): string {
    return 'Tienes un formulario de expediente, préstamo o importación abierto sin confirmar.';
  }

  cerrarDrawerVisor360(): void {
    this.mostrarModalVisor360 = false;
    this.cdr.detectChanges();
  }

  // =========================================================
  // 1. CARGA INICIAL Y BUSCADOR 3S
  // =========================================================
  cargarAcervoInicial(): void {
    this.estaCargando = true;
    this.cdr.detectChanges();

    this.expedienteService
      .obtenerEstadisticasDemograficas()
      .pipe(catchError(() => of(null)))
      .subscribe((stats) => {
        if (stats?.resumenGlobal) {
          this.totalGlobalDemografia = stats.resumenGlobal.totalExpedientesActivos;
        }
        if (stats?.demografia?.porCarrera?.length) {
          this.demografiaCarrerasServidor = stats.demografia.porCarrera;
          this.reconstruirDonutCarreras();
        }
        this.cdr.detectChanges();
      });

    this.expedienteService
      .buscarExpedientes({})
      .pipe(catchError(() => of([])))
      .subscribe((expedientes) => {
        this.listaExpedientes = (expedientes || []).slice(0, 100);
        if (this.demografiaCarrerasServidor.length === 0) 
        {
          this.notificaciones.mostrar('error', 'Error de Carga', 'No se pudo obtener la demografía de carreras desde el servidor.');
          this.reconstruirDonutCarreras();
        }

        this.estaCargando = false;
        this.calcularYAnimarKpis();
        this.cdr.detectChanges();
      });
  }

  private configurarBuscadorConTemporizador3Segundos(): void {
    this.buscadorSub = this.buscadorServidor$
      .pipe(
        debounceTime(3000),
        distinctUntilChanged(
          (prev, curr) => prev.termino === curr.termino && prev.idCarrera === curr.idCarrera,
        ),
        tap(() => {
          this.esperandoTemporizador3s = false;
          this.buscandoServidor = true;
          this.cdr.detectChanges();
        }),
        switchMap(({ termino, idCarrera }) =>
          this.expedienteService
            .buscarExpedientes({
              termino: termino || undefined,
              id_carrera: idCarrera || undefined,
            })
            .pipe(catchError(() => of([]))),
        ),
      )
      .subscribe((resultados) => {
        this.listaExpedientes = (resultados || []).slice(0, 100);
        this.buscandoServidor = false;
        this.estaCargando = false;
        this.calcularYAnimarKpis();
        this.cdr.detectChanges();
      });
  }

  alEscribirBusqueda(): void {
    const limpio = this.terminoBusqueda.trim();
    if (limpio.length === 0 && !this.idCarreraFiltro) {
      this.esperandoTemporizador3s = false;
      this.cargarAcervoInicial();
      return;
    }

    this.esperandoTemporizador3s = true;
    this.cdr.detectChanges();
    this.buscadorServidor$.next({
      termino: limpio,
      idCarrera: this.idCarreraFiltro,
    });
  }

  forzarBusquedaInmediata(): void {
    this.esperandoTemporizador3s = false;
    this.buscandoServidor = true;
    this.cdr.detectChanges();

    this.expedienteService
      .buscarExpedientes({
        termino: this.terminoBusqueda.trim() || undefined,
        id_carrera: this.idCarreraFiltro || undefined,
      })
      .pipe(catchError(() => of([])))
      .subscribe((resultados) => {
        this.listaExpedientes = (resultados || []).slice(0, 100);
        this.buscandoServidor = false;
        this.estaCargando = false;
        this.calcularYAnimarKpis();
        this.cdr.detectChanges();
      });
  }

  limpiarBusqueda(): void {
    this.terminoBusqueda = '';
    this.idCarreraFiltro = null;
    this.filtroActivo = 'TODOS';
    this.cargarAcervoInicial();
  }

  // =========================================================
  // 2. MOTOR DE DIAGNÓSTICO TRIAGE Y FILTROS INTELIGENTES
  // =========================================================
  esBajaDefinitiva(exp: Expediente): boolean {
    const est = exp?.estatus;
    const texto = typeof est === 'object' ? est?.nombre : est;
    return String(texto || '').toUpperCase().includes('BAJA');
  }

  esCurpProvisional(exp: Expediente): boolean {
    const persona: any = exp?.persona;
    const curp = (persona?.curp || '').trim().toUpperCase();
    if (!curp) return true;
    if (persona?.origenIdentidad === 'HISTORICO_SIN_CURP') return true;
    return curp.substring(6, 13) === '0101HDG';
  }

  obtenerDetallesTriage(exp: Expediente): {
    identidadEstado: 'FASE 1 / HISTÓRICO' | 'CURP VERIFICADA';
    esCurpProvisional: boolean;
    totalPdfs: number;
    porcentajeTitulacion: number;
    estatusTexto: string;
    esBaja: boolean;
  } {
    const provisional = this.esCurpProvisional(exp);
    const totalPdfs = exp.archivosDigitales?.length || exp.archivos?.length || 0;
    const esBaja = this.esBajaDefinitiva(exp);

    const t = exp.titulacion;
    let porcentajeTitulacion = 0;
    if (t) {
      const checks = [
        t.tieneActaNacimiento,
        t.tieneCertificadoPrepa,
        t.tieneCertificadoLicenciatura,
        t.tieneTitulo,
        t.tieneCedula,
        t.inglesB1,
        t.actividadesComplementarias,
        t.servicioSocial,
        t.residenciaProfesional,
      ];
      porcentajeTitulacion = Math.round((checks.filter(Boolean).length / checks.length) * 100);
    }

    return {
      identidadEstado: provisional ? 'FASE 1 / HISTÓRICO' : 'CURP VERIFICADA',
      esCurpProvisional: provisional,
      totalPdfs,
      porcentajeTitulacion,
      estatusTexto: String(exp.estatus || 'ACTIVO'),
      esBaja,
    };
  }

  requiereAtencionTriage(exp: Expediente): boolean {
    const diag = this.obtenerDetallesTriage(exp);
    return diag.esCurpProvisional || diag.totalPdfs === 0;
  }

  get expedientesFiltrados(): Expediente[] {
    let filtrados = [...this.listaExpedientes];

    if (this.modoTriage) {
      filtrados = filtrados.filter((exp) => this.requiereAtencionTriage(exp));
    }

    if (this.filtroActivo === 'PRESENCIAL') {
      filtrados = filtrados.filter((e) => (e.modalidad || 'PRESENCIAL') === 'PRESENCIAL');
    } else if (this.filtroActivo === 'VIRTUAL_DISTANCIA') {
      filtrados = filtrados.filter((e) => e.modalidad === 'VIRTUAL' || e.modalidad === 'A DISTANCIA');
    } else if (this.filtroActivo === 'COMPLETOS') {
      filtrados = filtrados.filter((e) => !this.esCurpProvisional(e) && !this.esBajaDefinitiva(e));
    } else if (this.filtroActivo === 'FASE_1') {
      filtrados = filtrados.filter((e) => this.esCurpProvisional(e));
    } else if (this.filtroActivo === 'BAJAS') {
      filtrados = filtrados.filter((e) => this.esBajaDefinitiva(e));
    } else if (this.filtroActivo === 'SIN_PDF') {
      filtrados = filtrados.filter((e) => (e.archivosDigitales?.length || e.archivos?.length || 0) === 0);
    }

    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      filtrados = filtrados.filter((e) => {
        const nombre =
          `${e.persona?.nombre || ''} ${e.persona?.primerApellido || ''} ${e.persona?.segundoApellido || ''}`.toLowerCase();
        return e.numControl.toLowerCase().includes(q) || nombre.includes(q);
      });
    }

    return filtrados;
  }

  get expedientesPendientesFase1(): Expediente[] {
    return this.listaExpedientes.filter((e) => this.esCurpProvisional(e)).slice(0, 8);
  }

  get porcentajeCompletitudGlobal(): number {
    if (this.listaExpedientes.length === 0) return 0;
    const completos = this.listaExpedientes.filter((e) => !this.esCurpProvisional(e)).length;
    return Math.round((completos / this.listaExpedientes.length) * 100);
  }

  private dispararTransicionVista(): void {
    this.animandoCambioVista = true;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.animandoCambioVista = false;
      this.cdr.detectChanges();
    }, 260);
  }

  setFiltro(nuevoFiltro: FiltroExpedientesGeneral): void {
    if (this.filtroActivo === nuevoFiltro) return;
    this.filtroActivo = nuevoFiltro;
    this.dispararTransicionVista();
  }

  toggleTriage(): void {
    if (this.modoTriage) {
      this.notificaciones.mostrar(
        'info',
        'Modo Triage Documental Activo',
        'Mostrando radiografía de expedientes en Fase 1 o sin respaldo PDF en bóveda.',
      );
    }
    this.dispararTransicionVista();
  }

  getNombreCompleto(exp: Expediente): string {
    const p = exp.persona;
    return [p?.nombre, p?.primerApellido, p?.segundoApellido]
      .map((v) => (v || '').trim())
      .filter((v) => v && v.toUpperCase() !== 'N/A')
      .join(' ') || 'Titular en Registro';
  }

  // =========================================================
  // 3. ACCIONES SOBRE EXPEDIENTES Y NAVEGACIÓN MULTI-ROL
  // =========================================================
  abrirVisor360(exp: Expediente, event?: Event): void {
    event?.stopPropagation();
    this.expedienteSeleccionado = exp;
    this.mostrarModalVisor360 = true;
    this.cdr.detectChanges();
  }

  imprimirCaratulaIndividual(exp: Expediente, event?: Event): void {
    event?.stopPropagation();
    this.impresionService.imprimirCaratulaExpediente(exp);
  }

  abrirAutoPrestamo(exp: Expediente, event?: Event): void {
    event?.stopPropagation();
    this.expedienteSeleccionado = exp;
    this.mostrarModalPrestamo = true;
    this.cdr.detectChanges();
  }

  abrirCompletarExpediente(exp: Expediente, event?: Event): void {
    event?.stopPropagation();
    this.expedienteSeleccionado = exp;
    this.mostrarModalCompletar = true;
    this.cdr.detectChanges();
  }

  abrirCreacionRapida(): void {
    this.expedienteSeleccionado = null;
    this.mostrarModalAperturaRapida = true;
    this.cdr.detectChanges();
  }

  alActualizarOCrearExpediente(): void {
    this.mostrarModalCompletar = false;
    if (this.terminoBusqueda.trim() || this.idCarreraFiltro) {
      this.forzarBusquedaInmediata();
    } else {
      this.cargarAcervoInicial();
    }
  }

  irACentroOcr(): void {
    const urlActual = this.router.url || '';
    const prefijo = urlActual.startsWith('/admin')
      ? '/admin'
      : urlActual.startsWith('/titulacion')
        ? '/titulacion'
        : '/ventanilla';
    this.router.navigate([`${prefijo}/digitalizacion`]);
  }

  // =========================================================
  // 4. ANIMACIÓN DE CONTADORES KPI
  // =========================================================
  private calcularYAnimarKpis(): void {
    this.timersAnimacion.forEach((t) => clearInterval(t));
    this.timersAnimacion = [];

    const total = this.totalGlobalDemografia || this.listaExpedientes.length;
    const completados = this.listaExpedientes.filter((e) => !this.esCurpProvisional(e)).length;
    const enTriage = this.listaExpedientes.filter((e) => this.requiereAtencionTriage(e)).length;

    this.ejecutarAnimacion('activos', total, 650);
    this.ejecutarAnimacion('completados', completados, 650);
    this.ejecutarAnimacion('enTriage', enTriage, 650);
  }

  private ejecutarAnimacion(
    propiedad: 'activos' | 'completados' | 'enTriage',
    objetivo: number,
    duracion: number,
  ): void {
    if (!objetivo || objetivo <= 0) {
      this.estadisticasAnimadas[propiedad] = 0;
      this.cdr.detectChanges();
      return;
    }
    let inicio = 0;
    const incremento = Math.max(1, Math.ceil(objetivo / (duracion / 25)));
    const timer = setInterval(() => {
      inicio += incremento;
      if (inicio >= objetivo) {
        this.estadisticasAnimadas[propiedad] = objetivo;
        clearInterval(timer);
      } else {
        this.estadisticasAnimadas[propiedad] = inicio;
      }
      this.cdr.detectChanges();
    }, 25);
    this.timersAnimacion.push(timer);
  }

  // =========================================================
  // 5. GESTIÓN MASIVA (BULK ACTIONS) Y EXPORTACIÓN
  // =========================================================
  toggleSeleccionExpediente(exp: Expediente, event: Event): void {
    event.stopPropagation();
    const index = this.seleccionMasiva.findIndex((e) => e.numControl === exp.numControl);
    if (index > -1) {
      this.seleccionMasiva.splice(index, 1);
    } else {
      this.seleccionMasiva.push(exp);
    }
    this.cdr.detectChanges();
  }

  esExpedienteSeleccionado(exp: Expediente): boolean {
    return this.seleccionMasiva.some((e) => e.numControl === exp.numControl);
  }

  limpiarSeleccionMasiva(): void {
    this.seleccionMasiva = [];
    this.cdr.detectChanges();
  }

  imprimirLoteCaratulas(): void {
    const lista = this.seleccionMasiva.length > 0 ? this.seleccionMasiva : this.expedientesFiltrados;
    if (lista.length === 0) {
      this.notificaciones.mostrar('info', 'Sin datos', 'No hay expedientes para imprimir.');
      return;
    }

    this.procesandoLote = true;
    this.notificaciones.mostrar(
      'info',
      'Generando Lote de Carátulas QR',
      `Procesando ${lista.length} expediente(s) oficial(es)...`,
    );

    this.imprimirCaratulaIndividual(lista[0]);

    setTimeout(() => {
      this.procesandoLote = false;
      this.limpiarSeleccionMasiva();
    }, 1500);
  }

  exportarPadronExcel(): void {
    const lista = this.seleccionMasiva.length > 0 ? this.seleccionMasiva : this.expedientesFiltrados;
    if (lista.length === 0) {
      this.notificaciones.mostrar('info', 'Sin registros', 'No hay expedientes para exportar.');
      return;
    }

    const datosPlanos = lista.map((e) => ({
      Numero_Control: e.numControl,
      CURP: e.persona?.curp || 'HISTORICO_SIN_CURP',
      Nombre_Completo: this.getNombreCompleto(e),
      Carrera: e.carrera || '',
      Modalidad: e.modalidad || 'PRESENCIAL',
      Estatus: e.estatus || 'ACTIVO',
    }));

    const cabeceras = Object.keys(datosPlanos[0]).join(',') + '\r\n';
    const filas = datosPlanos
      .map((obj) => Object.values(obj).map((val) => `"${String(val).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), cabeceras + filas], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Padron_SIGAH_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    this.notificaciones.mostrar('exito', 'Exportación Exitosa', 'El padrón CSV se descargó correctamente.');
    this.limpiarSeleccionMasiva();
  }

  // =========================================================
  // MÉTRICAS OPERATIVAS PARA VENTANILLA (PADRÓN ACTIVO)
  // =========================================================
  get metricasVentanilla() {
    const total = this.listaExpedientes.length;
    if (total === 0) {
      return {
        conPdf: 0,
        sinPdf: 0,
        porcentajeDigitalizacion: 0,
        presencial: 0,
        virtual: 0,
        distancia: 0,
        pctPresencial: 0,
        pctVirtual: 0,
        pctDistancia: 0,
        totalBajas: 0,
        totalFase1: 0,
        totalCompletos: 0,
      };
    }

    let conPdf = 0;
    let presencial = 0;
    let virtual = 0;
    let distancia = 0;
    let totalBajas = 0;
    let totalFase1 = 0;
    let totalCompletos = 0;

    for (const exp of this.listaExpedientes) {
      const pdfs = exp.archivosDigitales?.length || exp.archivos?.length || 0;
      if (pdfs > 0) conPdf++;

      const mod = (exp.modalidad || 'PRESENCIAL').toUpperCase();
      if (mod === 'VIRTUAL') virtual++;
      else if (mod.includes('DISTANCIA')) distancia++;
      else presencial++;

      if (this.esBajaDefinitiva(exp)) totalBajas++;
      else if (this.esCurpProvisional(exp)) totalFase1++;
      else totalCompletos++;
    }

    return {
      conPdf,
      sinPdf: total - conPdf,
      porcentajeDigitalizacion: Math.round((conPdf / total) * 100),
      presencial,
      virtual,
      distancia,
      pctPresencial: Math.round((presencial / total) * 100),
      pctVirtual: Math.round((virtual / total) * 100),
      pctDistancia: Math.round((distancia / total) * 100),
      totalBajas,
      totalFase1,
      totalCompletos,
    };
  }

  get porcentajeMeta60k(): number {
    const base = this.totalGlobalDemografia || this.listaExpedientes.length;
    return Math.min(100, Number(((base / 60000) * 100).toFixed(2)));
  }

  // =========================================================
  // MECÁNICA DE TARJETAS INTERACTIVAS DESTACADAS (KPI Y CARD)
  // =========================================================
  filtrarDesdeKpi(destino: FiltroExpedientesGeneral): void {
    if (destino === 'FASE_1' && this.filtroActivo === 'FASE_1') {
      this.setFiltro('TODOS');
      return;
    }
    if (this.filtroActivo === destino && destino !== 'TODOS') {
      this.setFiltro('TODOS');
      return;
    }
    this.setFiltro(destino);
  }

  destacarExpediente(exp: Expediente): void {
    if (this.expedienteDestacado?.numControl === exp.numControl) {
      this.expedienteDestacado = null;
    } else {
      this.expedienteDestacado = exp;
    }
    this.cdr.detectChanges();
  }

  esExpedienteDestacado(exp: Expediente): boolean {
    return this.expedienteDestacado?.numControl === exp.numControl;
  }

  limpiarDestacado(): void {
    this.expedienteDestacado = null;
    this.cdr.detectChanges();
  }

  // =========================================================
  // MOTOR DE GRÁFICA CIRCULAR (DONUT SVG) DE CARRERAS
  // =========================================================
  private reconstruirDonutCarreras(): void {
    let fuente: Array<{ carrera: string; total: number }> = [];

    if (this.demografiaCarrerasServidor.length > 0) {
      fuente = this.demografiaCarrerasServidor
        .filter((c) => Number(c.total) > 0)
        .map((c) => ({ carrera: String(c.carrera || 'Sin carrera'), total: Number(c.total) }));
    } else {
      const conteo = new Map<string, number>();
      for (const exp of this.listaExpedientes) {
        const nom = String(exp.carrera || 'Sin carrera');
        conteo.set(nom, (conteo.get(nom) || 0) + 1);
      }
      fuente = Array.from(conteo.entries()).map(([carrera, total]) => ({ carrera, total }));
    }

    fuente.sort((a, b) => b.total - a.total);
    const totalGlobal = fuente.reduce((acc, item) => acc + item.total, 0);
    this.totalCarrerasDonut = totalGlobal;

    if (totalGlobal === 0) {
      this.segmentosDonutCarreras = [];
      return;
    }

    const top5 = fuente.slice(0, 5);
    const resto = fuente.slice(5);
    const totalResto = resto.reduce((acc, item) => acc + item.total, 0);

    const filasGrafica = top5.map((item) => {
      const match = this.carreras.find(
        (c) =>
          c.nombre.toLowerCase() === item.carrera.toLowerCase() ||
          c.clave.toLowerCase() === item.carrera.toLowerCase(),
      );
      return {
        idCarrera: match?.idCarrera ?? null,
        clave: match?.clave ?? item.carrera.slice(0, 4).toUpperCase(),
        etiqueta: match?.nombre ?? item.carrera,
        cantidad: item.total,
      };
    });

    if (totalResto > 0) {
      filasGrafica.push({
        idCarrera: null,
        clave: 'OTRAS',
        etiqueta: `Otras carreras (${resto.length})`,
        cantidad: totalResto,
      });
    }

    let offsetAcumulado = 0;
    this.segmentosDonutCarreras = filasGrafica.map((d, idx) => {
      const fraccion = d.cantidad / totalGlobal;
      const arco = fraccion * this.CIRCUNFERENCIA_DONUT;
      const seg: SegmentoDonutCarrera = {
        idCarrera: d.idCarrera,
        clave: d.clave,
        etiqueta: d.etiqueta,
        cantidad: d.cantidad,
        porcentaje: Math.round(fraccion * 100),
        colorHex: this.PALETA_DONUT_ITD[idx % this.PALETA_DONUT_ITD.length],
        strokeDasharray: `${arco} ${this.CIRCUNFERENCIA_DONUT - arco}`,
        strokeDashoffset: -offsetAcumulado,
      };
      offsetAcumulado += arco;
      return seg;
    });
  }

  filtrarPorCarreraDesdeDonut(seg: SegmentoDonutCarrera): void {
    if (!seg.idCarrera) {
      this.idCarreraFiltro = null;
      this.forzarBusquedaInmediata();
      return;
    }
    this.idCarreraFiltro = this.idCarreraFiltro === seg.idCarrera ? null : seg.idCarrera;
    this.forzarBusquedaInmediata();
  }
}