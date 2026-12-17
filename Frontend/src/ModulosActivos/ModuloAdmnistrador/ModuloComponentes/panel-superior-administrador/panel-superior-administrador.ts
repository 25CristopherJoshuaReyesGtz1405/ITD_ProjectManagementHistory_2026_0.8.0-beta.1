import {
  Component,
  inject,
  OnInit,
  OnDestroy,
  HostListener,
  EventEmitter,
  Output,
  ViewChild,
  ElementRef,
  ChangeDetectorRef
} from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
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
import { PanelSaludInfraestructuraAdmin } from '../../ModulosActivos/panel-salud-infraestructura-admin/panel-salud-infraestructura-admin';
import { PreferenciasUxService } from '../../../../ServiciosActivos/preferencias-ux.service';

import { PaseoNavidenoTopbar } from '../../../ModuloComponentesActivos/paseo-navideno-topbar/paseo-navideno-topbar';
import { TutorialInteractivoService } from '../../../../ServiciosActivos/tutorial-interactivo.service';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

@Component({
  selector: 'app-panel-superior-administrador',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ModalPrestarFisico, PaseoNavidenoTopbar],
  templateUrl: './panel-superior-administrador.html',
  styleUrls: ['./panel-superior-administrador.scss'],
  providers: [DatePipe]
})
export class PanelSuperiorAdministrador implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  public temaService = inject(TemaService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private toastService = inject(NotificacionesService);
  public alertasService = inject(AlertasCampanaService);

  public tutorialService = inject(TutorialInteractivoService);

  @ViewChild('inputBuscadorGlobal') inputBuscadorGlobal?: ElementRef<HTMLInputElement>;
  @Output() toggleSidebar = new EventEmitter<void>();

  public usuario$: PerfilUsuarioDTO | null;
  public isProfileMenuOpen: boolean = false;
  public isNotificationMenuOpen: boolean = false;
  public terminoBusquedaRapida: string = '';

  public mostrarPanelSalud: boolean = false;

  // Lista reactiva de alertas en la campana con animación de salida
  public alertasNoLeidas: AlertaCampanaItem[] = [];
  public alertasDescartandoSet = new Set<string>();
  public filtroCampana: 'TODAS' | 'NO_REPUDIO' = 'TODAS';
  private alertasSub?: Subscription;

  // Modal de Firma de No Repudio OTP directo desde la barra superior
  public mostrarModalValidarOtpAdmin: boolean = false;
  public prestamoParaFirmarOtp: any = null;
  public expedienteParaFirmarOtp: Expediente | null = null;

  //  * Variable para el control para las preferencia UX
  public uxPrefs = inject(PreferenciasUxService);

  constructor() {
    this.usuario$ = this.authService.usuarioActual();
  }

  ngOnInit(): void {
    this.alertasSub = this.alertasService.alertasActivas$.subscribe(lista => {
      this.alertasNoLeidas = lista || [];
      this.cdr.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.alertasSub?.unsubscribe();
  }


  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.isProfileMenuOpen || this.isNotificationMenuOpen) {
      this.isProfileMenuOpen = false;
      this.isNotificationMenuOpen = false;
      this.cdr.detectChanges();
    }
  }

  onToggleSidebar(): void {
    this.toggleSidebar.emit();
  }

  ejecutarBusquedaGlobalTopbar(): void {
    const q = this.terminoBusquedaRapida.trim();
    if (!q) return;
    this.router.navigate(['/admin/expedientes'], { queryParams: { q } });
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
   * Acción Principal de No Repudio o Navegación Inteligente desde la Alerta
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
          persona: {
            idPersona: '',
            curp: '',
            nombre: 'Custodia Asignada',
            primerApellido: '',
            genero: 'M'
          }
        } as Expediente)
      : null;

    this.isNotificationMenuOpen = false;
    this.mostrarModalValidarOtpAdmin = true;
    this.cdr.detectChanges();

    if (alerta.idNotificacion && !alerta.idNotificacion.startsWith('LOCAL-')) {
      this.alertasService.marcarAlertaComoLeida(alerta.idNotificacion).subscribe();
    }
  }

  abrirContextoDeAlerta(alerta: AlertaCampanaItem, event: Event): void {
    event.stopPropagation();
    if (alerta.esNoRepudioOtp) {
      this.firmarRecepcionConOtp(alerta, event);
      return;
    }

    this.descartarAlerta(alerta, event);
    this.isNotificationMenuOpen = false;

    const tituloUpper = alerta.titulo.toUpperCase();
    if (tituloUpper.includes('TICKET') || tituloUpper.includes('SOPORTE')) {
      this.router.navigate(['/admin/torre-soporte-finops']);
      return;
    }
    this.router.navigate(['/admin/dashboard']);
  }

  descartarAlerta(alerta: AlertaCampanaItem, event: Event): void {
    event.stopPropagation();
    this.alertasDescartandoSet.add(alerta.idNotificacion);
    this.cdr.detectChanges();

    setTimeout(() => {
      this.alertasDescartandoSet.delete(alerta.idNotificacion);
      this.alertasService.marcarAlertaComoLeida(alerta.idNotificacion).subscribe(() => {
        this.toastService.mostrar(
          'info',
          'Alerta Archivada',
          'La notificación fue marcada como leída.'
        );
        this.cdr.detectChanges();
      });
    }, 240);
  }

  limpiarTodasLasAlertas(event: Event): void {
    event.stopPropagation();
    for (const alerta of this.alertasNoLeidas) {
      this.alertasService.marcarAlertaComoLeida(alerta.idNotificacion).subscribe();
    }
    this.toastService.mostrar('exito', 'Bandeja Limpia', 'Todas las alertas fueron marcadas como leídas.');
    this.cdr.detectChanges();
  }

  alCompletarFirmaNoRepudio(): void {
    this.mostrarModalValidarOtpAdmin = false;
    this.alertasService.refrescarAhora();
    this.cdr.detectChanges();
  }

  cambiarVistaModulo(ruta: string): void {
    this.isProfileMenuOpen = false;
    this.router.navigate([ruta]);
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