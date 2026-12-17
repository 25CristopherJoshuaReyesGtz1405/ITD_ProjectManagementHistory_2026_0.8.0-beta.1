import {
  Component,
  inject,
  OnInit,
  OnDestroy,
  HostListener,
  EventEmitter,
  Output,
  ChangeDetectorRef
} from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule, DatePipe } from '@angular/common';
import { Subscription } from 'rxjs';

import { PerfilUsuarioDTO, Expediente } from '../../../../ModelosActivos/ModelosAplicacion.model';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { TemaService } from '../../../../ServiciosActivos/tema.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import {
  AlertasCampanaService,
  AlertaCampanaItem
} from '../../../../ServiciosActivos/alerta-campana.service';
import { ModalPrestarFisico } from '../../../ModuloVentanilla/ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { PaseoNavidenoTopbar } from '../../../ModuloComponentesActivos/paseo-navideno-topbar/paseo-navideno-topbar';
import { PreferenciasUxService } from '../../../../ServiciosActivos/preferencias-ux.service';
import { FormsModule } from '@angular/forms';
import { TutorialInteractivoService } from '../../../../ServiciosActivos/tutorial-interactivo.service';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

@Component({
  selector: 'app-panel-superior-titulacion',
  standalone: true,
  imports: [CommonModule, ModalPrestarFisico, FormsModule, PaseoNavidenoTopbar],
  templateUrl: './panel-superior-titulacion.html',
  styleUrls: ['./panel-superior-titulacion.scss'],
  providers: [DatePipe]
})
export class PanelSuperiorTitulacion implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  public temaService = inject(TemaService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private toastService = inject(NotificacionesService);
  public alertasService = inject(AlertasCampanaService);

  public tutorialService = inject(TutorialInteractivoService);

  // Variable para el control de las preferencia UX
  public uxPrefs = inject(PreferenciasUxService);

  usuario$: PerfilUsuarioDTO | null;
  isProfileMenuOpen: boolean = false;
  isNotificationMenuOpen: boolean = false;

  terminoBusquedaRapida: string = '';

  // Lista reactiva de alertas en la campana
  alertasNoLeidas: AlertaCampanaItem[] = [];
  filtroCampana: 'TODAS' | 'NO_REPUDIO' = 'TODAS';
  private alertasSub?: Subscription;

  // Modal de Firma de No Repudio OTP directo desde la barra superior
  mostrarModalValidarOtpAdmin: boolean = false;
  prestamoParaFirmarOtp: any = null;
  expedienteParaFirmarOtp: Expediente | null = null;

  @Output() toggleSidebar = new EventEmitter<void>();

  constructor() {
    this.usuario$ = this.authService.usuarioActual();
  }

  ngOnInit(): void {
    this.alertasSub = this.alertasService.alertasActivas$.subscribe(lista => {
      this.alertasNoLeidas = lista;
      this.cdr.detectChanges();
    });
  }

  ejecutarBusquedaGlobalTopbar(): void {
    const q = this.terminoBusquedaRapida.trim();
    if (!q) return;
    this.router.navigate(['/titulacion/expedientes'], { queryParams: { q } });
  }

  ngOnDestroy(): void {
    this.alertasSub?.unsubscribe();
  }

  onToggleSidebar(): void {
    this.toggleSidebar.emit();
  }

  toggleNotificationMenu(event: Event): void {
    event.stopPropagation();
    this.isProfileMenuOpen = false;
    this.isNotificationMenuOpen = !this.isNotificationMenuOpen;
    if (this.isNotificationMenuOpen) {
      this.alertasService.refrescarAhora();
    }
    this.cdr.detectChanges();
  }

  toggleProfileMenu(event: Event): void {
    event.stopPropagation();
    this.isNotificationMenuOpen = false;
    this.isProfileMenuOpen = !this.isProfileMenuOpen;
    this.cdr.detectChanges();
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.isProfileMenuOpen || this.isNotificationMenuOpen) {
      this.isProfileMenuOpen = false;
      this.isNotificationMenuOpen = false;
      this.cdr.detectChanges();
    }
  }

  get alertasFiltradasVista(): AlertaCampanaItem[] {
    if (this.filtroCampana === 'NO_REPUDIO') {
      return this.alertasNoLeidas.filter(a => a.esNoRepudioOtp);
    }
    return this.alertasNoLeidas;
  }

  get totalAlertasNoRepudio(): number {
    return this.alertasNoLeidas.filter(a => a.esNoRepudioOtp).length;
  }

  /**
   * Acción Principal de No Repudio:
   * 1. Si la notificación trae el código OTP, lo copia automáticamente al portapapeles.
   * 2. Abre el ModalPrestarFisico directamente en las 6 casillas de validación (ENTREGAR_OTP).
   * 3. Marca la notificación como leída al confirmar.
   */
  firmarRecepcionConOtp(alerta: AlertaCampanaItem, event: Event): void {
    event.stopPropagation();

    if (alerta.otpExtraido) {
      void copiarTextoCompatibleHttp(alerta.otpExtraido);
      this.toastService.mostrar(
        'exito',
        'Código OTP Copiado para Firma',
        `Se copió el código ${alerta.otpExtraido}. Pégalo (Ctrl + V) en las 6 casillas para aceptar la custodia.`
      );
    }

    const folio = alerta.folioExtraido || '';
    const numControl = alerta.matriculaExtraida || 'S/N';

    this.prestamoParaFirmarOtp = folio ? { folio, numControl } : null;
    this.expedienteParaFirmarOtp = folio
      ? ({
          idExpediente: '',
          numControl,
          carrera: 'Asignación por Administración',
          persona: { idPersona: '', curp: '', nombre: 'Custodia Asignada', primerApellido: '', genero: 'M' }
        } as Expediente)
      : null;

    this.isNotificationMenuOpen = false;
    this.mostrarModalValidarOtpAdmin = true;
    this.cdr.detectChanges();

    // Si tiene ID real de PostgreSQL, la marcamos como leída
    if (alerta.idNotificacion && !alerta.idNotificacion.startsWith('LOCAL-')) {
      this.alertasService.marcarAlertaComoLeida(alerta.idNotificacion).subscribe();
    }
  }

  descartarAlerta(alerta: AlertaCampanaItem, event: Event): void {
    event.stopPropagation();
    this.alertasService.marcarAlertaComoLeida(alerta.idNotificacion).subscribe(() => {
      this.toastService.mostrar('info', 'Alerta Archivada', 'La notificación fue marcada como leída.');
    });
  }

  alCompletarFirmaNoRepudio(): void {
    this.mostrarModalValidarOtpAdmin = false;
    this.alertasService.refrescarAhora();
    this.cdr.detectChanges();
  }

  async logout(): Promise<void> {
    try {
      await this.authService.cerrarSesion();
      this.isProfileMenuOpen = false;
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  }
}