import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  HostListener,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  AdminGobernanzaService,
  OperadorInstitucionalItem,
  PrestamoGlobalAdminItem
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import {
  TramiteTitulacionItem,
  EstadoTitulacionFSM
} from '../../../../ServiciosActivos/titulacion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';

@Component({
  selector: 'app-modal-arbitraje-ejecutivo-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-arbitraje-ejecutivo-admin.html',
  styleUrl: './modal-arbitraje-ejecutivo-admin.scss'
})
export class ModalArbitrajeEjecutivoAdmin implements OnChanges {
  @Input() isOpen: boolean = false;
  @Input() modoArbitraje: 'OVERRIDE_FSM' | 'RELEVO_PRESTAMO' | 'LIBERAR_RENAPO' = 'OVERRIDE_FSM';
  @Input() tramiteSeleccionado: TramiteTitulacionItem | null = null;
  @Input() prestamoSeleccionado: PrestamoGlobalAdminItem | null = null;
  @Input() listaTramitesActivos: TramiteTitulacionItem[] = [];
  @Input() operadoresDisponibles: OperadorInstitucionalItem[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() arbitrajeCompletado = new EventEmitter<void>();

  private adminService = inject(AdminGobernanzaService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public ejecutando: boolean = false;

  public formArbitraje = {
    estadoDestinoFsm: EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA,
    folioOficioAutorizacion: `JEF-SE-ITD-${new Date().getFullYear()}-001`,
    justificacionLegal: '',
    accionRelevoPrestamo: 'DEVOLVER_BOVEDA' as 'DEVOLVER_BOVEDA' | 'TRANSFERIR_OPERADOR',
    idNuevoUsuarioCustodio: '',
    numControlRenapoSeleccionado: ''
  };

  public readonly estadosFsmCatalogo = [
    { codigo: EstadoTitulacionFSM.PASO_1_REGISTRO, etiqueta: 'Paso 1: Registro Inicial (12.5%)' },
    { codigo: EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS, etiqueta: 'Paso 2: Fiscalización Documental 10/10 (25%)' },
    { codigo: EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN, etiqueta: 'Paso 3: Liberación y Aranceles (37.5%)' },
    { codigo: EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA, etiqueta: 'Paso 4: Constancia No Inconveniencia 006-02 (50%)' },
    { codigo: EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO, etiqueta: 'Paso 5: Sínodo Programado 006-03 (62.5%)' },
    { codigo: EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA, etiqueta: 'Paso 6: Quórum Sinodal 3/3 SHA-256 (75%)' },
    { codigo: EstadoTitulacionFSM.PASO_8_TRAMITE_SEP, etiqueta: 'Paso 7: Validación RPA Cédula SEP (87.5%)' },
    { codigo: EstadoTitulacionFSM.FINALIZADO_ENTREGADO, etiqueta: 'Paso 8: Título Entregado e Inmutable (100%)' }
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      this.ejecutando = false;
      if (this.tramiteSeleccionado) {
        this.formArbitraje.estadoDestinoFsm =
          this.tramiteSeleccionado.estatusActual as EstadoTitulacionFSM;
        this.formArbitraje.numControlRenapoSeleccionado =
          this.tramiteSeleccionado.expediente?.numControl || '';
      } else if (this.listaTramitesActivos.length > 0) {
        this.formArbitraje.numControlRenapoSeleccionado =
          this.listaTramitesActivos[0].expediente?.numControl || '';
      }

      if (this.modoArbitraje === 'RELEVO_PRESTAMO') {
        this.formArbitraje.justificacionLegal =
          'Liberación momentánea de carpeta física autorizada por Jefatura para atención en Ventanilla.';
      } else if (this.modoArbitraje === 'LIBERAR_RENAPO') {
        this.formArbitraje.justificacionLegal =
          'Autorización de Jefatura para segunda validación oficial de CURP en RENAPO.';
      } else {
        this.formArbitraje.justificacionLegal = '';
      }
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen && !this.ejecutando) {
      this.close.emit();
    }
  }

  obtenerNombrePersona(p: any): string {
    if (!p) return 'Sustentante Registrado';
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Sustentante Registrado'
    );
  }

  ejecutarIntervencion(): void {
    if (this.ejecutando) return;

    if (this.modoArbitraje === 'LIBERAR_RENAPO') {
      const mat = this.formArbitraje.numControlRenapoSeleccionado.trim().toUpperCase();
      if (!mat) return;
      this.ejecutando = true;
      this.cdr.detectChanges();

      this.adminService.liberarCandadoDiarioRenapo(mat).subscribe({
        next: res => {
          this.ejecutando = false;
          this.notificaciones.mostrar('exito', 'Candado FinOps Liberado', res.mensaje);
          this.arbitrajeCompletado.emit();
          this.close.emit();
        },
        error: err => {
          this.ejecutando = false;
          this.notificaciones.mostrar(
            'error',
            'No se pudo liberar',
            err?.error?.message || 'Verifica que el trámite esté activo.'
          );
          this.cdr.detectChanges();
        }
      });
      return;
    }

    if (!this.formArbitraje.justificacionLegal.trim()) {
      this.notificaciones.mostrar(
        'info',
        'Justificación Requerida',
        'Captura el motivo normativo para registrarlo en la bitácora forense.'
      );
      return;
    }

    this.ejecutando = true;
    this.cdr.detectChanges();

    if (this.modoArbitraje === 'OVERRIDE_FSM' && this.tramiteSeleccionado) {
      this.adminService
        .forzarTransicionFsmTitulacion(this.tramiteSeleccionado.idTramite, {
          estadoDestino: this.formArbitraje.estadoDestinoFsm,
          justificacionLegal: this.formArbitraje.justificacionLegal.trim(),
          folioOficioAutorizacion: this.formArbitraje.folioOficioAutorizacion.trim()
        })
        .subscribe({
          next: res => {
            this.ejecutando = false;
            this.notificaciones.mostrar('exito', 'Arbitraje FSM Aplicado', res.mensaje);
            this.arbitrajeCompletado.emit();
            this.close.emit();
          },
          error: err => {
            this.ejecutando = false;
            this.notificaciones.mostrar(
              'error',
              'Error en Arbitraje',
              err?.error?.message || 'No fue posible actualizar la fase.'
            );
            this.cdr.detectChanges();
          }
        });
      return;
    }

    if (this.modoArbitraje === 'RELEVO_PRESTAMO' && this.prestamoSeleccionado) {
      this.adminService
        .ejecutarRelevoCustodiaForzosa(this.prestamoSeleccionado.folio, {
          tipoAccion: this.formArbitraje.accionRelevoPrestamo,
          motivoForense: this.formArbitraje.justificacionLegal.trim(),
          idEstadoConservacionRetorno: 1,
          idNuevoUsuarioCustodio:
            this.formArbitraje.accionRelevoPrestamo === 'TRANSFERIR_OPERADOR'
              ? this.formArbitraje.idNuevoUsuarioCustodio
              : undefined
        })
        .subscribe({
          next: res => {
            this.ejecutando = false;
            this.notificaciones.mostrar('exito', 'Custodia Liberada / Relevada', res.mensaje);
            this.arbitrajeCompletado.emit();
            this.close.emit();
          },
          error: err => {
            this.ejecutando = false;
            this.notificaciones.mostrar(
              'error',
              'Error en Relevo',
              err?.error?.message || 'No se pudo procesar el relevo.'
            );
            this.cdr.detectChanges();
          }
        });
    }
  }
}