import { Component, inject, OnInit, HostListener, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { Router } from '@angular/router';

import { AuthService } from '../../../../ServiciosActivos/auth.service';
import {
  PerfilUsuarioDTO,
  Expediente,
  EstadisticasDemograficas,
  Prestamo,
} from '../../../../ModelosActivos/ModelosAplicacion.model';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { PrestamoService } from '../../../../ServiciosActivos/prestamo.service';

import { ModalNuevoExpediente } from '../../ModuloComponentes/modal-nuevo-expediente/modal-nuevo-expediente';
import { TarjetaStadistic } from '../../ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { ModalPrestarFisico } from '../../ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { ModalBusquedaExpediente } from '../../ModuloComponentes/modal-busqueda-expediente/modal-busqueda-expediente';

export type FiltroPrestamoDashboard = 'TODOS' | 'SOLICITADO' | 'EN_CUSTODIA';

@Component({
  selector: 'app-panel-principal',
  standalone: true,
  imports: [
    CommonModule,
    TarjetaStadistic,
    ModalNuevoExpediente,
    ModalPrestarFisico,
    ModalBusquedaExpediente,
  ],
  templateUrl: './panel-principal.html',
  styleUrl: './panel-principal.scss',
  providers: [DatePipe],
})
export class PanelPrincipal implements OnInit {
  private expedienteService = inject(ExpedienteService);
  private prestamoService = inject(PrestamoService);
  private notificaciones = inject(NotificacionesService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  usuario$: PerfilUsuarioDTO | null;
  saludoDelDia: string = 'Buen día';
  today: Date = new Date();

  // Telemetría Real desde PostgreSQL
  totalExpedientesActivos: number = 0;
  carreraLider: string = 'Cargando...';
  misPrestamosActivos: Prestamo[] = [];
  prestamosEnCustodiaCount: number = 0;
  prestamosPendientesOtpCount: number = 0;
  cargandoDatos: boolean = false;

  // Filtro interactivo de la tabla de Auto-Custodia
  filtroTablaPrestamos: FiltroPrestamoDashboard = 'TODOS';
  animandoTabla: boolean = false;

  // Estados de Modales Operativos
  isModalNuevoOpen: boolean = false;
  isModalBuscadorOpen: boolean = false;
  mostrarModalPrestamo: boolean = false;

  // Contexto para el Modal de Préstamo / Entrega OTP / Devolución
  expedienteSeleccionado: Expediente | null = null;
  prestamoSeleccionadoParaAccion: Prestamo | null = null;
  modoModalPrestamo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER' = 'SOLICITAR';

  constructor() {
    this.usuario$ = this.authService.usuarioActual();
  }

  ngOnInit(): void {
    this.calcularSaludo();
    this.cargarTelemetriaVentanilla();
  }

  // Atajo dedicado Ctrl + B para el Buscador Documental + OCR (Ctrl + K queda libre para la Paleta Global)
  @HostListener('window:keydown.control.b', ['$event'])
  onControlB(event: Event): void {
    event.preventDefault();
    this.abrirModalBuscador();
  }

  get porcentajeMeta60k(): number {
    return Math.min(100, (this.totalExpedientesActivos / 60000) * 100);
  }

  get anchoBarraMeta60k(): number {
    if (this.totalExpedientesActivos <= 0) return 0;
    return Math.max(2, this.porcentajeMeta60k);
  }

  get prestamosFiltradosDashboard(): Prestamo[] {
    if (this.filtroTablaPrestamos === 'SOLICITADO') {
      return this.misPrestamosActivos.filter(
        (p) =>
          p.estatusPrestamo?.idEstatusPrestamo === 1 ||
          p.estatusPrestamo?.nombre === 'SOLICITADO',
      );
    }
    if (this.filtroTablaPrestamos === 'EN_CUSTODIA') {
      return this.misPrestamosActivos.filter(
        (p) =>
          p.estatusPrestamo?.idEstatusPrestamo === 4 ||
          p.estatusPrestamo?.nombre === 'EN CUSTODIA',
      );
    }
    return this.misPrestamosActivos;
  }

  cambiarFiltroTabla(nuevo: FiltroPrestamoDashboard): void {
    if (this.filtroTablaPrestamos === nuevo) return;
    this.animandoTabla = true;
    this.filtroTablaPrestamos = nuevo;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.animandoTabla = false;
      this.cdr.detectChanges();
    }, 260);
  }

  private calcularSaludo(): void {
    const hora = this.today.getHours();
    if (hora >= 5 && hora < 12) {
      this.saludoDelDia = 'Buenos días';
    } else if (hora >= 12 && hora < 19) {
      this.saludoDelDia = 'Buenas tardes';
    } else {
      this.saludoDelDia = 'Buenas noches';
    }
  }

  cargarTelemetriaVentanilla(): void {
    this.cargandoDatos = true;
    this.cdr.detectChanges();

    this.expedienteService.obtenerEstadisticasDemograficas().subscribe({
      next: (stats: EstadisticasDemograficas) => {
        this.totalExpedientesActivos = stats?.resumenGlobal?.totalExpedientesActivos || 0;
        const top = stats?.demografia?.porCarrera?.[0];
        this.carreraLider = top ? `${top.carrera} (${top.total})` : 'Sin registros aún';
        this.cdr.detectChanges();
      },
      error: () => {
        this.carreraLider = 'Acervo en inicialización';
        this.cdr.detectChanges();
      },
    });

    this.prestamoService.obtenerMisPrestamosActivos().subscribe({
      next: (prestamos: Prestamo[]) => {
        this.misPrestamosActivos = prestamos || [];
        this.prestamosPendientesOtpCount = this.misPrestamosActivos.filter(
          (p) =>
            p.estatusPrestamo?.idEstatusPrestamo === 1 ||
            p.estatusPrestamo?.nombre === 'SOLICITADO',
        ).length;
        this.prestamosEnCustodiaCount = this.misPrestamosActivos.filter(
          (p) =>
            p.estatusPrestamo?.idEstatusPrestamo === 4 ||
            p.estatusPrestamo?.nombre === 'EN CUSTODIA',
        ).length;
        this.cargandoDatos = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.misPrestamosActivos = [];
        this.cargandoDatos = false;
        this.cdr.detectChanges();
      },
    });
  }

  // ==========================================
  // 1. CONTROL DE MODALES OPERATIVOS
  // ==========================================
  abrirModalNuevo(): void {
    this.isModalNuevoOpen = true;
  }

  cerrarModalNuevo(): void {
    this.isModalNuevoOpen = false;
  }

  alCrearExpedienteExitoso(): void {
    this.cargarTelemetriaVentanilla();
  }

  abrirModalBuscador(): void {
    this.isModalBuscadorOpen = true;
  }

  cerrarModalBuscador(): void {
    this.isModalBuscadorOpen = false;
    this.cargarTelemetriaVentanilla();
  }

  abrirModalSolicitarPrestamo(expediente?: Expediente): void {
    this.expedienteSeleccionado = expediente || null;
    this.prestamoSeleccionadoParaAccion = null;
    this.modoModalPrestamo = 'SOLICITAR';
    this.mostrarModalPrestamo = true;
  }

  abrirModalConfirmarOtp(prestamo?: Prestamo): void {
    this.prestamoSeleccionadoParaAccion = prestamo || null;
    this.expedienteSeleccionado = prestamo?.expediente || null;
    this.modoModalPrestamo = 'ENTREGAR_OTP';
    this.mostrarModalPrestamo = true;
  }

  abrirModalDevolverFisico(prestamo?: Prestamo): void {
    this.prestamoSeleccionadoParaAccion = prestamo || null;
    this.expedienteSeleccionado = prestamo?.expediente || null;
    this.modoModalPrestamo = 'DEVOLVER';
    this.mostrarModalPrestamo = true;
  }

  cerrarModalPrestamo(): void {
    this.mostrarModalPrestamo = false;
    this.expedienteSeleccionado = null;
    this.prestamoSeleccionadoParaAccion = null;
  }

  manejarPrestamoExitoso(): void {
    this.cargarTelemetriaVentanilla();
  }

  irADigitalizacion(): void {
    this.router.navigate(['/ventanilla/digitalizacion']);
  }

  irAExpedientes(): void {
    this.router.navigate(['/ventanilla/expedientes']);
  }

  // ==========================================
  // 2. LÓGICA DE INTELIGENCIA Y SLA
  // ==========================================
  calcularTiempoRestanteSla(prestamo: Prestamo): string {
    if (prestamo.estatusPrestamo?.idEstatusPrestamo === 1 && prestamo.otpExpiracion) {
      const expira = new Date(prestamo.otpExpiracion).getTime();
      const faltanHoras = Math.floor((expira - Date.now()) / (1000 * 60 * 60));
      if (faltanHoras < 0) return 'Expirado';
      return `Expira en ${faltanHoras}h`;
    }
    if (prestamo.estatusPrestamo?.idEstatusPrestamo === 4 && prestamo.fechaSalida) {
      const salida = new Date(prestamo.fechaSalida).getTime();
      const horasFuera = Math.floor((Date.now() - salida) / (1000 * 60 * 60));
      return `Afuera: ${horasFuera}h`;
    }
    return '--';
  }

  esSlaCritico(prestamo: Prestamo): boolean {
    if (prestamo.estatusPrestamo?.idEstatusPrestamo === 1 && prestamo.otpExpiracion) {
      const expira = new Date(prestamo.otpExpiracion).getTime();
      const faltanHoras = (expira - Date.now()) / (1000 * 60 * 60);
      return faltanHoras < 4;
    }
    if (prestamo.estatusPrestamo?.idEstatusPrestamo === 4 && prestamo.fechaSalida) {
      const salida = new Date(prestamo.fechaSalida).getTime();
      const horasFuera = (Date.now() - salida) / (1000 * 60 * 60);
      return horasFuera > 48;
    }
    return false;
  }

  calcularOtpsPorVencer(): number {
    return this.misPrestamosActivos.filter(
      (p) => this.esSlaCritico(p) && p.estatusPrestamo?.idEstatusPrestamo === 1,
    ).length;
  }

  calcularCarpetasRetenidas(): number {
    return this.misPrestamosActivos.filter(
      (p) => this.esSlaCritico(p) && p.estatusPrestamo?.idEstatusPrestamo === 4,
    ).length;
  }
}