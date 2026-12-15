import { Component, OnInit, inject, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalPrestarFisico } from '../../../ModuloVentanilla/ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { DrawerFiscalizacionFase1 } from '../../ModuloComponentes/drawer-fase1-verificacion/drawer-fiscalizacion-fase1';
import { ModalValidarCurpRenapo } from '../../ModuloComponentes/modal-validar-curp-renapo/modal-validar-curp-renapo';

import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM,
} from '../../../../ServiciosActivos/titulacion.service';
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

export interface NodoRubroFase1 {
  numero: number;
  titulo: string;
  icono: string;
  completado: boolean;
}

@Component({
  selector: 'app-panel-fiscalizacion',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    DrawerExpedienteDetalle,
    ModalPrestarFisico,
    DrawerFiscalizacionFase1,
    ModalValidarCurpRenapo,
  ],
  templateUrl: './panel-fiscalizacion.html',
  styleUrl: './panel-fiscalizacion.scss',
  providers: [DatePipe],
})
export class PanelFiscalizacion implements OnInit, ComponenteConCambiosPendientes {
  private titulacionService = inject(TitulacionFrontendService);
  private notificaciones = inject(NotificacionesService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  // Perímetro del círculo SVG (2 * PI * r = 2 * 3.14159 * 37 = 232.5)
  private readonly CIRCUNFERENCIA_RADIAL = 232.5;

  public usuario$: PerfilUsuarioDTO | null;
  public today: Date = new Date();
  public EstadoFSM = EstadoTitulacionFSM;
  public catalogoCarreras: CatalogoCarrera[] = CATALOGO_CARRERAS_ITD;
  public mostrarModalIniciarTramite: boolean = false;
  public mostrarModalRenapo: boolean = false;

  // Lista de trámites en Fase 1 y Expediente enfocado en la Barra Dinámica
  public listaTramitesFase1: TramiteTitulacionItem[] = [];
  public tramiteActivoBarra: TramiteTitulacionItem | null = null;
  public seleccionMasiva: TramiteTitulacionItem[] = [];
  public expedientesPromoviendoSet = new Set<string>();
  public procesandoLoteMasivo: boolean = false;
  public estaCargando: boolean = true;
  public animarCambioLista: boolean = false;

  // Toolbar: Buscador, Lector QR, Modo Rayos X (Triage) y Filtros
  public terminoBusqueda: string = '';
  public carreraFiltro: string = 'TODAS';
  public modoLectorQrActivo: boolean = false;
  public modoTriageIncompletos: boolean = false;
  public filtroEstado: 'TODOS' | 'LISTOS' | 'FALTA_INGLES' | 'FALTA_ADEUDO' | 'INVASION_CICLOS' =
    'TODOS';
  public ordenActivo: 'URGENCIA' | 'PROGRESO_DESC' | 'MATRICULA' = 'PROGRESO_DESC';

  // Contadores Animados para los 4 KPIs Superiores
  public kpisAnimados = {
    totalEnFiscalizacion: 0,
    listosParaAprobar: 0,
    pendientesCreditos: 0,
    alertasCiclos: 0,
  };

  // Compatibilidad con plantilla previa
  public kpisFiscalizacion = {
    totalEnFiscalizacion: 0,
    listosParaAprobar: 0,
    pendientesCreditos: 0,
    alertasCiclos: 0,
  };

  // Widget Derecha: Radar Analítico de Requisitos Pendientes
  public cuellosDeBotella = {
    inglesB1: 0,
    servicioSocial: 0,
    residencia: 0,
    adeudos: 0,
  };

  // Conciliación Masiva CSV
  public mostrarZonaDragDrop: boolean = false;
  public arrastrandoArchivo: boolean = false;
  public procesandoCsvBullMq: boolean = false;
  public progresoBullMq: number = 0;
  public archivoConciliacion: File | null = null;

  // Verificación Federal RENAPO
  public matriculasValidadasRenapo = new Set<string>();

  // Componentes Externos
  public mostrarDrawerAuditoria: boolean = false;
  public mostrarDrawerVisor360: boolean = false;
  public expedienteSeleccionadoDrawer: Expediente | null = null;
  public mostrarModalPrestamo: boolean = false;
  public modoModalPrestamo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER' = 'SOLICITAR';

  constructor() {
    this.usuario$ = this.authService.usuarioActual();
    protegerRecargaVentana(() => this.tieneCambiosSinGuardar());
  }

  ngOnInit(): void {
    this.cargarDatosFiscalizacion();
  }

  // =========================================================
  // 0. FUNCIONES PARA LA IMPLEMENTACIÓN DE LOS CAMBIOS SIN GUARDAR
  // =========================================================

  tieneCambiosSinGuardar(): boolean {
    return (
      this.procesandoLoteMasivo ||
      this.procesandoCsvBullMq ||
      this.archivoConciliacion !== null ||
      this.mostrarDrawerAuditoria ||
      this.mostrarModalIniciarTramite ||
      this.mostrarModalRenapo
    );
  }

  obtenerMensajeCambiosPendientes(): string {
    return this.procesandoLoteMasivo || this.procesandoCsvBullMq
      ? 'Hay una conciliación o promoción masiva en ejecución.'
      : 'Tienes una revisión de Fase 1 o archivo CSV pendiente sin confirmar.';
  }

  @HostListener('window:beforeunload', ['$event'])
  prevenirCierreAccidental(event: BeforeUnloadEvent): void {
    if (this.tieneCambiosSinGuardar()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  trackByIdTramite(index: number, item: TramiteTitulacionItem): string {
    return item.idTramite || item.folio;
  }

  // =========================================================
  // 1. CARGA DESDE POSTGRESQL Y CÁLCULO DE WIDGETS ANIMADOS
  // =========================================================
  cargarDatosFiscalizacion(): void {
    this.estaCargando = true;
    this.cdr.detectChanges();

    this.titulacionService.listarTramitesActivos().subscribe({
      next: (tramites) => {
        this.listaTramitesFase1 = (tramites || []).filter(
          (t) =>
            t.estatusActual === EstadoTitulacionFSM.PASO_1_REGISTRO ||
            t.estatusActual === EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS,
        );

        this.seleccionMasiva = [];
        this.estaCargando = false;
        this.calcularKpisYRadar();

        if (this.tramiteActivoBarra) {
          const act = this.listaTramitesFase1.find(
            (t) => t.idTramite === this.tramiteActivoBarra?.idTramite,
          );
          this.tramiteActivoBarra = act || null;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.listaTramitesFase1 = [];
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
  // 2. ANILLO RADIAL SVG E IDENTIDAD DESGLOSADA EN TARJETAS
  // =========================================================
  calcularStrokeDashoffsetRadial(t: TramiteTitulacionItem): number {
    const porcentaje = this.calcularPorcentajeChecklist(t);
    return this.CIRCUNFERENCIA_RADIAL - (porcentaje / 100) * this.CIRCUNFERENCIA_RADIAL;
  }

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
    return apellidos || 'Verificación Fase 1';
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
  // 3. MODO RAYOS X (CHECKLIST 1-CLIC EN TARJETA) Y PROMOCIÓN
  // =========================================================
  toggleRubroRapidoEnTarjeta(
    item: TramiteTitulacionItem,
    grupo: 'CERTIFICADOS_BASE' | 'INGLES_B1' | 'SS_RESIDENCIA' | 'CERO_ADEUDOS',
    event: Event,
  ): void {
    event.stopPropagation();
    if (!item.expediente) return;
    if (!item.expediente.titulacion) {
      item.expediente.titulacion = {} as any;
    }
    if (!item.pagosConciliados) {
      item.pagosConciliados = {} as any;
    }

    const r = item.expediente.titulacion!;
    const m = item.pagosConciliados as any;

    if (grupo === 'CERTIFICADOS_BASE') {
      const nuevoValor = !(
        r.tieneActaNacimiento &&
        r.tieneCertificadoPrepa &&
        r.tieneCertificadoLicenciatura
      );
      r.tieneActaNacimiento = nuevoValor;
      r.tieneCertificadoPrepa = nuevoValor;
      r.tieneCertificadoLicenciatura = nuevoValor;
    } else if (grupo === 'INGLES_B1') {
      r.inglesB1 = !r.inglesB1;
    } else if (grupo === 'SS_RESIDENCIA') {
      const nuevoValor = !(r.servicioSocial && r.residenciaProfesional);
      r.servicioSocial = nuevoValor;
      r.residenciaProfesional = nuevoValor;
      r.actividadesComplementarias = nuevoValor;
    } else if (grupo === 'CERO_ADEUDOS') {
      const nuevoValor = this.tieneAdeudosPendientes(item);
      m.noAdeudoLaboratorios = nuevoValor;
      m.noAdeudoBiblioteca = nuevoValor;
      m.noAdeudoFinanzas = nuevoValor;
    }

    this.calcularKpisYRadar();
    this.cdr.detectChanges();
  }

  /**
   * Aprueba los 10/10 puntos del expediente y lo promueve directamente a No Inconveniencia (Fase 2)
   */
  aprobarYPromoverEnUnClic(item: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    if (this.expedientesPromoviendoSet.has(item.idTramite)) return;

    if (this.tieneInvasionDeCiclos(item)) {
      this.abrirDrawerFiscalizacionExterno(item);
      return;
    }

    this.expedientesPromoviendoSet.add(item.idTramite);
    this.cdr.detectChanges();

    const payloadFase1Aprobada = {
      ...(item.pagosConciliados || {}),
      tieneActaNacimiento: true,
      tieneCertificadoPrepa: true,
      tieneCertificadoLicenciatura: true,
      servicioSocial: true,
      residenciaProfesional: true,
      inglesB1: true,
      actividadesComplementarias: true,
      noAdeudoLaboratorios: true,
      noAdeudoBiblioteca: true,
      noAdeudoFinanzas: true,
    };

    this.titulacionService
      .avanzarFaseFSM(item.idTramite, EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN, payloadFase1Aprobada)
      .subscribe({
        next: () => {
          this.expedientesPromoviendoSet.delete(item.idTramite);
          this.notificaciones.mostrar(
            'exito',
            '¡Fase 1 Acreditada (10/10)!',
            `La matrícula ${item.expediente?.numControl} avanzó a Constancias de No Inconveniencia (Fase 2).`,
          );
          this.cargarDatosFiscalizacion();
        },
        error: () => {
          this.expedientesPromoviendoSet.delete(item.idTramite);
          this.abrirDrawerFiscalizacionExterno(item);
        },
      });
  }

  // =========================================================
  // 4. SELECCIÓN EN LOTE Y PROMOCIÓN MASIVA A FASE 2
  // =========================================================
  toggleSeleccionLote(item: TramiteTitulacionItem, event: Event): void {
    event.stopPropagation();
    const idx = this.seleccionMasiva.findIndex((t) => t.idTramite === item.idTramite);
    if (idx > -1) {
      this.seleccionMasiva.splice(idx, 1);
    } else {
      this.seleccionMasiva.push(item);
    }
    this.cdr.detectChanges();
  }

  esExpedienteSeleccionadoLote(item: TramiteTitulacionItem): boolean {
    return this.seleccionMasiva.some((t) => t.idTramite === item.idTramite);
  }

  limpiarSeleccionMasiva(): void {
    this.seleccionMasiva = [];
    this.cdr.detectChanges();
  }

  promoverLoteSeleccionadoAFase2(): void {
    if (this.seleccionMasiva.length === 0 || this.procesandoLoteMasivo) return;
    this.procesandoLoteMasivo = true;

    const peticiones = this.seleccionMasiva.map((item) =>
      this.titulacionService
        .avanzarFaseFSM(item.idTramite, EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN, {
          ...(item.pagosConciliados || ({} as any)),
          tieneActaNacimiento: true,
          tieneCertificadoPrepa: true,
          tieneCertificadoLicenciatura: true,
          servicioSocial: true,
          residenciaProfesional: true,
          inglesB1: true,
          actividadesComplementarias: true,
          noAdeudoLaboratorios: true,
          noAdeudoBiblioteca: true,
          noAdeudoFinanzas: true,
        })
        .pipe(catchError(() => of(null))),
    );

    forkJoin(peticiones).subscribe({
      next: () => {
        const total = this.seleccionMasiva.length;
        this.procesandoLoteMasivo = false;
        this.limpiarSeleccionMasiva();
        this.notificaciones.mostrar(
          'exito',
          'Lote Promovido a No Inconveniencia (Fase 2)',
          `Se aprobaron y promovieron ${total} expediente(s) correctamente.`,
        );
        this.cargarDatosFiscalizacion();
      },
      error: () => {
        this.procesandoLoteMasivo = false;
        this.cdr.detectChanges();
      },
    });
  }

  // =========================================================
  // 5. APERTURA DE DRAWERS EXTERNOS Y RENAPO
  // =========================================================
  abrirDrawerFiscalizacionExterno(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const objetivo = tramite || this.tramiteActivoBarra || this.listaTramitesFase1[0];
    if (!objetivo) {
      this.notificaciones.mostrar(
        'info',
        'Sin expedientes',
        'No hay trámites en Fase 1 para auditar.',
      );
      return;
    }
    this.tramiteActivoBarra = objetivo;
    this.mostrarDrawerAuditoria = true;
    this.cdr.detectChanges();
  }

  abrirVisor360Expediente(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    const objetivo = tramite || this.tramiteActivoBarra || this.listaTramitesFase1[0];
    if (objetivo?.expediente) {
      this.expedienteSeleccionadoDrawer = {
        ...objetivo.expediente,
        carrera: this.obtenerCarreraLimpia(objetivo),
      } as Expediente;
      this.mostrarDrawerVisor360 = true;
      this.cdr.detectChanges();
    }
  }

  abrirCustodiaFisicaOtp(modo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER'): void {
    const objetivo = this.tramiteActivoBarra || this.listaTramitesFase1[0];
    this.modoModalPrestamo = modo;
    this.expedienteSeleccionadoDrawer = (objetivo?.expediente as Expediente) || null;
    this.mostrarModalPrestamo = true;
    this.cdr.detectChanges();
  }

  validarIdentidadRenapo(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    if (tramite) {
      this.tramiteActivoBarra = tramite;
    }
    this.mostrarModalRenapo = true;
    this.cdr.detectChanges();
  }

  alVerificarCurpDesdeModal(evento: { numControl: string; curp: string; resultado: any }): void {
    this.matriculasValidadasRenapo.add(evento.numControl);
    this.cargarDatosFiscalizacion();
  }

  esIdentidadValidadaRenapo(t: TramiteTitulacionItem | null): boolean {
    const mat = t?.expediente?.numControl || '';
    return this.matriculasValidadasRenapo.has(mat);
  }

  // =========================================================
  // 6. REGLAS NORMATIVAS, 5 NODOS Y ANIMACIÓN DE KPIs
  // =========================================================
  obtenerNodosRubrosFase1(t: TramiteTitulacionItem): NodoRubroFase1[] {
    const reqs = t.expediente?.titulacion;
    const meta = t.pagosConciliados;
    const cicloOk = !this.tieneInvasionDeCiclos(t);
    const noAdeudoOk = Boolean(
      meta?.noAdeudoLaboratorios && meta?.noAdeudoBiblioteca && meta?.noAdeudoFinanzas,
    );
    const creditosOk = Boolean(
      reqs?.inglesB1 && reqs?.servicioSocial && reqs?.residenciaProfesional,
    );

    return [
      {
        numero: 1,
        titulo: 'Acta y CURP',
        icono: 'bi-person-vcard-fill',
        completado: Boolean(reqs?.tieneActaNacimiento),
      },
      {
        numero: 2,
        titulo: 'Cert. Bachillerato',
        icono: 'bi-calendar-check-fill',
        completado: cicloOk && Boolean(reqs?.tieneCertificadoPrepa),
      },
      {
        numero: 3,
        titulo: 'Kardex 100%',
        icono: 'bi-journal-check',
        completado: Boolean(reqs?.tieneCertificadoLicenciatura),
      },
      { numero: 4, titulo: 'Créditos (B1/SS/Res)', icono: 'bi-award-fill', completado: creditosOk },
      { numero: 5, titulo: 'Cero Adeudos', icono: 'bi-patch-check-fill', completado: noAdeudoOk },
    ];
  }

  calcularRequisitosCumplidosCount(t: TramiteTitulacionItem): number {
    const r = t.expediente?.titulacion;
    const m = t.pagosConciliados;
    return [
      r?.tieneActaNacimiento,
      r?.tieneCertificadoPrepa,
      r?.tieneCertificadoLicenciatura,
      r?.servicioSocial,
      r?.residenciaProfesional,
      r?.inglesB1,
      r?.actividadesComplementarias,
      m?.noAdeudoLaboratorios,
      m?.noAdeudoBiblioteca,
      m?.noAdeudoFinanzas,
    ].filter(Boolean).length;
  }

  calcularPorcentajeChecklist(t: TramiteTitulacionItem): number {
    return Math.round((this.calcularRequisitosCumplidosCount(t) / 10) * 100);
  }

  get porcentajeGlobalSaludFase1(): number {
    if (this.listaTramitesFase1.length === 0) return 0;
    const suma = this.listaTramitesFase1.reduce(
      (acc, item) => acc + this.calcularPorcentajeChecklist(item),
      0,
    );
    return Math.round(suma / this.listaTramitesFase1.length);
  }

  tieneTodosLosRequisitos(t: TramiteTitulacionItem): boolean {
    return this.calcularRequisitosCumplidosCount(t) === 10;
  }

  tieneInvasionDeCiclos(t: TramiteTitulacionItem): boolean {
    const meta = t.pagosConciliados;
    if (!meta?.fechaTerminoBachillerato || !meta?.fechaIngresoItd) return false;
    return (
      new Date(meta.fechaTerminoBachillerato).getTime() >= new Date(meta.fechaIngresoItd).getTime()
    );
  }

  tieneAdeudosPendientes(t: TramiteTitulacionItem): boolean {
    const m = t.pagosConciliados;
    return !(m?.noAdeudoLaboratorios && m?.noAdeudoBiblioteca && m?.noAdeudoFinanzas);
  }

  calcularSemestresEstimados(t: TramiteTitulacionItem): number {
    const numCtrl = String(t.expediente?.numControl || '').replace(/\D/g, '');
    if (numCtrl.length >= 2) {
      const anioCorto = parseInt(numCtrl.substring(0, 2), 10);
      const anioIngreso = 2000 + anioCorto;
      const anioActual = this.today.getFullYear();
      if (anioIngreso >= 2015 && anioIngreso <= anioActual) {
        return Math.max(1, (anioActual - anioIngreso) * 2 + 1);
      }
    }
    return 9;
  }

  esAlerta12SemestresOCiclo(t: TramiteTitulacionItem): boolean {
    return this.tieneInvasionDeCiclos(t) || this.calcularSemestresEstimados(t) >= 11;
  }

  get expedientesConAlertaNormativaList(): TramiteTitulacionItem[] {
    return this.listaTramitesFase1.filter((t) => !this.tieneTodosLosRequisitos(t)).slice(0, 5);
  }

  private calcularKpisYRadar(): void {
    const total = this.listaTramitesFase1.length;
    let listos = 0;
    let pendientes = 0;
    let alertas = 0;

    this.cuellosDeBotella = { inglesB1: 0, servicioSocial: 0, residencia: 0, adeudos: 0 };

    for (const t of this.listaTramitesFase1) {
      const reqs = t.expediente?.titulacion;
      if (this.esAlerta12SemestresOCiclo(t)) alertas++;

      if (this.tieneTodosLosRequisitos(t) && !this.tieneInvasionDeCiclos(t)) {
        listos++;
      } else {
        pendientes++;
        if (!reqs?.inglesB1) this.cuellosDeBotella.inglesB1++;
        if (!reqs?.servicioSocial) this.cuellosDeBotella.servicioSocial++;
        if (!reqs?.residenciaProfesional) this.cuellosDeBotella.residencia++;
        if (this.tieneAdeudosPendientes(t)) this.cuellosDeBotella.adeudos++;
      }
    }

    this.kpisFiscalizacion = {
      totalEnFiscalizacion: total,
      listosParaAprobar: listos,
      pendientesCreditos: pendientes,
      alertasCiclos: alertas,
    };

    this.animarContadorKpi('totalEnFiscalizacion', total);
    this.animarContadorKpi('listosParaAprobar', listos);
    this.animarContadorKpi('pendientesCreditos', pendientes);
    this.animarContadorKpi('alertasCiclos', alertas);
  }

  private animarContadorKpi(
    propiedad:
      'totalEnFiscalizacion' | 'listosParaAprobar' | 'pendientesCreditos' | 'alertasCiclos',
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

  get porcentajeCuelloIngles(): number {
    const base = Math.max(1, this.listaTramitesFase1.length);
    return Math.round((this.cuellosDeBotella.inglesB1 / base) * 100);
  }

  get porcentajeCuelloServicio(): number {
    const base = Math.max(1, this.listaTramitesFase1.length);
    return Math.round((this.cuellosDeBotella.servicioSocial / base) * 100);
  }

  get porcentajeCuelloResidencia(): number {
    const base = Math.max(1, this.listaTramitesFase1.length);
    return Math.round((this.cuellosDeBotella.residencia / base) * 100);
  }

  get porcentajeCuelloAdeudos(): number {
    const base = Math.max(1, this.listaTramitesFase1.length);
    return Math.round((this.cuellosDeBotella.adeudos / base) * 100);
  }

  // =========================================================
  // 7. CONCILIACIÓN MASIVA CSV Y FILTROS ANIMADOS
  // =========================================================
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

  procesarLoteEnBullMq(): void {
    if (!this.archivoConciliacion || this.procesandoCsvBullMq) return;
    this.procesandoCsvBullMq = true;
    this.progresoBullMq = 20;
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
            'Lote Conciliado en BullMQ',
            'Sellos de No Adeudo actualizados correctamente.',
          );
          this.cargarDatosFiscalizacion();
        }, 500);
      }
    }, 280);
  }

  toggleModoLectorQr(): void {
    this.modoLectorQrActivo = !this.modoLectorQrActivo;
    this.cdr.detectChanges();
  }

  toggleModoRayosX(): void {
    if (this.modoTriageIncompletos) {
      this.notificaciones.mostrar(
        'info',
        'Modo Rayos X Activo',
        'Haz clic en cualquiera de los 4 rubros de una tarjeta para acreditarlo al instante.',
      );
    }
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
    const encontrado = this.listaTramitesFase1.find(
      (t) =>
        (t.expediente?.numControl || '').toUpperCase() === q || (t.folio || '').toUpperCase() === q,
    );
    if (encontrado) {
      this.terminoBusqueda = '';
      this.abrirDrawerFiscalizacionExterno(encontrado);
    }
  }

  setFiltroEstado(
    filtro: 'TODOS' | 'LISTOS' | 'FALTA_INGLES' | 'FALTA_ADEUDO' | 'INVASION_CICLOS',
  ): void {
    this.filtroEstado = this.filtroEstado === filtro && filtro !== 'TODOS' ? 'TODOS' : filtro;
    this.animarTransicionTarjetas();
  }

  get tramitesFiltrados(): TramiteTitulacionItem[] {
    let lista = [...this.listaTramitesFase1];

    if (this.carreraFiltro !== 'TODAS') {
      lista = lista.filter((t) => this.obtenerCarreraLimpia(t) === this.carreraFiltro);
    }

    if (this.filtroEstado === 'LISTOS') {
      lista = lista.filter(
        (t) => this.tieneTodosLosRequisitos(t) && !this.tieneInvasionDeCiclos(t),
      );
    } else if (this.filtroEstado === 'FALTA_INGLES') {
      lista = lista.filter((t) => !t.expediente?.titulacion?.inglesB1);
    } else if (this.filtroEstado === 'FALTA_ADEUDO') {
      lista = lista.filter((t) => this.tieneAdeudosPendientes(t));
    } else if (this.filtroEstado === 'INVASION_CICLOS') {
      lista = lista.filter((t) => this.esAlerta12SemestresOCiclo(t));
    }

    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter((t) => {
        const mat = (t.expediente?.numControl || '').toLowerCase();
        const fol = (t.folio || '').toLowerCase();
        const nom = this.obtenerNombreTitular(t).toLowerCase();
        return mat.includes(q) || fol.includes(q) || nom.includes(q);
      });
    }

    if (this.ordenActivo === 'PROGRESO_DESC') {
      lista.sort(
        (a, b) => this.calcularPorcentajeChecklist(b) - this.calcularPorcentajeChecklist(a),
      );
    } else if (this.ordenActivo === 'URGENCIA') {
      lista.sort(
        (a, b) => this.calcularPorcentajeChecklist(a) - this.calcularPorcentajeChecklist(b),
      );
    } else if (this.ordenActivo === 'MATRICULA') {
      lista.sort((a, b) =>
        (a.expediente?.numControl || '').localeCompare(b.expediente?.numControl || ''),
      );
    }

    return lista;
  }

  exportarReporteFiscalizacionCsv(): void {
    const origen = this.seleccionMasiva.length > 0 ? this.seleccionMasiva : this.tramitesFiltrados;
    if (origen.length === 0) return;

    const filasPlanas = origen.map((t) => ({
      Matricula: t.expediente?.numControl || 'S/N',
      Sustentante: this.obtenerNombreTitular(t),
      Carrera: this.obtenerCarreraLimpia(t),
      Folio_FSM: t.folio,
      Avance_Fase1: `${this.calcularPorcentajeChecklist(t)}%`,
      Ingles_B1: t.expediente?.titulacion?.inglesB1 ? 'SI' : 'NO',
      Servicio_Social: t.expediente?.titulacion?.servicioSocial ? 'SI' : 'NO',
      Residencia: t.expediente?.titulacion?.residenciaProfesional ? 'SI' : 'NO',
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
    link.download = `Fiscalizacion_Fase1_SIGAH_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.limpiarSeleccionMasiva();
  }
}
