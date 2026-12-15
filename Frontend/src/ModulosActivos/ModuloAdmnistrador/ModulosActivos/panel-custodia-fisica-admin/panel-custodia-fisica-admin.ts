import {
  Component,
  OnInit,
  OnDestroy,
  HostListener,
  inject,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { ModalPrestarFisico } from '../../../ModuloVentanilla/ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalCederCustodiaTitulacion } from '../../../ModuloTitulacion/ModuloComponentes/modal-ceder-custodia-titulacion/modal-ceder-custodia-titulacion';
import { ModalAsignarCustodiaAdmin } from '../../ModuloComponentes/modal-asignar-custodia-admin/modal-asignar-custodia-admin';

import {
  AdminGobernanzaService,
  OperadorInstitucionalItem,
  PrestamoGlobalAdminItem,
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import { PrestamoService } from '../../../../ServiciosActivos/prestamo.service';
import { TitulacionFrontendService } from '../../../../ServiciosActivos/titulacion.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { Expediente } from '../../../../ModelosActivos/ModelosAplicacion.model';

export type ModoConsolaAdmin = 'SUPERVISION_GLOBAL' | 'MI_ESCRITORIO';
export type FiltroCustodiaAdmin =
  | 'TODOS'
  | 'EN_CUSTODIA'
  | 'SOLICITADO'
  | 'VENCIDOS_48H'
  | 'TITULACION';

export interface CustodiaAdminVistaItem {
  idPrestamo: string;
  folio: string;
  numControl: string;
  nombreTitular: string;
  carrera: string;
  estatus: 'SOLICITADO' | 'EN_CUSTODIA' | 'DEVUELTO';
  motivo: string;
  fechaSolicitud: Date;
  horasTranscurridas: number;
  diasEnTitulacion: number;
  porcentajeSla48h: number;
  excedeSla48Horas: boolean;
  nivelRiesgo: 'SANO' | 'ADVERTENCIA' | 'CRITICO';
  idOperadorCustodio: string;
  nombreOperadorCustodio: string;
  emailOperadorCustodio: string;
  departamentoCustodio: string;
  esPropioAdmin: boolean;
  esCustodiaTitulacion: boolean;
  cajaCorta: string;
  cajaCarpetaTexto: string;
  expedienteRef: Expediente;
  rawPrestamo: any;
}

export interface SegmentoDonutAdmin {
  filtroDestino: FiltroCustodiaAdmin;
  clave: string;
  etiqueta: string;
  cantidad: number;
  porcentaje: number;
  colorHex: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

export interface ResumenCargaOperador {
  idUsuario: string;
  nombreCompleto: string;
  email: string;
  departamento: string;
  carpetasActivas: number;
  vencidas48h: number;
  pendientesOtp: number;
  operadorRef?: OperadorInstitucionalItem;
}

@Component({
  selector: 'app-panel-custodia-fisica-admin',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    ModalPrestarFisico,
    DrawerExpedienteDetalle,
    ModalAsignarCustodiaAdmin,
    ModalCederCustodiaTitulacion,
  ],
  templateUrl: './panel-custodia-fisica-admin.html',
  styleUrl: './panel-custodia-fisica-admin.scss',
  providers: [DatePipe],
})
export class PanelCustodiaFisicaAdmin implements OnInit, OnDestroy {
  private adminService = inject(AdminGobernanzaService);
  private prestamoService = inject(PrestamoService);
  private titulacionService = inject(TitulacionFrontendService);
  private impresionService = inject(ImpresionService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public tabMonitorDerecho: 'OPERADORES' | 'OTPS' = 'OPERADORES';

  private readonly CIRCUNFERENCIA_DONUT = 2 * Math.PI * 58;
  private timersAnimacion: ReturnType<typeof setInterval>[] = [];
  private timeoutsActivos: ReturnType<typeof setTimeout>[] = [];

  public today: Date = new Date();
  public estaCargando: boolean = true;

  // Datos reales desde PostgreSQL
  public prestamosGlobalRaw: PrestamoGlobalAdminItem[] = [];
  public operadoresCatalogo: OperadorInstitucionalItem[] = [];
  public listaConsolidada: CustodiaAdminVistaItem[] = [];

  // Enfoque Dual, Filtros, Vista 2×2 y Enfoque Ancho
  public modoConsola: ModoConsolaAdmin = 'SUPERVISION_GLOBAL';
  public filtroActivo: FiltroCustodiaAdmin = 'TODOS';
  public filtroOperadorId: string = 'TODOS';
  public ordenActivo: 'URGENCIA_SLA' | 'RECIENTES' | 'MATRICULA' | 'OPERADOR' = 'URGENCIA_SLA';
  public terminoBusqueda: string = '';
  public modoAuditoriaSla: boolean = false;
  public vistaOperativa: 'LISTA' | 'TARJETAS' = 'LISTA';
  public modoEnfoqueAncho: boolean = false;
  public animarCambioLista: boolean = false;

  // Elemento destacado al 1 clic + Donut SVG
  public itemDestacado: CustodiaAdminVistaItem | null = null;
  public segmentosDonut: SegmentoDonutAdmin[] = [];
  public segmentoHover: SegmentoDonutAdmin | null = null;

  // KPIs Animados
  public kpisAnimados = {
    custodiaGlobal: 0,
    pendientesOtp: 0,
    vencidos48h: 0,
    enTitulacion: 0,
  };

  // Modales Operativos y Visor 360°
  public mostrarModalAsignarCustodia: boolean = false;
  public operadorPreseleccionadoAsignar: OperadorInstitucionalItem | null = null;

  public mostrarModalPrestamoPropio: boolean = false;
  public modoModalPrestamo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER' = 'SOLICITAR';
  public expedienteSeleccionado: Expediente | null = null;
  public prestamoActivoSeleccionado: any = null;
  public mostrarDrawer360: boolean = false;

  public mostrarModalCesionTitulacion: boolean = false;
  public itemParaCesionTitulacion: CustodiaAdminVistaItem | null = null;

  // Modal Inline de Relevo Forzoso / Rescate de Carpeta
  public mostrarModalRelevoForzoso: boolean = false;
  public itemParaRelevo: CustodiaAdminVistaItem | null = null;
  public ejecutandoRelevo: boolean = false;
  public formRelevo: {
    tipoAccion: 'DEVOLVER_BOVEDA' | 'TRANSFERIR_OPERADOR';
    idEstadoConservacionRetorno: number;
    idNuevoUsuarioCustodio: string;
    motivoForense: string;
  } = {
    tipoAccion: 'DEVOLVER_BOVEDA',
    idEstadoConservacionRetorno: 1,
    idNuevoUsuarioCustodio: '',
    motivoForense: '',
  };

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    if (this.mostrarModalRelevoForzoso && !this.ejecutandoRelevo) {
      this.cerrarModalRelevoForzoso();
    }
  }

  ngOnInit(): void {
    this.cargarConsolaCustodiaAdmin();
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

  get idAdminActual(): string {
    return String(this.authService.usuarioActual()?.usuarioActual?.idUsuario || '');
  }

  get emailAdminActual(): string {
    return String(this.authService.usuarioActual()?.usuarioActual?.email || '').toLowerCase();
  }

  // =========================================================================
  // 1. CARGA PARALELA: PRÉSTAMOS GLOBALES + OPERADORES + TRÁMITES TITULACIÓN
  // =========================================================================
  cargarConsolaCustodiaAdmin(): void {
    this.estaCargando = true;
    this.cdr.detectChanges();

    forkJoin({
      prestamosGlobal: this.adminService
        .listarPrestamosActivosGlobal()
        .pipe(catchError(() => of([]))),
      operadores: this.adminService
        .listarOperadoresInstitucionales()
        .pipe(catchError(() => of([]))),
      misPrestamosPropios: this.prestamoService
        .obtenerMisPrestamosActivos()
        .pipe(catchError(() => of([]))),
      tramitesTitulacion: this.titulacionService
        .listarTramitesActivos()
        .pipe(catchError(() => of([]))),
    }).subscribe(({ prestamosGlobal, operadores, misPrestamosPropios, tramitesTitulacion }) => {
      this.prestamosGlobalRaw = prestamosGlobal || [];
      this.operadoresCatalogo = operadores || [];

      const normalizados: CustodiaAdminVistaItem[] = [];
      const foliosVistos = new Set<string>();
      const matriculasEnPrestamo = new Set<string>();

      for (const raw of this.prestamosGlobalRaw) {
        const item = this.normalizarPrestamoAdmin(raw, false);
        normalizados.push(item);
        foliosVistos.add(item.folio.toUpperCase());
        matriculasEnPrestamo.add(item.numControl.toUpperCase());
      }

      // Respaldo de préstamos propios del Administrador si alguno no apareciera en el feed global
      for (const propio of misPrestamosPropios || []) {
        const f = String(propio.folio || '').toUpperCase();
        if (f && !foliosVistos.has(f)) {
          const item = this.normalizarPrestamoAdmin(propio, false);
          item.esPropioAdmin = true;
          normalizados.push(item);
          foliosVistos.add(f);
          matriculasEnPrestamo.add(item.numControl.toUpperCase());
        }
      }

      // Cruce con protocolos activos de Titulación (blindados TI_)
      const tramitesActivos = (tramitesTitulacion || []).filter(
        (t: any) =>
          t.estatusActual !== 'FINALIZADO_ENTREGADO' &&
          t.estatusActual !== '9_TITULO_ENTREGADO',
      );

      for (const tr of tramitesActivos) {
        const mat = String(tr.expediente?.numControl || '').trim().toUpperCase();
        if (mat && !matriculasEnPrestamo.has(mat)) {
          normalizados.push(
            this.normalizarPrestamoAdmin(
              {
                idPrestamo: tr.idTramite,
                folio: tr.folio,
                estatusPrestamo: { idEstatusPrestamo: 4, nombre: 'EN CUSTODIA' },
                motivo: { idMotivo: 2, nombre: `Protocolo Titulación (${tr.estatusActual})` },
                fechaCreacion: tr.fechaCreacion || new Date().toISOString(),
                fechaSalida: tr.fechaCreacion || new Date().toISOString(),
                expediente: tr.expediente,
                usuarioSolicitante: tr.idUsuarioSolicitante || {
                  idUsuario: 'TITULACION',
                  nombreCompleto: 'Coordinación de Titulación',
                  email: 'titulacion@itdurango.edu.mx',
                  departamento: 'Titulación Integral',
                },
              },
              true,
            ),
          );
          matriculasEnPrestamo.add(mat);
        }
      }

      this.listaConsolidada = normalizados;

      if (this.itemDestacado) {
        this.itemDestacado =
          this.listaConsolidada.find((i) => i.folio === this.itemDestacado?.folio) || null;
      }

      this.estaCargando = false;
      this.calcularYAnimarKpis();
      this.reconstruirDonut();
      this.cdr.detectChanges();
    });
  }

  private normalizarPrestamoAdmin(raw: any, esTramiteTit: boolean): CustodiaAdminVistaItem {
    const exp: any = raw.expediente || {};
    const persona = exp.persona || raw.persona || {};
    const numControl = String(exp.numControl || raw.numControl || 'S/N').trim();

    const nombreTitular =
      [persona.nombre, persona.primerApellido, persona.segundoApellido]
        .map((v: string) => (v || '').trim())
        .filter((v: string) => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Titular Registrado';

    const carrera =
      typeof exp.carrera === 'object'
        ? exp.carrera?.nombre || 'Carrera ITD'
        : exp.carrera || 'Carrera ITD';

    const folio = String(raw.folio || `PR-2026-${numControl.slice(-4)}`).trim();
    const esCustodiaTitulacion = esTramiteTit || /^TI(T)?_/i.test(folio);

    const idEst = Number(raw.estatusPrestamo?.idEstatusPrestamo ?? raw.idEstatusPrestamo ?? 4);
    const estTxt = String(raw.estatusPrestamo?.nombre || raw.estatus || '').toUpperCase();

    const estatus: 'SOLICITADO' | 'EN_CUSTODIA' | 'DEVUELTO' = esCustodiaTitulacion
      ? 'EN_CUSTODIA'
      : idEst === 1 || estTxt.includes('SOLICITAD')
        ? 'SOLICITADO'
        : idEst === 5 || estTxt.includes('DEVUELT')
          ? 'DEVUELTO'
          : 'EN_CUSTODIA';

    const fechaBase = raw.fechaSalida || raw.fechaCreacion || new Date();
    const fechaSolicitud = new Date(fechaBase);
    const diffMs = Math.max(0, Date.now() - fechaSolicitud.getTime());

    const horasTranscurridas =
      typeof raw.horasTranscurridas === 'number'
        ? raw.horasTranscurridas
        : Math.floor(diffMs / 3_600_000);

    const diasEnTitulacion = esCustodiaTitulacion
      ? Math.max(1, Math.ceil(diffMs / 86_400_000))
      : 0;

    const excedeSla48Horas =
      !esCustodiaTitulacion &&
      estatus !== 'DEVUELTO' &&
      (Boolean(raw.excedeSla48Horas) || horasTranscurridas >= 48);

    const porcentajeSla48h = esCustodiaTitulacion
      ? 100
      : Math.min(100, Math.round((horasTranscurridas / 48) * 100));

    let nivelRiesgo: 'SANO' | 'ADVERTENCIA' | 'CRITICO' = 'SANO';
    if (!esCustodiaTitulacion && estatus !== 'DEVUELTO') {
      if (excedeSla48Horas) nivelRiesgo = 'CRITICO';
      else if (horasTranscurridas >= 24 || estatus === 'SOLICITADO') nivelRiesgo = 'ADVERTENCIA';
    }

    const sol = raw.usuarioSolicitante || {};
    const idOperadorCustodio = String(sol.idUsuario || '');
    const emailOperadorCustodio = String(sol.email || '');
    const nombreOperadorCustodio = String(sol.nombreCompleto || 'Operador Institucional');
    const departamentoCustodio = String(sol.departamento || 'Servicios Escolares ITD');

    const esPropioAdmin =
      Boolean(this.idAdminActual && idOperadorCustodio === this.idAdminActual) ||
      Boolean(
        this.emailAdminActual &&
          emailOperadorCustodio.toLowerCase() === this.emailAdminActual,
      );

    const ubicacion = exp.ubicacionFisica || exp.ubicacion || raw.ubicacion || {};
    const caja = ubicacion.caja || 'C-RECEPCION';
    const carpeta = ubicacion.carpeta || `EXP-${numControl}`;

    const expedienteRef: Expediente = {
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
        edificio: ubicacion.edificio || 'Archivo Central ITD',
        estante: ubicacion.estante || 'E-01',
        caja,
        carpeta,
        estadoConservacion: ubicacion.estadoConservacion || 'BUENO',
      },
    };

    return {
      idPrestamo: raw.idPrestamo || folio,
      folio,
      numControl,
      nombreTitular,
      carrera,
      estatus,
      motivo: typeof raw.motivo === 'object' ? raw.motivo?.nombre : raw.motivo || 'Custodia Oficial',
      fechaSolicitud,
      horasTranscurridas,
      diasEnTitulacion,
      porcentajeSla48h,
      excedeSla48Horas,
      nivelRiesgo,
      idOperadorCustodio,
      nombreOperadorCustodio,
      emailOperadorCustodio,
      departamentoCustodio,
      esPropioAdmin,
      esCustodiaTitulacion,
      cajaCorta: caja,
      cajaCarpetaTexto: `${caja} / ${carpeta}`,
      expedienteRef,
      rawPrestamo: raw,
    };
  }

  // =========================================================================
  // 2. COMPUTADOS: FILTRADO DUAL, RADAR DE OPERADORES Y DONUT SVG
  // =========================================================================
  get basePorModoConsola(): CustodiaAdminVistaItem[] {
    if (this.modoConsola === 'MI_ESCRITORIO') {
      return this.listaConsolidada.filter((i) => i.esPropioAdmin && !i.esCustodiaTitulacion);
    }
    return this.listaConsolidada;
  }

  get totalMisPrestamosPropios(): number {
    return this.listaConsolidada.filter((i) => i.esPropioAdmin && !i.esCustodiaTitulacion).length;
  }

  get itemsFiltrados(): CustodiaAdminVistaItem[] {
    let lista = [...this.basePorModoConsola];

    if (this.modoAuditoriaSla) {
      lista = lista.filter((i) => !i.esCustodiaTitulacion && i.nivelRiesgo !== 'SANO');
    }

    if (this.filtroActivo === 'EN_CUSTODIA') {
      lista = lista.filter((i) => i.estatus === 'EN_CUSTODIA' && !i.esCustodiaTitulacion);
    } else if (this.filtroActivo === 'SOLICITADO') {
      lista = lista.filter((i) => i.estatus === 'SOLICITADO');
    } else if (this.filtroActivo === 'VENCIDOS_48H') {
      lista = lista.filter((i) => i.excedeSla48Horas);
    } else if (this.filtroActivo === 'TITULACION') {
      lista = lista.filter((i) => i.esCustodiaTitulacion);
    }

    if (this.modoConsola === 'SUPERVISION_GLOBAL' && this.filtroOperadorId !== 'TODOS') {
      lista = lista.filter((i) => i.idOperadorCustodio === this.filtroOperadorId);
    }

    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter(
        (i) =>
          i.numControl.toLowerCase().includes(q) ||
          i.folio.toLowerCase().includes(q) ||
          i.nombreTitular.toLowerCase().includes(q) ||
          i.nombreOperadorCustodio.toLowerCase().includes(q) ||
          i.carrera.toLowerCase().includes(q) ||
          i.motivo.toLowerCase().includes(q),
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
    } else if (this.ordenActivo === 'OPERADOR') {
      lista.sort((a, b) => a.nombreOperadorCustodio.localeCompare(b.nombreOperadorCustodio));
    }

    return lista;
  }

  get radarCargaOperadores(): ResumenCargaOperador[] {
    const mapa = new Map<string, ResumenCargaOperador>();

    for (const op of this.operadoresCatalogo) {
      mapa.set(op.idUsuario, {
        idUsuario: op.idUsuario,
        nombreCompleto: op.nombreCompleto,
        email: op.email,
        departamento: op.departamento || 'Servicios Escolares ITD',
        carpetasActivas: 0,
        vencidas48h: 0,
        pendientesOtp: 0,
        operadorRef: op,
      });
    }

    for (const item of this.listaConsolidada) {
      if (item.esCustodiaTitulacion || !item.idOperadorCustodio) continue;
      if (!mapa.has(item.idOperadorCustodio)) {
        mapa.set(item.idOperadorCustodio, {
          idUsuario: item.idOperadorCustodio,
          nombreCompleto: item.nombreOperadorCustodio,
          email: item.emailOperadorCustodio,
          departamento: item.departamentoCustodio,
          carpetasActivas: 0,
          vencidas48h: 0,
          pendientesOtp: 0,
        });
      }
      const reg = mapa.get(item.idOperadorCustodio)!;
      reg.carpetasActivas++;
      if (item.excedeSla48Horas) reg.vencidas48h++;
      if (item.estatus === 'SOLICITADO') reg.pendientesOtp++;
    }

    return Array.from(mapa.values())
      .sort((a, b) => b.vencidas48h - a.vencidas48h || b.carpetasActivas - a.carpetasActivas)
      .slice(0, 7);
  }

  get ticketsOtpGlobales(): CustodiaAdminVistaItem[] {
    return this.listaConsolidada.filter((i) => i.estatus === 'SOLICITADO').slice(0, 6);
  }

  get porcentajeCumplimientoGlobal(): number {
    const operativos = this.listaConsolidada.filter((i) => !i.esCustodiaTitulacion);
    if (operativos.length === 0) return 100;
    const dentroDeSla = operativos.filter((i) => !i.excedeSla48Horas).length;
    return Math.round((dentroDeSla / operativos.length) * 100);
  }

  get operadoresParaTransferir(): OperadorInstitucionalItem[] {
    if (!this.itemParaRelevo) return this.operadoresCatalogo;
    return this.operadoresCatalogo.filter(
      (o) => o.idUsuario !== this.itemParaRelevo?.idOperadorCustodio,
    );
  }

  get puedeEjecutarRelevo(): boolean {
    if (this.ejecutandoRelevo || !this.itemParaRelevo) return false;
    if (this.formRelevo.motivoForense.trim().length < 8) return false;
    if (
      this.formRelevo.tipoAccion === 'TRANSFERIR_OPERADOR' &&
      !this.formRelevo.idNuevoUsuarioCustodio
    ) {
      return false;
    }
    return true;
  }

  // =========================================================================
  // 3. INTERACCIONES UI, FILTROS Y DESTACADO
  // =========================================================================
  public dispararCascada(): void {
    this.animarCambioLista = true;
    this.cdr.detectChanges();
    this.programarTimeout(() => {
      this.animarCambioLista = false;
      this.cdr.detectChanges();
    }, 260);
  }

  cambiarModoConsola(modo: ModoConsolaAdmin): void {
    if (this.modoConsola === modo) return;
    this.modoConsola = modo;
    this.itemDestacado = null;
    if (modo === 'MI_ESCRITORIO') {
      this.filtroOperadorId = 'TODOS';
      if (this.filtroActivo === 'TITULACION') this.filtroActivo = 'TODOS';
    }
    this.dispararCascada();
  }

  filtrarDesdeKpi(destino: FiltroCustodiaAdmin): void {
    this.modoConsola = 'SUPERVISION_GLOBAL';
    this.modoAuditoriaSla = destino === 'VENCIDOS_48H';
    this.setFiltro(this.filtroActivo === destino && destino !== 'TODOS' ? 'TODOS' : destino);
  }

  setFiltro(nuevo: FiltroCustodiaAdmin): void {
    this.filtroActivo = nuevo;
    this.dispararCascada();
  }

  filtrarPorOperador(idUsuario: string): void {
    this.modoConsola = 'SUPERVISION_GLOBAL';
    this.filtroOperadorId = this.filtroOperadorId === idUsuario ? 'TODOS' : idUsuario;
    this.dispararCascada();
  }

  cambiarVistaOperativa(vista: 'LISTA' | 'TARJETAS'): void {
    if (this.vistaOperativa === vista) return;
    this.vistaOperativa = vista;
    this.dispararCascada();
  }

  toggleModoEnfoqueAncho(): void {
    this.modoEnfoqueAncho = !this.modoEnfoqueAncho;
    this.cdr.detectChanges();
  }

  toggleAuditoriaSla(): void {
    if (this.modoAuditoriaSla) {
      this.notificaciones.mostrar(
        'info',
        'Auditoría SLA (>48h) Activa',
        'Aislando préstamos con demora o firmas OTP sin concluir.',
      );
    }
    this.dispararCascada();
  }

  destacarItem(item: CustodiaAdminVistaItem): void {
    this.itemDestacado = this.itemDestacado?.folio === item.folio ? null : item;
    this.cdr.detectChanges();
  }

  esItemDestacado(item: CustodiaAdminVistaItem): boolean {
    return this.itemDestacado?.folio === item.folio;
  }

  limpiarDestacado(): void {
    this.itemDestacado = null;
    this.cdr.detectChanges();
  }

  limpiarFiltros(): void {
    this.terminoBusqueda = '';
    this.filtroOperadorId = 'TODOS';
    this.modoAuditoriaSla = false;
    this.setFiltro('TODOS');
  }

  filtrarDesdeDonut(seg: SegmentoDonutAdmin): void {
    this.modoConsola = 'SUPERVISION_GLOBAL';
    this.modoAuditoriaSla = seg.filtroDestino === 'VENCIDOS_48H';
    this.setFiltro(this.filtroActivo === seg.filtroDestino ? 'TODOS' : seg.filtroDestino);
  }

  // =========================================================================
  // 4. OPERACIONES DE JEFATURA: ASIGNAR OTP, RELEVO FORZOSO, AUTO-PRÉSTAMO
  // =========================================================================
  abrirModalAsignarCustodia(operador?: OperadorInstitucionalItem, event?: Event): void {
    event?.stopPropagation();
    this.operadorPreseleccionadoAsignar = operador || null;
    this.mostrarModalAsignarCustodia = true;
    this.cdr.detectChanges();
  }

  cerrarModalAsignarCustodia(): void {
    this.mostrarModalAsignarCustodia = false;
    this.operadorPreseleccionadoAsignar = null;
    this.cdr.detectChanges();
  }

  abrirModalRelevoForzoso(item: CustodiaAdminVistaItem, event?: Event): void {
    event?.stopPropagation();
    if (item.esCustodiaTitulacion) {
      this.notificaciones.mostrar(
        'info',
        'Protocolo de Titulación Protegido',
        `El folio ${item.folio} pertenece al flujo de Titulación. Usa "Ceder (OTP)" si necesitas préstamo temporal a Ventanilla.`,
      );
      return;
    }

    this.itemParaRelevo = item;
    const primerOperadorAlterno = this.operadoresCatalogo.find(
      (o) => o.idUsuario !== item.idOperadorCustodio,
    );
    this.formRelevo = {
      tipoAccion: 'DEVOLVER_BOVEDA',
      idEstadoConservacionRetorno: 1,
      idNuevoUsuarioCustodio: primerOperadorAlterno?.idUsuario || '',
      motivoForense: '',
    };
    this.mostrarModalRelevoForzoso = true;
    this.cdr.detectChanges();
  }

  cerrarModalRelevoForzoso(): void {
    if (this.ejecutandoRelevo) return;
    this.mostrarModalRelevoForzoso = false;
    this.itemParaRelevo = null;
    this.cdr.detectChanges();
  }

  confirmarRelevoForzoso(): void {
    if (!this.puedeEjecutarRelevo || !this.itemParaRelevo) return;

    this.ejecutandoRelevo = true;
    this.cdr.detectChanges();

    const payload =
      this.formRelevo.tipoAccion === 'DEVOLVER_BOVEDA'
        ? {
            tipoAccion: 'DEVOLVER_BOVEDA' as const,
            motivoForense: this.formRelevo.motivoForense.trim(),
            idEstadoConservacionRetorno: this.formRelevo.idEstadoConservacionRetorno,
          }
        : {
            tipoAccion: 'TRANSFERIR_OPERADOR' as const,
            motivoForense: this.formRelevo.motivoForense.trim(),
            idNuevoUsuarioCustodio: this.formRelevo.idNuevoUsuarioCustodio,
          };

    this.adminService
      .ejecutarRelevoCustodiaForzosa(this.itemParaRelevo.folio, payload)
      .subscribe({
        next: (res) => {
          this.ejecutandoRelevo = false;
          this.mostrarModalRelevoForzoso = false;
          this.itemParaRelevo = null;
          this.notificaciones.mostrar(
            'exito',
            'Relevo Forzoso Ejecutado',
            res?.mensaje || 'La custodia física fue actualizada y sellada en bitácora forense.',
          );
          this.cargarConsolaCustodiaAdmin();
        },
        error: () => {
          this.ejecutandoRelevo = false;
          this.cdr.detectChanges();
        },
      });
  }

  // Enfoque Dual: Operaciones Propias del Administrador
  abrirAutoPrestamoAdmin(expediente?: Expediente): void {
    this.expedienteSeleccionado = expediente || null;
    this.prestamoActivoSeleccionado = null;
    this.modoModalPrestamo = 'SOLICITAR';
    this.mostrarModalPrestamoPropio = true;
    this.cdr.detectChanges();
  }

  abrirValidacionOtp(item?: CustodiaAdminVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.expedienteSeleccionado = item ? item.expedienteRef : null;
    this.prestamoActivoSeleccionado = item ? item.rawPrestamo : null;
    this.modoModalPrestamo = 'ENTREGAR_OTP';
    this.mostrarModalPrestamoPropio = true;
    this.cdr.detectChanges();
  }

  abrirDevolucionPropia(item?: CustodiaAdminVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.expedienteSeleccionado = item ? item.expedienteRef : null;
    this.prestamoActivoSeleccionado = item ? item.rawPrestamo : null;
    this.modoModalPrestamo = 'DEVOLVER';
    this.mostrarModalPrestamoPropio = true;
    this.cdr.detectChanges();
  }

  abrirCesionTitulacion(item: CustodiaAdminVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.itemParaCesionTitulacion = item;
    this.mostrarModalCesionTitulacion = true;
    this.cdr.detectChanges();
  }

  cerrarModalCesionTitulacion(): void {
    this.mostrarModalCesionTitulacion = false;
    this.itemParaCesionTitulacion = null;
    this.cdr.detectChanges();
  }

  abrirVisor360(item: CustodiaAdminVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.expedienteSeleccionado = item.expedienteRef;
    this.mostrarDrawer360 = true;
    this.cdr.detectChanges();
  }

  cerrarDrawer360(): void {
    this.mostrarDrawer360 = false;
    this.cdr.detectChanges();
  }

  imprimirValeQr(item: CustodiaAdminVistaItem, event?: Event): void {
    event?.stopPropagation();
    this.impresionService.imprimirCaratulaExpediente(item.expedienteRef);
  }

  exportarBitacoraGlobalCsv(): void {
    const origen = this.itemsFiltrados;
    if (origen.length === 0) {
      this.notificaciones.mostrar('info', 'Sin registros', 'No hay custodias en esta vista para exportar.');
      return;
    }

    const filasPlanas = origen.map((i) => ({
      Folio: i.folio,
      Tipo: i.esCustodiaTitulacion ? 'PROTOCOLO_TITULACION' : 'CUSTODIA_OPERATIVA',
      Matricula: i.numControl,
      Titular: i.nombreTitular,
      Carrera: i.carrera,
      Custodio_Actual: i.nombreOperadorCustodio,
      Correo_Custodio: i.emailOperadorCustodio,
      Estatus: i.esCustodiaTitulacion ? 'CUSTODIA_TITULACION' : i.estatus,
      Horas_Afuera: i.esCustodiaTitulacion ? `${i.diasEnTitulacion}d` : `${i.horasTranscurridas}h`,
      Excede_SLA_48h: i.excedeSla48Horas ? 'SI' : 'NO',
      Caja_Carpeta: i.cajaCarpetaTexto,
      Motivo: i.motivo,
    }));

    const cabeceras = Object.keys(filasPlanas[0]).join(',') + '\r\n';
    const filas = filasPlanas
      .map((obj) =>
        Object.values(obj)
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(','),
      )
      .join('\r\n');

    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), cabeceras + filas], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Auditoria_Custodia_Global_ITD_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    this.notificaciones.mostrar(
      'exito',
      'Bitácora Global Exportada',
      `Se descargaron ${origen.length} registro(s) en formato CSV UTF-8.`,
    );
  }

  trackByFolio(_idx: number, item: CustodiaAdminVistaItem): string {
    return item.folio || item.numControl;
  }

  // =========================================================================
  // 5. KPIs ANIMADOS Y DONUT SVG DE CUSTODIA GLOBAL
  // =========================================================================
  private calcularYAnimarKpis(): void {
    this.timersAnimacion.forEach((t) => clearInterval(t));
    this.timersAnimacion = [];

    const custodiaGlobal = this.listaConsolidada.filter(
      (i) => i.estatus === 'EN_CUSTODIA' && !i.esCustodiaTitulacion,
    ).length;
    const pendientesOtp = this.listaConsolidada.filter((i) => i.estatus === 'SOLICITADO').length;
    const vencidos48h = this.listaConsolidada.filter((i) => i.excedeSla48Horas).length;
    const enTitulacion = this.listaConsolidada.filter((i) => i.esCustodiaTitulacion).length;

    this.animarKpi('custodiaGlobal', custodiaGlobal);
    this.animarKpi('pendientesOtp', pendientesOtp);
    this.animarKpi('vencidos48h', vencidos48h);
    this.animarKpi('enTitulacion', enTitulacion);
  }

  private animarKpi(
    llave: 'custodiaGlobal' | 'pendientesOtp' | 'vencidos48h' | 'enTitulacion',
    objetivo: number,
  ): void {
    if (objetivo <= 0) {
      this.kpisAnimados[llave] = 0;
      return;
    }
    let actual = 0;
    const paso = Math.max(1, Math.ceil(objetivo / 18));
    const timer = setInterval(() => {
      actual += paso;
      if (actual >= objetivo) {
        this.kpisAnimados[llave] = objetivo;
        clearInterval(timer);
      } else {
        this.kpisAnimados[llave] = actual;
      }
      this.cdr.detectChanges();
    }, 24);
    this.timersAnimacion.push(timer);
  }

  private reconstruirDonut(): void {
    const sanos = this.listaConsolidada.filter(
      (i) => !i.esCustodiaTitulacion && i.estatus === 'EN_CUSTODIA' && !i.excedeSla48Horas,
    ).length;
    const otp = this.listaConsolidada.filter((i) => i.estatus === 'SOLICITADO').length;
    const vencidos = this.listaConsolidada.filter((i) => i.excedeSla48Horas).length;
    const titulacion = this.listaConsolidada.filter((i) => i.esCustodiaTitulacion).length;

    const grupos: Array<{
      filtroDestino: FiltroCustodiaAdmin;
      clave: string;
      etiqueta: string;
      cantidad: number;
      colorHex: string;
    }> = [
      {
        filtroDestino: 'EN_CUSTODIA' as FiltroCustodiaAdmin,
        clave: 'SLA OK',
        etiqueta: 'En Custodia (<48h)',
        cantidad: sanos,
        colorHex: '#059669',
      },
      {
        filtroDestino: 'TITULACION' as FiltroCustodiaAdmin,
        clave: 'TIT',
        etiqueta: 'Protocolo Titulación (TI_)',
        cantidad: titulacion,
        colorHex: '#5a121c',
      },
      {
        filtroDestino: 'SOLICITADO' as FiltroCustodiaAdmin,
        clave: 'OTP',
        etiqueta: 'Firmas OTP Pendientes',
        cantidad: otp,
        colorHex: '#c5a059',
      },
      {
        filtroDestino: 'VENCIDOS_48H' as FiltroCustodiaAdmin,
        clave: '>48H',
        etiqueta: 'Vencidos SLA (>48h)',
        cantidad: vencidos,
        colorHex: '#dc2626',
      },
    ].filter((g) => g.cantidad > 0);

    const total = grupos.reduce((acc, g) => acc + g.cantidad, 0);
    if (total === 0) {
      this.segmentosDonut = [];
      return;
    }

    let offset = 0;
    this.segmentosDonut = grupos.map((g) => {
      const fraccion = g.cantidad / total;
      const arco = fraccion * this.CIRCUNFERENCIA_DONUT;
      const seg: SegmentoDonutAdmin = {
        ...g,
        porcentaje: Math.round(fraccion * 100),
        strokeDasharray: `${arco} ${this.CIRCUNFERENCIA_DONUT - arco}`,
        strokeDashoffset: -offset,
      };
      offset += arco;
      return seg;
    });
  }

  get fechaFormateadaEs(): string {
    const texto = new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    }).format(this.today);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  cambiarTabMonitorDerecho(tab: 'OPERADORES' | 'OTPS'): void {
    if (this.tabMonitorDerecho === tab) return;
    this.tabMonitorDerecho = tab;
    this.cdr.detectChanges();
  }

  obtenerInicialesOperador(nombre: string): string {
    const partes = (nombre || 'OP').trim().split(/\s+/);
    return ((partes[0]?.[0] || 'O') + (partes[1]?.[0] || partes[0]?.[1] || 'P')).toUpperCase();
  }
}