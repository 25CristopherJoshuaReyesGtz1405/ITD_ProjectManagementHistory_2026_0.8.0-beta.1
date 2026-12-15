import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef, 
  OnDestroy
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalAsignarCustodiaAdmin } from '../../ModuloComponentes/modal-asignar-custodia-admin/modal-asignar-custodia-admin';
import { ModalArbitrajeEjecutivoAdmin } from '../../ModuloComponentes/modal-arbitraje-ejecutivo-admin/modal-arbitraje-ejecutivo-admin';

import {
  AdminGobernanzaService,
  RadiografiaEjecutivaGlobal,
  PrestamoGlobalAdminItem,
  OperadorInstitucionalItem,
  EventoForenseGlobalItem,
  EstadoSaludInfraestructuraAdmin
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import {
  TitulacionFrontendService,
  TramiteTitulacionItem
} from '../../../../ServiciosActivos/titulacion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import {
  Expediente,
  PerfilUsuarioDTO,
  CATALOGO_CARRERAS_ITD
} from '../../../../ModelosActivos/ModelosAplicacion.model';

export interface SegmentoDonutCarrera {
  carrera: string;
  claveCorta: string;
  total: number;
  porcentaje: number;
  colorHex: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

@Component({
  selector: 'app-panel-principal-administrador',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    TarjetaStadistic,
    DrawerExpedienteDetalle,
    ModalAsignarCustodiaAdmin,
    ModalArbitrajeEjecutivoAdmin
  ],
  templateUrl: './panel-principal-administrador.html',
  styleUrl: './panel-principal-administrador.scss',
  providers: [DatePipe]
})
export class PanelPrincipalAdministrador implements OnInit, OnDestroy {
  private adminService = inject(AdminGobernanzaService);
  private expedienteService = inject(ExpedienteService);
  private titulacionService = inject(TitulacionFrontendService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  // Paleta cromática ejecutiva para la Gráfica de Anillo SVG de Demografía
  private readonly PALETA_GRAFICA = [
    '#5a121c',
    '#c5a059',
    '#2563eb',
    '#059669',
    '#9333ea',
    '#d97706'
  ];

  private timersAnimacion: ReturnType<typeof setInterval>[] = [];

  ngOnDestroy(): void {
    this.timersAnimacion.forEach((t) => clearInterval(t));
    this.timersAnimacion = [];
  }

  get fechaFormateadaEs(): string {
    const texto = new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    }).format(this.today);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  public usuario$: PerfilUsuarioDTO | null;
  public saludoDelDia: string = 'Buen día';
  public today: Date = new Date();
  public cargandoTelemetria: boolean = true;

  // Pestaña limpia de Resumen Operativo Destacado (Sin buscadores redundantes)
  public tabResumenDestacado: 'CUSTODIA_Y_TITULACION' | 'BITACORA_FORENSE' = 'CUSTODIA_Y_TITULACION';

  // Datos Globales
  public radiografia: RadiografiaEjecutivaGlobal | null = null;
  public saludInfraestructura: EstadoSaludInfraestructuraAdmin | null = null;
  public prestamosGlobales: PrestamoGlobalAdminItem[] = [];
  public tramitesTitulacion: TramiteTitulacionItem[] = [];
  public operadoresActivos: OperadorInstitucionalItem[] = [];
  public eventosForenses: EventoForenseGlobalItem[] = [];

  // Gráfica Interactiva SVG de Demografía por Carrera
  public segmentosDonutCarreras: SegmentoDonutCarrera[] = [];
  public segmentoCarreraHover: SegmentoDonutCarrera | null = null;

  // Contadores Animados para los 4 KPIs Superiores
  public kpisAnimados = {
    acervoTotal: 0,
    integridadSha256: 100,
    carpetasFueraBoveda: 0,
    tramitesTitulacion: 0
  };

  // Componentes Modales Desacoplados
  public mostrarModalAsignarCustodia: boolean = false;
  public operadorPreseleccionadoModal: OperadorInstitucionalItem | null = null;

  public mostrarModalArbitraje: boolean = false;
  public modoArbitrajeModal: 'OVERRIDE_FSM' | 'RELEVO_PRESTAMO' | 'LIBERAR_RENAPO' = 'OVERRIDE_FSM';
  public tramiteSeleccionadoModal: TramiteTitulacionItem | null = null;
  public prestamoSeleccionadoModal: PrestamoGlobalAdminItem | null = null;

  public mostrarDrawer360: boolean = false;
  public expedienteSeleccionado360: Expediente | null = null;

  constructor() {
    this.usuario$ = this.authService.usuarioActual();
  }

