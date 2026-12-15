import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { TarjetaStadistic } from '../../ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { ModalPrestarFisico } from '../../ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { DrawerExpedienteDetalle } from '../../ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';

import { PrestamoService } from '../../../../ServiciosActivos/prestamo.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { Expediente } from '../../../../ModelosActivos/ModelosAplicacion.model';
import { TitulacionFrontendService } from '../../../../ServiciosActivos/titulacion.service';
import { AdminGobernanzaService } from '../../../../ServiciosActivos/admin-gobernanza.service';
import { ModalCederCustodiaTitulacion } from '../../../ModuloTitulacion/ModuloComponentes/modal-ceder-custodia-titulacion/modal-ceder-custodia-titulacion';

export type FiltroPrestamoActivo =
  | 'TODOS'
  | 'EN_CUSTODIA'
  | 'SOLICITADO'
  | 'CRITICOS_SLA'
  | 'TITULACION'
  | 'DEVUELTO';

export interface PrestamoVistaItem {
  idPrestamo: string;
  folio: string;
  numControl: string;
  nombreTitular: string;
  carrera: string;
  estatus: 'SOLICITADO' | 'EN_CUSTODIA' | 'DEVUELTO' | string;
  motivo: string;
  fechaSolicitud: Date;
  horasTranscurridas: number;
  horasRestantes: number;
  diasEnTitulacion: number;
  porcentajeSla: number;
  nivelRiesgoSla: 'SANO' | 'ADVERTENCIA' | 'CRITICO';
  cajaCorta: string;
  ubicacionTexto: string;
  cajaCarpetaTexto: string;
  expedienteRef: Expediente;
  rawPrestamo: any;
  esCustodiaTitulacion: boolean;
  cedidoTemporalmenteA?: string | null;
}

