import { Component, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  NotificacionesService,
  ModalConfirmacion
} from './../../../ServiciosActivos/notificaciones.service';
import { Observable } from 'rxjs';

@Component({
  selector: 'app-notificaciones-shared',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './notificaciones-shared.html',
  styleUrl: './notificaciones-shared.scss'
})
export class NotificacionesShared {
  servicio = inject(NotificacionesService);

  lista = this.servicio.notificaciones;
  modalState$: Observable<ModalConfirmacion | null> = this.servicio.modalState$;
  loadingState$ = this.servicio.loadingState$;

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.onCancel();
  }

  onConfirm(modal: ModalConfirmacion): void {
    if (modal.accion) {
      modal.accion();
    }
    this.servicio.cerrarConfirmacion();
  }

  onCancel(): void {
    this.servicio.cerrarConfirmacion();
  }
}