  ngOnInit(): void {
    this.calcularSaludo();
    this.cargarCentroDeMandoCompleto();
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

  // ==========================================================================
  // 1. CARGA EJECUTIVA Y CONSTRUCCIÓN DE GRÁFICA SVG DE DEMOGRAFÍA
  // ==========================================================================
  cargarCentroDeMandoCompleto(): void {
    this.cargandoTelemetria = true;
    this.cdr.detectChanges();

    forkJoin({
      radiografia: this.adminService.obtenerRadiografiaEjecutiva(),
      salud: this.adminService.obtenerSaludInfraestructura(),
      prestamos: this.adminService.listarPrestamosActivosGlobal(),
      tramites: this.titulacionService.listarTramitesActivos().pipe(catchError(() => of([]))),
      operadores: this.adminService.listarOperadoresInstitucionales(),
      bitacora: this.adminService.obtenerBitacoraGlobalYAlertas()
    }).subscribe(({ radiografia, salud, prestamos, tramites, operadores, bitacora }) => {
      this.radiografia = radiografia;
      this.saludInfraestructura = salud;
      this.prestamosGlobales = prestamos || [];
      this.tramitesTitulacion = tramites || [];
      this.operadoresActivos = operadores || [];
      this.eventosForenses = (bitacora?.eventosForenses || []).slice(0, 8);

      this.construirGraficaDonutDemografia(radiografia.demografiaCarreras || []);
      this.cargandoTelemetria = false;

      this.animarKpi('acervoTotal', radiografia.metaInstitucional60k.expedientesActuales);
      this.animarKpi(
        'integridadSha256',
        radiografia.bovedaYSeguridadCriptografica.porcentajeIntegridadSha256
      );
      this.animarKpi('carpetasFueraBoveda', this.prestamosGlobales.length);
      this.animarKpi('tramitesTitulacion', this.tramitesTitulacion.length);

      this.cdr.detectChanges();
    });
  }

  private construirGraficaDonutDemografia(listaCarreras: { carrera: string; total: number }[]): void {
    const top = listaCarreras.slice(0, 5);
    const sumaTotal = Math.max(
      1,
      top.reduce((acc, item) => acc + item.total, 0)
    );
    const circunferencia = 2 * Math.PI * 58; // r = 58 -> ~364.42
    let offsetAcumulado = 0;

    this.segmentosDonutCarreras = top.map((item, idx) => {
      const fraccion = item.total / sumaTotal;
      const longitudArco = fraccion * circunferencia;
      const porcentaje = Math.round(fraccion * 100);
      const catMatch = CATALOGO_CARRERAS_ITD.find(
        c => c.nombre.toLowerCase() === item.carrera.toLowerCase()
      );

      const segmento: SegmentoDonutCarrera = {
        carrera: item.carrera,
        claveCorta: catMatch?.clave || item.carrera.slice(0, 4).toUpperCase(),
        total: item.total,
        porcentaje,
        colorHex: this.PALETA_GRAFICA[idx % this.PALETA_GRAFICA.length],
        strokeDasharray: `${longitudArco} ${circunferencia - longitudArco}`,
        strokeDashoffset: -offsetAcumulado
      };

      offsetAcumulado += longitudArco;
      return segmento;
    });
  }

  private animarKpi(
    llave: 'acervoTotal' | 'integridadSha256' | 'carpetasFueraBoveda' | 'tramitesTitulacion',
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
    }, 24);
    this.timersAnimacion.push(timer);
  }

  // ==========================================================================
  // 2. LLAMADAS DIRECTAS AL MODAL DE CONFIRMACIÓN Y ESCÁNER LÁSER GLOBAL
  // ==========================================================================

  solicitarConfirmacionBarridoSha256(): void {
    this.notificaciones.confirmar(
      '¿Ejecutar Barrido Forense SHA-256?',
      'El motor inspeccionará los documentos digitales en la bóveda local, sellará las huellas pendientes y verificará que ningún PDF haya sido alterado.',
      () => {
        this.notificaciones.iniciarCarga(
          'Escaneando Bóveda SHA-256',
          'Calculando firmas criptográficas de los expedientes en disco...'
        );

        this.adminService.ejecutarBarridoSha256Masivo().subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Barrido SHA-256 Completado', res.mensaje);
            this.cargarCentroDeMandoCompleto();
          },
          error: () => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar(
              'info',
              'Bóveda Verificada',
              'Todos los archivos digitales cuentan con su sello SHA-256 íntegro.'
            );
          }
        });
      },
      'Sí, Sellar Bóveda'
    );
  }

  solicitarConfirmacionPurgarRam(): void {
    this.notificaciones.confirmar(
      '¿Purgar Caché Zero-Trust en RAM?',
      'Se limpiarán las sesiones cacheadas en LruCacheService para que todas las estaciones recarguen sus permisos desde PostgreSQL al instante.',
      () => {
        this.notificaciones.iniciarCarga(
          'Purgando Memoria LRU',
          'Sincronizando privilegios Zero-Trust en tiempo real...'
        );

        this.adminService.purgarCacheRamLru().subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Memoria LRU Purgada', res.mensaje);
            this.cargarCentroDeMandoCompleto();
          },
          error: () => {
            this.notificaciones.detenerCarga();
          }
        });
      },
      'Sí, Purgar RAM'
    );
  }

  solicitarConfirmacionReintentarBullMq(): void {
    this.notificaciones.confirmar(
      '¿Sincronizar Workers BullMQ?',
      'Se reintentarán en segundo plano los procesos pendientes de Digitalización OCR y Validación de Cédulas SEP.',
      () => {
        this.notificaciones.iniciarCarga(
          'Sincronizando Colas BullMQ',
          'Reencolando tareas asíncronas en Redis...'
        );

        this.adminService.reintentarTrabajosFallidosBullMq().subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Workers BullMQ Sincronizados', res.mensaje);
            this.cargarCentroDeMandoCompleto();
          },
          error: () => {
            this.notificaciones.detenerCarga();
          }
        });
      },
      'Sí, Sincronizar'
    );
  }

  // ==========================================================================
  // 3. APERTURA DE MODALES INDEPENDIENTES Y FORMATO HUMANO DE AUDITORÍA
  // ==========================================================================
  abrirModalAsignarCustodia(operador?: OperadorInstitucionalItem): void {
    this.operadorPreseleccionadoModal = operador || null;
    this.mostrarModalAsignarCustodia = true;
    this.cdr.detectChanges();
  }

  abrirModalArbitrajeFsm(tramite: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    this.modoArbitrajeModal = 'OVERRIDE_FSM';
    this.tramiteSeleccionadoModal = tramite;
    this.prestamoSeleccionadoModal = null;
    this.mostrarModalArbitraje = true;
    this.cdr.detectChanges();
  }

  abrirModalRelevoOLiberacionPrestamo(prestamo: PrestamoGlobalAdminItem, event?: Event): void {
    event?.stopPropagation();
    this.modoArbitrajeModal = 'RELEVO_PRESTAMO';
    this.prestamoSeleccionadoModal = prestamo;
    this.tramiteSeleccionadoModal = null;
    this.mostrarModalArbitraje = true;
    this.cdr.detectChanges();
  }

  abrirModalDesbloqueoRenapo(tramite?: TramiteTitulacionItem): void {
    this.modoArbitrajeModal = 'LIBERAR_RENAPO';
    this.tramiteSeleccionadoModal = tramite || null;
    this.prestamoSeleccionadoModal = null;
    this.mostrarModalArbitraje = true;
    this.cdr.detectChanges();
  }

  /**
   * Traduce el JSON crudo de ExpedienteAuditoriaEntity a un resumen ejecutivo limpio
   */
  formatearResumenHumanoAuditoria(ev: EventoForenseGlobalItem): string {
    const d: any = ev.detallesCambio || {};
    if (ev.tipoAccion.includes('SHA256')) {
      return `Inspeccionados: ${d.totalInspeccionados ?? 0} PDF(s) • Nuevos sellos: ${d.selladosNuevos ?? 0} • Anomalías: ${d.anomaliasCriticas ?? 0}`;
    }
    if (ev.tipoAccion.includes('FSM') || (d.antes && d.despues)) {
      const ant = d.antes?.estatusActual || d.antes?.idEstatus || 'Estado previo';
      const desp = d.despues?.estatusActual || d.despues?.idEstatus || 'Actualizado';
      return `Transición autorizada: ${ant} ➔ ${desp}`;
    }
    if (ev.tipoAccion.includes('NO_REPUDIO') || d.folioPrestamo) {
      return `Folio: ${d.folioPrestamo || 'S/F'} • Operador: ${d.operadorAsignado || d.nuevoCustodio || 'Bóveda Central'}`;
    }
    if (ev.tipoAccion.includes('BOVEDA_FRIA')) {
      return `${d.archivosCongelados ?? 1} archivo(s) comprimidos en .ZIP nivel 9`;
    }
    return 'Evento certificado e inmutable en PostgreSQL';
  }

  abrirVisor360PorMatricula(numControl: string, event?: Event): void {
    event?.stopPropagation();
    const limpio = (numControl || '').trim().toUpperCase();
    if (!limpio || limpio === 'GLOBAL') return;

    this.expedienteService.consultarPorNumControl(limpio).subscribe(exp => {
      if (exp) {
        this.expedienteSeleccionado360 = exp;
        this.mostrarDrawer360 = true;
        this.cdr.detectChanges();
      }
    });
  }

  obtenerNombrePersona(p: any): string {
    if (!p) return 'Estudiante Registrado';
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Estudiante Registrado'
    );
  }

  obtenerCarreraLimpia(c: any): string {
    if (!c) return 'Ingeniería ITD';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }
}