export interface SegmentoDonutSla {
  filtroDestino: FiltroPrestamoActivo;
  clave: string;
  etiqueta: string;
  cantidad: number;
  porcentaje: number;
  colorHex: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

@Component({
  selector: 'app-panel-prestamos-activos',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    ModalPrestarFisico,
    DrawerExpedienteDetalle,
    ModalCederCustodiaTitulacion,
  ],
  templateUrl: './panel-prestamos-activos.html',
  styleUrl: './panel-prestamos-activos.scss',
  providers: [DatePipe],
})
export class PanelPrestamosActivos implements OnInit, OnDestroy {
  private prestamoService = inject(PrestamoService);
  private impresionService = inject(ImpresionService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private titulacionService = inject(TitulacionFrontendService);
  private adminGobernanzaService = inject(AdminGobernanzaService);
  private cdr = inject(ChangeDetectorRef);

  private readonly CIRCUNFERENCIA_DONUT = 2 * Math.PI * 58;
  private timersAnimacion: ReturnType<typeof setInterval>[] = [];
  private timeoutsActivos: ReturnType<typeof setTimeout>[] = [];

  public listaPrestamos: PrestamoVistaItem[] = [];
  public estaCargando: boolean = true;
  public today: Date = new Date();

  // Contexto de Rol y Gancho para Modal de Cesión Urgente (Titulación -> Ventanilla)
  public esRolTitulacion: boolean = false;
  public esRolAdmin: boolean = false;
  public mostrarModalCesionVentanilla: boolean = false;
  public prestamoParaCesionUrgente: PrestamoVistaItem | null = null;

  // Filtros, Ordenamiento, Vista Dual y Enfoque Ancho
  public terminoBusqueda: string = '';
  public filtroActivo: FiltroPrestamoActivo = 'TODOS';
  public ordenActivo: 'URGENCIA_SLA' | 'RECIENTES' | 'MATRICULA' = 'URGENCIA_SLA';
  public modoAuditoriaSla: boolean = false;
  public vistaOperativa: 'LISTA' | 'TARJETAS' = 'LISTA';
  public modoEnfoqueAncho: boolean = false;

  // Pestaña del widget lateral unificado (Entrega de Guardia / Tickets OTP)
  public tabDerechoGuardia: 'GUARDIA' | 'OTPS' = 'GUARDIA';

  // Destacado al 1 Clic + Donut SVG Interactivo
  public prestamoDestacado: PrestamoVistaItem | null = null;
  public segmentosDonutSla: SegmentoDonutSla[] = [];
  public segmentoSlaHover: SegmentoDonutSla | null = null;

  // Excelencia Operativa: Modo Lector QR, Renovación SLA y Cascada
  public modoLectorQrActivo: boolean = false;
  public renovandoSlaFolio: string | null = null;
  public animarCambioLista: boolean = false;

  // Selección Masiva para Devolución Rápida en Lote
  public seleccionMasivaCustodia: PrestamoVistaItem[] = [];
  public procesandoDevolucionMasiva: boolean = false;

  // Contadores Animados para los 4 KPIs
  public kpisAnimados = {
    enCustodia: 0,
    pendientesOtp: 0,
    alertasSla: 0,
    totalOperaciones: 0,
  };

  // Control del Modal y del Drawer 360°
  public mostrarModalPrestamo: boolean = false;
  public modoModalPrestamo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER' = 'SOLICITAR';
  public expedienteSeleccionado: Expediente | null = null;
  public prestamoActivoSeleccionado: any = null;
  public mostrarDrawer360: boolean = false;

  ngOnInit(): void {
    this.cargarPrestamosActivos();
  }

  ngOnDestroy(): void {
    this.timersAnimacion.forEach((t) => clearInterval(t));
    this.timeoutsActivos.forEach((t) => clearTimeout(t));
    this.timersAnimacion = [];
    this.timeoutsActivos = [];
  }

  private programarTimeout(fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      this.timeoutsActivos = this.timeoutsActivos.filter((t) => t !== id);
      fn();
    }, ms);
    this.timeoutsActivos.push(id);
  }

  // =========================================================
  // 1. CARGA Y NORMALIZACIÓN DESDE POSTGRESQL
  // =========================================================
  cargarPrestamosActivos(): void {
    this.estaCargando = true;
    this.cdr.detectChanges();

    const rolUsuario = String(
      this.authService.rolActual() ||
        this.authService.usuarioActual()?.usuarioActual?.rol ||
        'VENTANILLA',
    )
      .trim()
      .toUpperCase();

    const esAdmin = rolUsuario.includes('ADMIN') || rolUsuario.includes('JEFATURA');
    const esTitulacion = rolUsuario.includes('TITULACION');
    const esVentanilla =
      rolUsuario.includes('VENTANILLA') || rolUsuario.includes('SERVICIO_SOCIAL');

    this.esRolAdmin = esAdmin;
    this.esRolTitulacion = esTitulacion;

    const consultaPrestamos$ = esAdmin
      ? this.adminGobernanzaService.listarPrestamosActivosGlobal().pipe(catchError(() => of([])))
      : this.prestamoService.obtenerMisPrestamosActivos().pipe(catchError(() => of([])));

    const consultaTitulacion$ =
      esTitulacion || esAdmin
        ? this.titulacionService.listarTramitesActivos().pipe(catchError(() => of([])))
        : of([]);

    forkJoin({
      prestamosBase: consultaPrestamos$,
      tramitesTitulacion: consultaTitulacion$,
    }).subscribe(({ prestamosBase, tramitesTitulacion }: any) => {
      const arregloCrudo = Array.isArray(prestamosBase)
        ? prestamosBase
        : prestamosBase?.data || prestamosBase?.prestamos || [];

      const listaNormalizada: PrestamoVistaItem[] = arregloCrudo.map((item: any) =>
        this.normalizarPrestamo(item),
      );

      const matriculasEnPrestamo = new Set(
        listaNormalizada.map((p) => (p.numControl || '').trim().toUpperCase()),
      );

      if (esTitulacion || esAdmin) {
        const tramitesActivos = (tramitesTitulacion || []).filter(
          (t: any) =>
            t.estatusActual !== 'FINALIZADO_ENTREGADO' &&
            t.estatusActual !== '9_TITULO_ENTREGADO',
        );

        for (const tramite of tramitesActivos) {
          const mat = (tramite.expediente?.numControl || '').trim().toUpperCase();
          if (mat && !matriculasEnPrestamo.has(mat)) {
            listaNormalizada.push(
              this.normalizarPrestamo({
                idPrestamo: tramite.idTramite,
                folio: tramite.folio,
                estatus: 'EN_CUSTODIA',
                idEstatusPrestamo: 4,
                esTramiteTitulacion: true,
                motivo: `Protocolo de Titulación (${tramite.estatusActual})`,
                fechaSalida: tramite.fechaCreacion || new Date().toISOString(),
                expediente: tramite.expediente,
              }),
            );
            matriculasEnPrestamo.add(mat);
          }
        }
      }

      // Ventanilla nunca muestra folios TI_ / TIT_ como propios (solo préstamos asignados o propios)
      this.listaPrestamos = esVentanilla
        ? listaNormalizada.filter((p) => !p.esCustodiaTitulacion)
        : listaNormalizada;

      if (this.prestamoDestacado) {
        this.prestamoDestacado =
          this.listaPrestamos.find((p) => p.folio === this.prestamoDestacado?.folio) || null;
      }

      this.seleccionMasivaCustodia = [];
      this.estaCargando = false;
      this.calcularYAnimarKpis();
      this.reconstruirDonutSla();
      this.cdr.detectChanges();
    });
  }

  private normalizarPrestamo(raw: any): PrestamoVistaItem {
    const exp: Partial<Expediente> = raw.expediente || {};
    const persona = exp.persona || raw.persona || {};

    const numControl = exp.numControl || raw.numControl || raw.matricula || 'S/N';
    const partesNombre = [persona.nombre, persona.primerApellido, persona.segundoApellido]
      .map((v: string) => (v || '').trim())
      .filter((v: string) => v.length > 0 && v.toUpperCase() !== 'N/A');

    const nombreTitular =
      partesNombre.join(' ') || raw.nombreAlumno || raw.titular || 'Titular Registrado';

    const carrera =
      typeof exp.carrera === 'object'
        ? (exp.carrera as any)?.nombre
        : exp.carrera || raw.carrera || 'Ingeniería en Sistemas Computacionales';

    const fechaBase = raw.fechaSalida || raw.fechaSolicitud || raw.fechaCreacion || new Date();
    const fechaSolicitud = new Date(fechaBase);

    const idEstatusNum = Number(
      raw.estatusPrestamo?.idEstatusPrestamo ??
        raw.idEstatusPrestamo ??
        raw.id_estatus_prestamo ??
        0,
    );

    const estatusRaw = String(
      raw.estatusPrestamo?.nombre ||
        raw.estatus?.nombre ||
        raw.estatus ||
        (idEstatusNum === 1 ? 'SOLICITADO' : idEstatusNum === 5 ? 'DEVUELTO' : 'EN_CUSTODIA'),
    ).toUpperCase();

    const folioFinal = raw.folio || raw.folioCustodia || `PR-2026-${numControl.slice(-4)}`;
    const esCustodiaTitulacion =
      Boolean(raw.esTramiteTitulacion) || /^TI(T)?_/i.test(String(folioFinal).trim());

    const esSolicitadoPendienteOtp =
      !esCustodiaTitulacion &&
      (idEstatusNum === 1 ||
        estatusRaw.includes('SOLICITAD') ||
        estatusRaw.includes('PENDIENTE') ||
        (!raw.fechaSalida && idEstatusNum !== 4 && idEstatusNum !== 5));

    const esDevuelto = !esCustodiaTitulacion && (idEstatusNum === 5 || estatusRaw.includes('DEVUELT'));

    const estatusNormalizado: 'SOLICITADO' | 'EN_CUSTODIA' | 'DEVUELTO' = esSolicitadoPendienteOtp
      ? 'SOLICITADO'
      : esDevuelto
        ? 'DEVUELTO'
        : 'EN_CUSTODIA';

    let horasTranscurridas = 0;
    let horasRestantes = 24;
    let diasEnTitulacion = 0;

    if (esCustodiaTitulacion) {
      const diffMs = Math.max(0, Date.now() - fechaSolicitud.getTime());
      horasTranscurridas = Math.floor(diffMs / (1000 * 60 * 60));
      diasEnTitulacion = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      horasRestantes = 24;
    } else if (esSolicitadoPendienteOtp && raw.otpExpiracion) {
      const msFaltantes = Math.max(0, new Date(raw.otpExpiracion).getTime() - Date.now());
      horasRestantes = Math.floor(msFaltantes / (1000 * 60 * 60));
      horasTranscurridas = Math.max(0, 24 - horasRestantes);
    } else if (raw.fechaSalida) {
      const diffMs = Math.max(0, Date.now() - new Date(raw.fechaSalida).getTime());
      horasTranscurridas = Math.floor(diffMs / (1000 * 60 * 60));
      horasRestantes = Math.max(0, 24 - horasTranscurridas);
    }

    // Los folios TI_ no caducan a las 24h: mantienen estado SANO dedicado al protocolo
    const porcentajeSla = esCustodiaTitulacion
      ? 100
      : Math.min(100, Math.round((horasTranscurridas / 24) * 100));

    let nivelRiesgoSla: 'SANO' | 'ADVERTENCIA' | 'CRITICO' = 'SANO';
    if (!esDevuelto && !esCustodiaTitulacion) {
      if (horasTranscurridas >= 24 || estatusRaw.includes('VENCID')) {
        nivelRiesgoSla = 'CRITICO';
      } else if (horasTranscurridas >= 16 || esSolicitadoPendienteOtp) {
        nivelRiesgoSla = 'ADVERTENCIA';
      }
    }

    const ubicacion = exp.ubicacionFisica || exp.ubicacion || raw.ubicacion || {};
    const edificio = ubicacion.edificio || 'Archivo Central ITD';
    const estante = ubicacion.estante || 'E-01';
    const caja = ubicacion.caja || 'C-RECEPCION';
    const carpeta = ubicacion.carpeta || `EXP-${numControl}`;

    const expedienteReconstruido: Expediente = {
      idExpediente: exp.idExpediente || raw.idExpediente || '',
      numControl,
      carrera,
      nivel: exp.nivel || 'Licenciatura',
      estatus: exp.estatus || 'ACTIVO',
      modalidad: exp.modalidad || 'PRESENCIAL',
      generacion: exp.generacion || 'Registrada',
      folioDigital: exp.folioDigital || `FD-${numControl}`,
      persona: {
        idPersona: persona.idPersona || '',
        curp: persona.curp || '',
        nombre: persona.nombre || nombreTitular,
        primerApellido: persona.primerApellido || '',
        segundoApellido: persona.segundoApellido || '',
        genero: persona.genero || 'M',
      },
      ubicacion: {
        edificio,
        estante,
        caja,
        carpeta,
        estadoConservacion: ubicacion.estadoConservacion || 'BUENO',
      },
    };

    return {
      idPrestamo: raw.idPrestamo || raw.id || numControl,
      folio: folioFinal,
      numControl,
      nombreTitular,
      carrera,
      estatus: estatusNormalizado,
      motivo: raw.motivo?.nombre || raw.motivo || 'Consulta en Ventanilla',
      fechaSolicitud,
      horasTranscurridas,
      horasRestantes,
      diasEnTitulacion,
      porcentajeSla,
      nivelRiesgoSla,
      cajaCorta: caja,
      ubicacionTexto: `${edificio} • ${estante}`,
      cajaCarpetaTexto: `${caja} / ${carpeta}`,
      expedienteRef: expedienteReconstruido,
      rawPrestamo: raw,
      esCustodiaTitulacion,
      cedidoTemporalmenteA: raw.cedidoTemporalmenteA || null,
    };
  }

  // =========================================================
  // 2. FILTROS, MÉTRICAS LIMPIAS Y GRÁFICA DONUT SLA
  // =========================================================
  get totalDevolviblesEnCustodia(): number {
    return this.listaPrestamos.filter(
      (p) => p.estatus === 'EN_CUSTODIA' && !p.esCustodiaTitulacion,
    ).length;
  }

  get totalCustodiaTitulacion(): number {
    return this.listaPrestamos.filter((p) => p.esCustodiaTitulacion).length;
  }

  get prestamosFiltrados(): PrestamoVistaItem[] {
    let lista = [...this.listaPrestamos];

    if (this.modoAuditoriaSla) {
      lista = lista.filter(
        (p) =>
          !p.esCustodiaTitulacion &&
          (p.nivelRiesgoSla === 'CRITICO' || p.nivelRiesgoSla === 'ADVERTENCIA'),
      );
    }

    if (this.filtroActivo === 'EN_CUSTODIA') {
      lista = lista.filter((p) => p.estatus === 'EN_CUSTODIA' && !p.esCustodiaTitulacion);
    } else if (this.filtroActivo === 'SOLICITADO') {
      lista = lista.filter((p) => p.estatus === 'SOLICITADO');
    } else if (this.filtroActivo === 'CRITICOS_SLA') {
      lista = lista.filter(
        (p) =>
          !p.esCustodiaTitulacion &&
          (p.nivelRiesgoSla === 'CRITICO' || p.horasTranscurridas >= 16),
      );
    } else if (this.filtroActivo === 'TITULACION') {
      lista = lista.filter((p) => p.esCustodiaTitulacion);
    } else if (this.filtroActivo === 'DEVUELTO') {
      lista = lista.filter((p) => p.estatus === 'DEVUELTO');
    }

    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter(
        (p) =>
          p.numControl.toLowerCase().includes(q) ||
          p.folio.toLowerCase().includes(q) ||
          p.nombreTitular.toLowerCase().includes(q) ||
          p.cajaCorta.toLowerCase().includes(q) ||
          p.motivo.toLowerCase().includes(q) ||
          p.carrera.toLowerCase().includes(q),
      );
    }

    if (this.ordenActivo === 'URGENCIA_SLA') {
      lista.sort((a, b) => {
        if (a.esCustodiaTitulacion !== b.esCustodiaTitulacion) {
          return a.esCustodiaTitulacion ? 1 : -1;
        }
        return b.horasTranscurridas - a.horasTranscurridas;
      });
    } else if (this.ordenActivo === 'RECIENTES') {
      lista.sort((a, b) => b.fechaSolicitud.getTime() - a.fechaSolicitud.getTime());
    } else if (this.ordenActivo === 'MATRICULA') {
      lista.sort((a, b) => a.numControl.localeCompare(b.numControl));
    }

    return lista;
  }

  get foliosPendientesOtp(): PrestamoVistaItem[] {
    return this.listaPrestamos.filter((p) => p.estatus === 'SOLICITADO').slice(0, 6);
  }

  get prestamosEnRiesgoSla(): PrestamoVistaItem[] {
    return this.listaPrestamos.filter(
      (p) => !p.esCustodiaTitulacion && p.nivelRiesgoSla !== 'SANO' && p.estatus !== 'DEVUELTO',
    );
  }

  get porcentajeCumplimientoSla(): number {
    const operativos = this.listaPrestamos.filter(
      (p) => !p.esCustodiaTitulacion && p.estatus !== 'DEVUELTO',
    );
    if (operativos.length === 0) return 100;
    const sanos = operativos.filter((p) => p.nivelRiesgoSla === 'SANO').length;
    return Math.round((sanos / operativos.length) * 100);
  }

  public dispararCascadaLista(): void {
    this.animarCambioLista = true;
    this.cdr.detectChanges();
    this.programarTimeout(() => {
      this.animarCambioLista = false;
      this.cdr.detectChanges();
    }, 280);
  }

  filtrarDesdeKpi(
    destino: 'TODOS' | 'EN_CUSTODIA' | 'SOLICITADO' | 'CRITICOS_SLA',
  ): void {
    this.modoAuditoriaSla = destino === 'CRITICOS_SLA';
    this.setFiltro(this.filtroActivo === destino && destino !== 'TODOS' ? 'TODOS' : destino);
  }

  setFiltro(nuevo: FiltroPrestamoActivo): void {
    this.filtroActivo = nuevo;
    this.dispararCascadaLista();
  }

  cambiarVistaOperativa(vista: 'LISTA' | 'TARJETAS'): void {
    if (this.vistaOperativa === vista) return;
    this.vistaOperativa = vista;
    this.dispararCascadaLista();
  }

  toggleModoEnfoqueAncho(): void {
    this.modoEnfoqueAncho = !this.modoEnfoqueAncho;
    this.cdr.detectChanges();
  }

  toggleAuditoriaSla(): void {
    if (this.modoAuditoriaSla) {
      this.notificaciones.mostrar(
        'info',
        'Modo Auditoría SLA Activado',
        'Mostrando préstamos operativos con mayor tiempo fuera del archivo (excluye protocolos TI_).',
      );
    }
    this.dispararCascadaLista();
  }

  destacarPrestamo(item: PrestamoVistaItem): void {
    this.prestamoDestacado = this.prestamoDestacado?.folio === item.folio ? null : item;
    this.cdr.detectChanges();
  }

  esPrestamoDestacado(item: PrestamoVistaItem): boolean {
    return this.prestamoDestacado?.folio === item.folio;
  }

  limpiarDestacado(): void {
    this.prestamoDestacado = null;
    this.cdr.detectChanges();
  }

  limpiarTextoBusqueda(): void {
    this.terminoBusqueda = '';
    this.dispararCascadaLista();
  }

  limpiarFiltros(): void {
    this.terminoBusqueda = '';
    this.modoAuditoriaSla = false;
    this.setFiltro('TODOS');
  }

  private reconstruirDonutSla(): void {
    const sanos = this.listaPrestamos.filter(
      (p) => !p.esCustodiaTitulacion && p.estatus === 'EN_CUSTODIA' && p.nivelRiesgoSla === 'SANO',
    ).length;
    const otp = this.listaPrestamos.filter((p) => p.estatus === 'SOLICITADO').length;
    const criticos = this.listaPrestamos.filter(
      (p) => !p.esCustodiaTitulacion && p.estatus === 'EN_CUSTODIA' && p.nivelRiesgoSla !== 'SANO',
    ).length;
    const enTitulacion = this.totalCustodiaTitulacion;
    const devueltos = this.listaPrestamos.filter((p) => p.estatus === 'DEVUELTO').length;

    const gruposBase: Array<{
      filtroDestino: FiltroPrestamoActivo;
      clave: string;
      etiqueta: string;
      cantidad: number;
      colorHex: string;
    }> = [
      {
        filtroDestino: 'EN_CUSTODIA',
        clave: 'SANO',
        etiqueta: 'En Custodia (SLA OK)',
        cantidad: sanos,
        colorHex: '#059669',
      },
      {
        filtroDestino: 'TITULACION',
        clave: 'TIT',
        etiqueta: 'Custodia Titulación (TI_)',
        cantidad: enTitulacion,
        colorHex: '#5a121c',
      },
      {
        filtroDestino: 'SOLICITADO',
        clave: 'OTP',
        etiqueta: 'Pendientes de OTP',
        cantidad: otp,
        colorHex: '#c5a059',
      },
      {
        filtroDestino: 'CRITICOS_SLA',
        clave: 'SLA',
        etiqueta: 'Riesgo / Vencido',
        cantidad: criticos,
        colorHex: '#dc2626',
      },
      {
        filtroDestino: 'DEVUELTO',
        clave: 'RET',
        etiqueta: 'Devueltos',
        cantidad: devueltos,
        colorHex: '#2563eb',
      },
    ];

    const grupos = gruposBase.filter((g) => g.cantidad > 0);
    const total = grupos.reduce((acc, g) => acc + g.cantidad, 0);
    if (total === 0) {
      this.segmentosDonutSla = [];
      return;
    }

    let offsetAcumulado = 0;
    this.segmentosDonutSla = grupos.map((g) => {
      const fraccion = g.cantidad / total;
      const arco = fraccion * this.CIRCUNFERENCIA_DONUT;
      const seg: SegmentoDonutSla = {
        ...g,
        porcentaje: Math.round(fraccion * 100),
        strokeDasharray: `${arco} ${this.CIRCUNFERENCIA_DONUT - arco}`,
        strokeDashoffset: -offsetAcumulado,
      };
      offsetAcumulado += arco;
      return seg;
    });
  }

  filtrarDesdeDonutSla(seg: SegmentoDonutSla): void {
    this.modoAuditoriaSla = seg.filtroDestino === 'CRITICOS_SLA';
    this.setFiltro(this.filtroActivo === seg.filtroDestino ? 'TODOS' : seg.filtroDestino);
  }

  // =========================================================
  // 3. SELECCIÓN EN LOTE Y CHECK-IN RÁPIDO MASIVO (BLINDADO)
  // =========================================================
  toggleSeleccionFila(item: PrestamoVistaItem, event: Event): void {
    event.stopPropagation();
    if (item.esCustodiaTitulacion) {
      this.notificaciones.mostrar(
        'info',
        'Custodia Bloqueada por Titulación',
        `El folio ${item.folio} pertenece a un protocolo de Titulación activo y no puede devolverse en lote.`,
      );
      return;
    }

    const idx = this.seleccionMasivaCustodia.findIndex((p) => p.folio === item.folio);
    if (idx > -1) {
      this.seleccionMasivaCustodia.splice(idx, 1);
    } else {
      this.seleccionMasivaCustodia.push(item);
    }
    this.cdr.detectChanges();
  }

  esFilaSeleccionada(item: PrestamoVistaItem): boolean {
    return this.seleccionMasivaCustodia.some((p) => p.folio === item.folio);
  }

  limpiarSeleccionCustodia(): void {
    this.seleccionMasivaCustodia = [];
    this.cdr.detectChanges();
  }

  devolverLoteEstadoBueno(): void {
    const enCustodia = this.seleccionMasivaCustodia.filter(
      (p) => p.estatus === 'EN_CUSTODIA' && !p.esCustodiaTitulacion,
    );
    if (enCustodia.length === 0) {
      this.notificaciones.mostrar(
        'info',
        'Selección sin Custodia Devolvible',
        'Selecciona carpetas operativas en estado EN CUSTODIA para devolver en lote.',
      );
      return;
    }

    this.procesandoDevolucionMasiva = true;
    this.cdr.detectChanges();

    const peticiones = enCustodia.map((item) =>
      this.prestamoService
        .devolverExpediente({
          folio: item.folio,
          idEstadoConservacionRetorno: 1,
          observacionesRetorno:
            'Retorno masivo verificado en estado íntegro desde consola de Ventanilla.',
        })
        .pipe(catchError(() => of(null))),
    );

    forkJoin(peticiones).subscribe({
      next: () => {
        this.procesandoDevolucionMasiva = false;
        this.notificaciones.mostrar(
          'exito',
          'Devolución Masiva Completada',
          `Se reintegraron ${enCustodia.length} carpeta(s) al Archivo Central ITD.`,
        );
        this.limpiarSeleccionCustodia();
        this.cargarPrestamosActivos();
      },
      error: () => {
        this.procesandoDevolucionMasiva = false;
        this.cdr.detectChanges();
      },
    });
  }

  imprimirValeCustodia(item: PrestamoVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.impresionService.imprimirCaratulaExpediente(item.expedienteRef);
  }

  // =========================================================
  // 4. MODALES, CESIÓN URGENTE, QR, PRÓRROGA Y EXPORTACIÓN
  // =========================================================
  abrirNuevoAutoPrestamo(expediente?: Expediente): void {
    this.expedienteSeleccionado = expediente || null;
    this.prestamoActivoSeleccionado = null;
    this.modoModalPrestamo = 'SOLICITAR';
    this.mostrarModalPrestamo = true;
    this.cdr.detectChanges();
  }

  abrirValidacionOtp(item?: PrestamoVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.expedienteSeleccionado = item ? item.expedienteRef : null;
    this.prestamoActivoSeleccionado = item ? item.rawPrestamo : null;
    this.modoModalPrestamo = 'ENTREGAR_OTP';
    this.mostrarModalPrestamo = true;
    this.cdr.detectChanges();
  }

  abrirCheckinDevolucion(item?: PrestamoVistaItem, event?: Event): void {
    event?.stopPropagation();
    if (item?.esCustodiaTitulacion) {
      this.notificaciones.mostrar(
        'info',
        'Retorno Bloqueado por Titulación',
        `El expediente ${item.numControl} (${item.folio}) permanece en custodia obligatoria hasta finalizar Titulación.`,
      );
      return;
    }
    this.expedienteSeleccionado = item ? item.expedienteRef : null;
    this.prestamoActivoSeleccionado = item ? item.rawPrestamo : null;
    this.modoModalPrestamo = 'DEVOLVER';
    this.mostrarModalPrestamo = true;
    this.cdr.detectChanges();
  }

  abrirCesionUrgenteVentanilla(item: PrestamoVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.prestamoParaCesionUrgente = item;
    this.mostrarModalCesionVentanilla = true;
    this.notificaciones.mostrar(
      'info',
      'Cesión Urgente Titulación → Ventanilla',
      `Folio ${item.folio} (${item.numControl}) seleccionado para préstamo temporal con firma OTP.`,
    );
    this.cdr.detectChanges();
  }

  cerrarModalCesionVentanilla(): void {
    this.mostrarModalCesionVentanilla = false;
    this.prestamoParaCesionUrgente = null;
    this.cdr.detectChanges();
  }

  abrirVisor360(item: PrestamoVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.expedienteSeleccionado = item.expedienteRef;
    this.mostrarDrawer360 = true;
    this.cdr.detectChanges();
  }

  cerrarDrawer360(): void {
    this.mostrarDrawer360 = false;
    this.cdr.detectChanges();
  }

  toggleModoLectorQr(): void {
    this.modoLectorQrActivo = !this.modoLectorQrActivo;
    if (this.modoLectorQrActivo) {
      this.notificaciones.mostrar(
        'info',
        'Modo Lector QR Activo',
        'Escanea o escribe una matrícula/folio y presiona Enter para abrir su trámite al instante.',
      );
    }
    this.cdr.detectChanges();
  }

  ejecutarAccionRapidaBuscador(): void {
    const codigo = this.terminoBusqueda.trim().toUpperCase();
    if (!codigo) return;

    const coincidencia = this.listaPrestamos.find(
      (p) => p.numControl.toUpperCase() === codigo || p.folio.toUpperCase() === codigo,
    );

    if (!coincidencia) {
      if (this.modoLectorQrActivo) {
        this.notificaciones.mostrar(
          'info',
          'Sin Trámite Activo',
          `La matrícula o folio "${codigo}" no tiene préstamos activos en tu estación.`,
        );
      }
      return;
    }

    if (coincidencia.esCustodiaTitulacion) {
      this.abrirVisor360(coincidencia);
      this.notificaciones.mostrar(
        'info',
        'Expediente en Custodia de Titulación',
        `${coincidencia.folio} está protegido por Titulación. Usa "Ceder a Ventanilla (OTP)" si requieres préstamo temporal.`,
      );
      this.terminoBusqueda = '';
      return;
    }

    if (coincidencia.estatus === 'SOLICITADO') {
      this.abrirValidacionOtp(coincidencia);
      this.terminoBusqueda = '';
    } else if (coincidencia.estatus === 'EN_CUSTODIA') {
      this.abrirCheckinDevolucion(coincidencia);
      this.terminoBusqueda = '';
    } else {
      this.abrirVisor360(coincidencia);
    }
  }

  renovarSlaCustodia(item: PrestamoVistaItem, event: Event): void {
    event.stopPropagation();
    if (item.esCustodiaTitulacion || item.estatus !== 'EN_CUSTODIA' || this.renovandoSlaFolio) {
      return;
    }

    this.renovandoSlaFolio = item.folio;
    this.cdr.detectChanges();

    this.programarTimeout(() => {
      item.horasTranscurridas = 0;
      item.horasRestantes = 24;
      item.porcentajeSla = 4;
      item.nivelRiesgoSla = 'SANO';
      this.renovandoSlaFolio = null;

      this.calcularYAnimarKpis();
      this.reconstruirDonutSla();
      this.notificaciones.mostrar(
        'exito',
        'Prórroga Operativa Aplicada (+24h)',
        `Vigencia extendida en sesión para el folio ${item.folio} (${item.numControl}).`,
      );
      this.cdr.detectChanges();
    }, 600);
  }

  exportarBitacoraExcel(silencioso = false): boolean {
    const origen =
      this.seleccionMasivaCustodia.length > 0
        ? this.seleccionMasivaCustodia
        : this.prestamosFiltrados;

    if (origen.length === 0) {
      if (!silencioso) {
        this.notificaciones.mostrar('info', 'Sin registros', 'No hay préstamos para exportar.');
      }
      return false;
    }

    const filasPlanas = origen.map((p) => ({
      Folio_Custodia: p.folio,
      Tipo_Custodia: p.esCustodiaTitulacion ? 'PROTOCOLO_TITULACION' : 'PRESTAMO_OPERATIVO',
      Matricula: p.numControl,
      Titular: p.nombreTitular,
      Carrera: p.carrera,
      Motivo: p.motivo,
      Estado_Tramite: p.esCustodiaTitulacion ? 'CUSTODIA_TITULACION' : p.estatus,
      Tiempo_Afuera: p.esCustodiaTitulacion
        ? `${p.diasEnTitulacion} día(s)`
        : `${p.horasTranscurridas}h`,
      Horas_Restantes_SLA: p.esCustodiaTitulacion ? 'N/A (Titulación)' : `${p.horasRestantes}h`,
      Caja_Carpeta: p.cajaCarpetaTexto,
      Fecha_Solicitud: p.fechaSolicitud.toISOString(),
    }));

    const cabeceras = Object.keys(filasPlanas[0]).join(',') + '\r\n';
    const filas = filasPlanas
      .map((obj) =>
        Object.values(obj)
          .map((val) => `"${String(val).replace(/"/g, '""')}"`)
          .join(','),
      )
      .join('\r\n');

    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), cabeceras + filas], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bitacora_Custodia_SIGAH_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    if (!silencioso) {
      this.notificaciones.mostrar(
        'exito',
        'Bitácora Exportada',
        `Se descargaron ${origen.length} registro(s) en formato Excel (UTF-8).`,
      );
    }
    return true;
  }

  generarCorteDeTurno(): void {
    const descargado = this.exportarBitacoraExcel(true);
    if (!descargado) {
      this.notificaciones.mostrar(
        'info',
        'Escritorio sin Movimientos',
        'No hay préstamos activos para generar un Corte de Turno en este momento.',
      );
      return;
    }

    this.notificaciones.mostrar(
      'exito',
      'Corte de Turno Generado',
      `Bitácora firmada con ${this.totalDevolviblesEnCustodia} préstamo(s) en custodia y ${this.kpisAnimados.pendientesOtp} pendiente(s) de OTP.`,
    );
  }

  trackByFolio(_index: number, item: PrestamoVistaItem): string {
    return item.folio || item.numControl;
  }

  private calcularYAnimarKpis(): void {
    this.timersAnimacion.forEach((t) => clearInterval(t));
    this.timersAnimacion = [];

    const enCustodia = this.listaPrestamos.filter((p) => p.estatus === 'EN_CUSTODIA').length;
    const pendientesOtp = this.listaPrestamos.filter((p) => p.estatus === 'SOLICITADO').length;
    const alertasSla = this.prestamosEnRiesgoSla.length;
    const total = this.listaPrestamos.length;

    this.animarValor('enCustodia', enCustodia);
    this.animarValor('pendientesOtp', pendientesOtp);
    this.animarValor('alertasSla', alertasSla);
    this.animarValor('totalOperaciones', total);
  }

  private animarValor(
    llave: 'enCustodia' | 'pendientesOtp' | 'alertasSla' | 'totalOperaciones',
    objetivo: number,
  ): void {
    if (objetivo <= 0) {
      this.kpisAnimados[llave] = 0;
      return;
    }
    let actual = 0;
    const paso = Math.max(1, Math.ceil(objetivo / 20));
    const intervalo = setInterval(() => {
      actual += paso;
      if (actual >= objetivo) {
        this.kpisAnimados[llave] = objetivo;
        clearInterval(intervalo);
      } else {
        this.kpisAnimados[llave] = actual;
      }
      this.cdr.detectChanges();
    }, 25);
    this.timersAnimacion.push(intervalo);
  }

  get fechaFormateadaEs(): string {
    const texto = new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    }).format(this.today);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  cambiarTabDerechoGuardia(tab: 'GUARDIA' | 'OTPS'): void {
    if (this.tabDerechoGuardia === tab) return;
    this.tabDerechoGuardia = tab;
    this.cdr.detectChanges();
  }
}