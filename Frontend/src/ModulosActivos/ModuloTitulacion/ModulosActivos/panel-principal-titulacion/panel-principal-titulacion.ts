import {
  Component,
  OnInit,
  HostListener,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalPrestarFisico } from '../../../ModuloVentanilla/ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { ModalIniciarTramite } from '../../ModuloComponentes/modal-iniciar-tramite/modal-iniciar-tramite';
import { DrawerFiscalizacionFase1 } from '../../ModuloComponentes/drawer-fase1-verificacion/drawer-fiscalizacion-fase1';
import { ModalNoInconvenienciaFase2 } from '../../ModuloComponentes/modal-fase2-no-inconveniencia/modal-no-inconveniencia-fase2';
import { EstacionActoProtocolarioFase3 } from '../../ModuloComponentes/modal-fase3-acto-protocolario/estacion-acto-protocolario-fase3';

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
  CATALOGO_CARRERAS_ITD
} from '../../../../ModelosActivos/ModelosAplicacion.model';

export interface PasoPipelineVista {
  codigo: EstadoTitulacionFSM;
  numero: number;
  tituloCorto: string;
  fase: 1 | 2 | 3;
  porcentaje: number;
  icono: string;
}

@Component({
  selector: 'app-panel-principal-titulacion',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    DrawerExpedienteDetalle,
    ModalPrestarFisico,
    ModalIniciarTramite,
    DrawerFiscalizacionFase1,
    ModalNoInconvenienciaFase2,
    EstacionActoProtocolarioFase3
  ],
  templateUrl: './panel-principal-titulacion.html',
  styleUrl: './panel-principal-titulacion.scss',
  providers: [DatePipe]
})
export class PanelPrincipalTitulacion implements OnInit {
  private titulacionService = inject(TitulacionFrontendService);
  private impresionService = inject(ImpresionService);
  private notificaciones = inject(NotificacionesService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  public usuario$: PerfilUsuarioDTO | null;
  public saludoDelDia: string = 'Buen día';
  public today: Date = new Date();
  public EstadoFSM = EstadoTitulacionFSM;

  // Modo de visualización exclusivo del Centro de Mando Principal
  public modoVistaTablero: 'RUTA_HORIZONTAL' | 'KANBAN_FASES' = 'RUTA_HORIZONTAL';

  // Lista maestra y Expediente Activo en la Barra Principal Dinámica
  public listaTramites: TramiteTitulacionItem[] = [];
  public tramiteActivoBarra: TramiteTitulacionItem | null = null;
  public estaCargando: boolean = true;
  public animarCambioLista: boolean = false;

  // Buscador, Modo Lector QR y Filtros
  public terminoBusqueda: string = '';
  public modoLectorQrActivo: boolean = false;
  public modoAuditoriaBloqueos: boolean = false;
  public filtroFase: 'TODOS' | 'FASE_1' | 'FASE_2' | 'FASE_3' | 'FINALIZADOS' = 'TODOS';
  public ordenActivo: 'URGENCIA_PROTOCOLO' | 'PROGRESO_DESC' | 'MATRICULA' = 'URGENCIA_PROTOCOLO';
  public seleccionMasivaTramites: TramiteTitulacionItem[] = [];

  // Control de Modales y Drawers por Fase
  public mostrarModalIniciarTramite: boolean = false;
  public mostrarDrawerFase1: boolean = false;
  public mostrarModalFase2: boolean = false;
  public mostrarEstacionFase3: boolean = false;
  public mostrarDrawer360: boolean = false;
  public expedienteSeleccionadoDrawer: Expediente | null = null;
  public mostrarModalPrestamo: boolean = false;
  public modoModalPrestamo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER' = 'SOLICITAR';

  // Contadores Animados de los 4 KPIs
  public kpisAnimados = {
    fiscalizacion: 0,
    noInconveniencia: 0,
    actosProgramados: 0,
    firmasYSep: 0
  };

  // Los 8 Pasos del Grafo Dirigido Acíclico (Inspector Superior)
  public readonly pasosPipelineFSM: PasoPipelineVista[] = [
    { codigo: EstadoTitulacionFSM.PASO_1_REGISTRO, numero: 1, tituloCorto: 'Apertura Trámite', fase: 1, porcentaje: 12.5, icono: 'bi-shield-lock-fill' },
    { codigo: EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS, numero: 2, tituloCorto: 'Revisión 10/10', fase: 1, porcentaje: 25.0, icono: 'bi-file-earmark-check-fill' },
    { codigo: EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN, numero: 3, tituloCorto: 'Proyecto y Pago', fase: 2, porcentaje: 37.5, icono: 'bi-journal-bookmark-fill' },
    { codigo: EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA, numero: 4, tituloCorto: 'Constancia 006-02', fase: 2, porcentaje: 50.0, icono: 'bi-patch-check-fill' },
    { codigo: EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO, numero: 5, tituloCorto: 'Sínodo (006-03)', fase: 3, porcentaje: 62.5, icono: 'bi-calendar2-week-fill' },
    { codigo: EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA, numero: 6, tituloCorto: 'Firmas en Acta (3/3)', fase: 3, porcentaje: 75.0, icono: 'bi-pen-fill' },
    { codigo: EstadoTitulacionFSM.PASO_8_TRAMITE_SEP, numero: 7, tituloCorto: 'Registro Cédula', fase: 3, porcentaje: 87.5, icono: 'bi-patch-check' },
    { codigo: EstadoTitulacionFSM.FINALIZADO_ENTREGADO, numero: 8, tituloCorto: 'Título Entregado', fase: 3, porcentaje: 100.0, icono: 'bi-award-fill' }
  ];

  constructor() {
    this.usuario$ = this.authService.usuarioActual();
  }

  ngOnInit(): void {
    this.calcularSaludo();
    this.cargarTramitesTitulacion();
  }

  @HostListener('window:keydown.control.b', ['$event'])
  onAtajoNuevoTramite(event: Event): void {
    event.preventDefault();
    this.mostrarModalIniciarTramite = true;
  }

  private calcularSaludo(): void {
    const hora = this.today.getHours();
    this.saludoDelDia =
      hora >= 5 && hora < 12
        ? 'Buenos días'
        : hora >= 12 && hora < 19
          ? 'Buenas tardes'
          : 'Buenas noches';
  }

  trackByIdTramite(index: number, item: TramiteTitulacionItem): string {
    return item.idTramite || item.folio;
  }

  // =========================================================
  // 1. CARGA Y SELECCIÓN DINÁMICA EN EL INSPECTOR SUPERIOR
  // =========================================================
  cargarTramitesTitulacion(): void {
    this.estaCargando = true;
    this.cdr.detectChanges();

    this.titulacionService.listarTramitesActivos().subscribe({
      next: tramites => {
        this.listaTramites = tramites || [];
        this.seleccionMasivaTramites = [];
        this.estaCargando = false;
        this.calcularYAnimarKpis();

        if (this.tramiteActivoBarra) {
          const actualizado = this.listaTramites.find(
            t => t.idTramite === this.tramiteActivoBarra?.idTramite
          );
          this.tramiteActivoBarra = actualizado || null;
        }

        this.cdr.detectChanges();
      },
      error: () => {
        this.listaTramites = [];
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

  get porcentajeAvanceGlobalFlujo(): number {
    if (this.listaTramites.length === 0) return 0;
    const suma = this.listaTramites.reduce((acc, t) => acc + Number(t.progresoPorcentaje || 0), 0);
    return Math.round(suma / this.listaTramites.length);
  }

  esPasoCompletadoEnBarra(paso: PasoPipelineVista): boolean {
    if (!this.tramiteActivoBarra) {
      return this.porcentajeAvanceGlobalFlujo >= paso.porcentaje;
    }
    return Number(this.tramiteActivoBarra.progresoPorcentaje) >= paso.porcentaje;
  }

  // =========================================================
  // 2. NAVEGACIÓN VISUAL: RUTA HORIZONTAL Y TABLERO KANBAN
  // =========================================================
  cambiarModoVista(modo: 'RUTA_HORIZONTAL' | 'KANBAN_FASES'): void {
    if (this.modoVistaTablero === modo) return;
    this.modoVistaTablero = modo;
    this.dispararAnimacionLista();
  }

  dispararAnimacionLista(): void {
    this.animarCambioLista = true;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.animarCambioLista = false;
      this.cdr.detectChanges();
    }, 280);
  }

  /**
   * Devuelve 1 (Fiscalización), 2 (No Inconveniencia), 3 (Sínodo y Actas) o 4 (Título Entregado)
   */
  obtenerNumeroFaseActual(t: TramiteTitulacionItem): 1 | 2 | 3 | 4 {
    if (
      t.estatusActual === EstadoTitulacionFSM.PASO_1_REGISTRO ||
      t.estatusActual === EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS
    ) {
      return 1;
    }
    if (
      t.estatusActual === EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN ||
      t.estatusActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA
    ) {
      return 2;
    }
    if (t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO) {
      return 4;
    }
    return 3;
  }

  abrirFaseDesdeHito(
    tramite: TramiteTitulacionItem,
    faseDestino: 1 | 2 | 3,
    event?: Event
  ): void {
    event?.stopPropagation();
    this.tramiteActivoBarra = tramite;

    if (faseDestino === 1) {
      this.mostrarDrawerFase1 = true;
    } else if (faseDestino === 2) {
      this.mostrarModalFase2 = true;
    } else {
      this.mostrarEstacionFase3 = true;
    }
    this.cdr.detectChanges();
  }

  obtenerPorColumnaKanban(columna: 1 | 2 | 3 | 4): TramiteTitulacionItem[] {
    return this.tramitesFiltrados.filter(t => this.obtenerNumeroFaseActual(t) === columna);
  }

  // =========================================================
  // 3. RESOLUCIÓN LIMPIA DE DATOS Y METADATOS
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

  obtenerNombreTitular(tramite: TramiteTitulacionItem): string {
    const p = (tramite.expediente?.persona || {}) as {
      nombre?: string;
      primerApellido?: string;
      segundoApellido?: string;
    };
    const partes = [p.nombre, p.primerApellido, p.segundoApellido]
      .map(v => (v || '').trim())
      .filter(v => v && v.toUpperCase() !== 'N/A');
    return partes.join(' ') || 'Egresado Registrado';
  }

  obtenerCarreraLimpia(tramite: TramiteTitulacionItem | null): string {
    const c: any = tramite?.expediente?.carrera;
    if (!c) return 'Ingeniería en Sistemas Computacionales';
    if (typeof c === 'string') return c;
    if (typeof c === 'object') {
      return (
        c.nombre ||
        CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
        'Ingeniería ITD'
      );
    }
    return 'Ingeniería ITD';
  }

  tieneRolFirmadoEnTramite(
    tramite: TramiteTitulacionItem | null,
    rol: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL'
  ): FirmaSinodalItem | undefined {
    return tramite?.firmasSinodo?.find(f => f.rolSinodal === rol);
  }

  get pendientesQuorumSinodalList(): TramiteTitulacionItem[] {
    return this.listaTramites
      .filter(
        t =>
          t.estatusActual === EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO ||
          t.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA
      )
      .slice(0, 5);
  }

  get candidatosMencionCount(): number {
    return this.listaTramites.filter(
      t => Boolean(t.pagosConciliados?.candidatoMencionHonorifica) || Number(t.pagosConciliados?.promedioGeneral || 0) >= 95
    ).length;
  }

  get topCarrerasActivas(): { carrera: string; total: number; porcentaje: number }[] {
    const conteo = new Map<string, number>();
    for (const t of this.listaTramites) {
      const nom = this.obtenerCarreraLimpia(t);
      conteo.set(nom, (conteo.get(nom) || 0) + 1);
    }
    const base = Math.max(1, this.listaTramites.length);
    return Array.from(conteo.entries())
      .map(([carrera, total]) => ({
        carrera,
        total,
        porcentaje: Math.round((total / base) * 100)
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 4);
  }

  // =========================================================
  // 4. ACCIONES CONTEXTUALES E IMPRESIÓN PDFMAKE
  // =========================================================
  ejecutarAccionContextualExpediente(tramite: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    this.tramiteActivoBarra = tramite;

    if (
      tramite.estatusActual === EstadoTitulacionFSM.PASO_1_REGISTRO ||
      tramite.estatusActual === EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS
    ) {
      this.mostrarDrawerFase1 = true;
      this.cdr.detectChanges();
      return;
    }

    if (
      tramite.estatusActual === EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN ||
      tramite.estatusActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA
    ) {
      this.mostrarModalFase2 = true;
      this.cdr.detectChanges();
      return;
    }

    this.mostrarEstacionFase3 = true;
    this.cdr.detectChanges();
  }

  imprimirCaratulaExpediente(tramite: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    if (tramite?.expediente) {
      this.impresionService.imprimirCaratulaExpediente(tramite.expediente);
    }
  }

  descargarPdfNoInconveniencia006_02(tramiteParam?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const t = tramiteParam || this.tramiteActivoBarra || this.listaTramites[0];
    if (!t) return;

    const numCtrl = t.expediente?.numControl || 'S/N';
    const meta = t.pagosConciliados || {} as any;
    const operador =
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto || 'Jefatura de Titulación';

    this.impresionService.imprimirConstanciaNoInconveniencia006_02({
      folioTramite: t.folio,
      folioOficio006_02: meta.folioNoInconveniencia006_02 || `TecNM-006-02-${numCtrl}`,
      numControl: numCtrl,
      nombreEgresado: this.obtenerNombreTitular(t),
      carrera: this.obtenerCarreraLimpia(t),
      modalidad: meta.modalidadTitulacion || 'RESIDENCIA_PROFESIONAL',
      tituloProyecto: meta.tituloProyecto || `Proyecto de Titulación Integral — ${numCtrl}`,
      candidatoMencion: Boolean(meta.candidatoMencionHonorifica),
      operadorEmite: operador
    });
  }

  descargarPdfAvisoSinodales006_03(tramiteParam?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const t = tramiteParam || this.tramiteActivoBarra || this.listaTramites[0];
    if (!t) return;

    const numCtrl = t.expediente?.numControl || 'S/N';
    const meta = t.pagosConciliados || {} as any;

    this.impresionService.imprimirAvisoActoProtocolario006_03({
      folioTramite: t.folio,
      folioAviso006_03: meta.folioAvisoSinodales006_03 || `TecNM-006-03-${numCtrl}`,
      numControl: numCtrl,
      nombreEgresado: this.obtenerNombreTitular(t),
      carrera: this.obtenerCarreraLimpia(t),
      fechaExamen: meta.fechaExamenProtocolario || new Date().toISOString().split('T')[0],
      horaExamen: meta.horaExamenProtocolario || '11:00',
      salaExamen: meta.salaExamen || 'Sala de Titulación A • Edificio Central',
      presidente: meta.presidenteNombre || 'Dr. Marco Antonio Gurrola',
      secretario: meta.secretarioNombre || 'M.C. Claudia Elena Vázquez',
      vocal: meta.vocalNombre || 'Ing. Roberto Carlos Salinas',
      suplente: meta.suplenteNombre || 'M.I. Fernando Hernández',
      libroNumero: meta.libroActasNumero || 'L-2026-IV',
      fojaNumero: meta.fojaActaNumero || `FJ-${numCtrl.slice(-4)}`
    });
  }

  abrirCustodiaFisicaOtp(modo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER'): void {
    const objetivo = this.tramiteActivoBarra || this.listaTramites[0];
    this.modoModalPrestamo = modo;
    this.expedienteSeleccionadoDrawer = (objetivo?.expediente as Expediente) || null;
    this.mostrarModalPrestamo = true;
    this.cdr.detectChanges();
  }

  abrirVisor360Expediente(tramite: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    if (tramite?.expediente) {
      this.expedienteSeleccionadoDrawer = {
        ...tramite.expediente,
        carrera: this.obtenerCarreraLimpia(tramite)
      } as Expediente;
      this.mostrarDrawer360 = true;
      this.cdr.detectChanges();
    }
  }

  irAEscanerOcr(): void {
    this.router.navigate(['/titulacion/digitalizacion']);
  }

  // =========================================================
  // 5. FILTROS, LECTOR QR Y EXPORTACIÓN EXCEL
  // =========================================================
  toggleModoLectorQr(): void {
    this.modoLectorQrActivo = !this.modoLectorQrActivo;
    this.cdr.detectChanges();
  }

  ejecutarAccionRapidaBuscador(): void {
    const q = this.terminoBusqueda.trim().toUpperCase();
    if (!q) return;
    const coincidencia = this.listaTramites.find(
      t =>
        (t.expediente?.numControl || '').toUpperCase() === q ||
        (t.folio || '').toUpperCase() === q
    );
    if (coincidencia) {
      this.tramiteActivoBarra = coincidencia;
      this.terminoBusqueda = '';
      this.cdr.detectChanges();
    }
  }

  exportarBitacoraTitulacionExcel(): void {
    const origen =
      this.seleccionMasivaTramites.length > 0 ? this.seleccionMasivaTramites : this.tramitesFiltrados;
    if (origen.length === 0) return;

    const filasPlanas = origen.map(t => ({
      Folio_FSM: t.folio,
      Matricula: t.expediente?.numControl || 'S/N',
      Sustentante: this.obtenerNombreTitular(t),
      Carrera: this.obtenerCarreraLimpia(t),
      Etapa: this.obtenerEtiquetaFase(t.estatusActual),
      Avance_Porcentaje: `${t.progresoPorcentaje}%`,
      Firmas_Sinodo: `${t.firmasSinodo?.length || 0}/3`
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
    link.download = `Padron_Titulacion_SIGAH_${new Date().getTime()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  get tramitesFiltrados(): TramiteTitulacionItem[] {
    let lista = [...this.listaTramites];

    if (this.modoAuditoriaBloqueos) {
      lista = lista.filter(
        t => !t.documentosValidados || t.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA
      );
    }

    if (this.filtroFase === 'FASE_1') {
      lista = lista.filter(
        t =>
          t.estatusActual === EstadoTitulacionFSM.PASO_1_REGISTRO ||
          t.estatusActual === EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS
      );
    } else if (this.filtroFase === 'FASE_2') {
      lista = lista.filter(
        t =>
          t.estatusActual === EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN ||
          t.estatusActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA
      );
    } else if (this.filtroFase === 'FASE_3') {
      lista = lista.filter(
        t =>
          t.estatusActual === EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO ||
          t.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA
      );
    } else if (this.filtroFase === 'FINALIZADOS') {
      lista = lista.filter(
        t =>
          t.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP ||
          t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO
      );
    }

    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter(t => {
        const numCtrl = (t.expediente?.numControl || '').toLowerCase();
        const folio = (t.folio || '').toLowerCase();
        const nombre = this.obtenerNombreTitular(t).toLowerCase();
        const carrera = this.obtenerCarreraLimpia(t).toLowerCase();
        return numCtrl.includes(q) || folio.includes(q) || nombre.includes(q) || carrera.includes(q);
      });
    }

    if (this.ordenActivo === 'PROGRESO_DESC') {
      lista.sort((a, b) => Number(b.progresoPorcentaje) - Number(a.progresoPorcentaje));
    } else if (this.ordenActivo === 'MATRICULA') {
      lista.sort((a, b) =>
        (a.expediente?.numControl || '').localeCompare(b.expediente?.numControl || '')
      );
    }

    return lista;
  }

  setFiltroFase(fase: 'TODOS' | 'FASE_1' | 'FASE_2' | 'FASE_3' | 'FINALIZADOS'): void {
    this.filtroFase = this.filtroFase === fase && fase !== 'TODOS' ? 'TODOS' : fase;
    this.dispararAnimacionLista();
  }

  obtenerEtiquetaFase(estatus: string): string {
    const encontrado = this.pasosPipelineFSM.find(p => p.codigo === estatus);
    return encontrado ? encontrado.tituloCorto : estatus;
  }

  obtenerTextoBotonContextual(estatus: string): string {
    switch (estatus) {
      case EstadoTitulacionFSM.PASO_1_REGISTRO:
      case EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS:
        return 'Revisar Fase 1';
      case EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN:
      case EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA:
        return 'Emitir 006-02';
      case EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO:
        return 'Asignar Sínodo';
      case EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA:
        return 'Firmar Acta';
      case EstadoTitulacionFSM.PASO_8_TRAMITE_SEP:
        return 'Registrar Cédula';
      default:
        return 'Concluido 100%';
    }
  }

  private calcularYAnimarKpis(): void {
    const f1 = this.listaTramites.filter(
      t =>
        t.estatusActual === EstadoTitulacionFSM.PASO_1_REGISTRO ||
        t.estatusActual === EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS
    ).length;

    const f2 = this.listaTramites.filter(
      t =>
        t.estatusActual === EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN ||
        t.estatusActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA
    ).length;

    const f3 = this.listaTramites.filter(
      t =>
        t.estatusActual === EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO ||
        t.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA
    ).length;

    const fin = this.listaTramites.filter(
      t =>
        t.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP ||
        t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO
    ).length;

    this.animarKpi('fiscalizacion', f1);
    this.animarKpi('noInconveniencia', f2);
    this.animarKpi('actosProgramados', f3);
    this.animarKpi('firmasYSep', fin);
  }

  private animarKpi(
    llave: 'fiscalizacion' | 'noInconveniencia' | 'actosProgramados' | 'firmasYSep',
    objetivo: number
  ): void {
    if (!objetivo || objetivo <= 0) {
      this.kpisAnimados[llave] = 0;
      return;
    }
    let actual = 0;
    const paso = Math.max(1, Math.ceil(objetivo / 16));
    const timer = setInterval(() => {
      actual += paso;
      if (actual >= objetivo) {
        this.kpisAnimados[llave] = objetivo;
        clearInterval(timer);
      } else {
        this.kpisAnimados[llave] = actual;
      }
      this.cdr.detectChanges();
    }, 25);
  }
}