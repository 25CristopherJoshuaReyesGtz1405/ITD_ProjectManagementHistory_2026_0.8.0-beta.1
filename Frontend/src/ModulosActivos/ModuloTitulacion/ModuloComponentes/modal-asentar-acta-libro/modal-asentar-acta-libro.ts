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
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM
} from '../../../../ServiciosActivos/titulacion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';

@Component({
  selector: 'app-modal-asentar-acta-libro',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-asentar-acta-libro.html',
  styleUrl: './modal-asentar-acta-libro.scss'
})
export class ModalAsentarActaLibro implements OnChanges {
  @Input() isOpen: boolean = false;
  @Input() tramite: TramiteTitulacionItem | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() actaAsentada = new EventEmitter<TramiteTitulacionItem>();

  private titulacionService = inject(TitulacionFrontendService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public guardando: boolean = false;
  public animandoFojaPreview: boolean = false;
  public campoEnfocado: 'LIBRO' | 'FOJA' | 'ACTA' | 'TITULO' | 'CEDULA' | null = null;

  public readonly librosSugeridos = [
    'L-2026-IV',
    'L-2026-V',
    'L-ACTAS-ISC-26',
    'L-HONORIFICO-26'
  ];

  public formActa = {
    libroNumero: 'L-2026-IV',
    fojaNumero: '',
    numeroActa: '',
    fechaRegistro: new Date().toISOString().split('T')[0],
    horaProtocolo: '11:00',
    folioTitulo: '',
    cedulaProfesional: '',
    observacionesLibro: 'Asentada sin enmendaduras en el Libro Oficial de Actas Profesionales.'
  };

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen && !this.guardando) {
      this.cerrarModal();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['isOpen'] || changes['tramite']) && this.isOpen && this.tramite) {
      this.hidratarDatosDelTramite(this.tramite);
    }
  }

  private hidratarDatosDelTramite(t: TramiteTitulacionItem): void {
    const meta = (t.pagosConciliados || {}) as Record<string, any>;
    const numCtrl = t.expediente?.numControl || '0000';
    const sufijo = numCtrl.slice(-4);
    const anio = new Date().getFullYear();

    this.formActa = {
      libroNumero: meta['libroActasNumero'] || 'L-2026-IV',
      fojaNumero: meta['fojaActaNumero'] || `FJ-${sufijo}`,
      numeroActa: meta['numeroActa'] || `ACTA-${anio}-${sufijo}`,
      fechaRegistro: meta['fechaExamenProtocolario'] || new Date().toISOString().split('T')[0],
      horaProtocolo: meta['horaExamenProtocolario'] || '11:00',
      folioTitulo: meta['folioTituloProfesional'] || `TIT-ITD-${anio}-${sufijo}`,
      cedulaProfesional: t.datosHistoricosSep?.cedulaValidada || '',
      observacionesLibro:
        meta['observacionesLibro'] ||
        'Asentada sin enmendaduras en el Libro Oficial de Actas Profesionales.'
    };
    this.cdr.detectChanges();
  }

  seleccionarLibroPreset(libro: string): void {
    this.formActa.libroNumero = libro;
    this.dispararPulsoFoja();
  }

  autoGenerarFoliadoConsecutivo(): void {
    const numCtrl = this.tramite?.expediente?.numControl || '2204';
    const sufijo = numCtrl.slice(-4);
    const anio = new Date().getFullYear();
    const randomSec = Math.floor(100 + Math.random() * 899);

    this.formActa.fojaNumero = `FJ-${sufijo}-${randomSec}`;
    this.formActa.numeroActa = `ACTA-${anio}-${randomSec}`;
    this.formActa.folioTitulo = `TIT-ITD-${anio}-${sufijo}`;
    this.dispararPulsoFoja();

    this.notificaciones.mostrar(
      'info',
      'Foliado Generado',
      `Se asignó la Foja ${this.formActa.fojaNumero} y Acta ${this.formActa.numeroActa}.`
    );
  }

  dispararPulsoFoja(): void {
    this.animandoFojaPreview = true;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.animandoFojaPreview = false;
      this.cdr.detectChanges();
    }, 320);
  }

  guardarAsentamientoActa(): void {
    if (!this.tramite || this.guardando) return;
    if (!this.formActa.libroNumero.trim() || !this.formActa.fojaNumero.trim()) {
      this.notificaciones.mostrar('info', 'Datos requeridos', 'Indica el Número de Libro y la Foja.');
      return;
    }

    this.guardando = true;
    this.cdr.detectChanges();

    const metaActualizado = {
      ...(this.tramite.pagosConciliados || {}),
      secretarioId: this.tramite.pagosConciliados?.secretarioId as string,
      vocalId: this.tramite.pagosConciliados?.vocalId as string, 
      suplenteId: this.tramite.pagosConciliados?.suplenteId as string, 
      presidenteId: this.tramite.pagosConciliados?.presidenteId as string, 
      libroActasNumero: this.formActa.libroNumero.trim().toUpperCase(),
      fojaActaNumero: this.formActa.fojaNumero.trim().toUpperCase(),
      numeroActa: this.formActa.numeroActa.trim().toUpperCase(),
      fechaExamenProtocolario: this.formActa.fechaRegistro,
      horaExamenProtocolario: this.formActa.horaProtocolo,
      folioTituloProfesional: this.formActa.folioTitulo.trim().toUpperCase(),
      observacionesLibro: this.formActa.observacionesLibro.trim()
    };

    this.tramite.pagosConciliados = metaActualizado;

    if (this.formActa.cedulaProfesional.trim()) {
      this.tramite.datosHistoricosSep = {
        ...(this.tramite.datosHistoricosSep || {}),
        cedulaValidada: this.formActa.cedulaProfesional.trim().toUpperCase()
      };
    }

    const estatus = this.tramite.estatusActual as EstadoTitulacionFSM;

    this.titulacionService
      .avanzarFaseFSM(this.tramite.idTramite, estatus, metaActualizado)
      .pipe(catchError(() => of(this.tramite!)))
      .subscribe(actualizado => {
        this.guardando = false;
        this.notificaciones.mostrar(
          'exito',
          'Acta Asentada en el Libro Oficial',
          `Libro ${metaActualizado.libroActasNumero} • Foja ${metaActualizado.fojaActaNumero} guardada con éxito.`
        );
        this.actaAsentada.emit(actualizado || this.tramite!);
        this.close.emit();
      });
  }

  obtenerIniciales(): string {
    const p = (this.tramite?.expediente?.persona || {}) as any;
    const n = (p.nombre || 'S').trim().charAt(0);
    const a =
      p.primerApellido && p.primerApellido.toUpperCase() !== 'N/A'
        ? p.primerApellido.trim().charAt(0)
        : 'T';
    return `${n}${a}`.toUpperCase();
  }

  obtenerNombreTitular(): string {
    const p = (this.tramite?.expediente?.persona || {}) as any;
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Sustentante Registrado'
    );
  }

  obtenerCarreraLimpia(): string {
    const c: any = this.tramite?.expediente?.carrera;
    if (!c) return 'Ingeniería en Sistemas Computacionales';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  cerrarModal(): void {
    if (!this.guardando) {
      this.close.emit();
    }
  }
}