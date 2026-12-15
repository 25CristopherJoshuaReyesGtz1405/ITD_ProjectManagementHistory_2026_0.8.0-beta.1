import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  HostListener
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { EventoForenseGlobalItem } from '../../../../ServiciosActivos/admin-gobernanza.service';

export interface FilaComparativaForense {
  campo: string;
  valorAnterior: string;
  valorNuevo: string;
  fueModificado: boolean;
}

@Component({
  selector: 'app-modal-inspector-forense-diff',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './modal-inspector-forense-diff.html',
  styleUrl: './modal-inspector-forense-diff.scss',
  providers: [DatePipe]
})
export class ModalInspectorForenseDiff implements OnChanges {
  @Input() isOpen: boolean = false;
  @Input() evento: EventoForenseGlobalItem | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() abrirVisor360 = new EventEmitter<string>();

  public filasComparativas: FilaComparativaForense[] = [];
  public metadatosResumen: { etiqueta: string; valor: string }[] = [];

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen) {
      this.close.emit();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['isOpen'] || changes['evento']) && this.isOpen && this.evento) {
      this.procesarEstructuraForense(this.evento);
    }
  }

  private procesarEstructuraForense(ev: EventoForenseGlobalItem): void {
    this.filasComparativas = [];
    this.metadatosResumen = [];

    const detalles: any = ev.detallesCambio || {};

    // 1. Si el evento contiene bloques "antes" y "despues" (Event Sourcing)
    if (detalles.antes || detalles.despues) {
      const antesObj = detalles.antes || {};
      const despuesObj = detalles.despues || {};
      const llaves = new Set([
        ...Object.keys(antesObj),
        ...Object.keys(despuesObj)
      ]);

      for (const llave of llaves) {
        const valAnt = this.formatearValorLegible(antesObj[llave]);
        const valDesp = this.formatearValorLegible(despuesObj[llave]);
        this.filasComparativas.push({
          campo: this.humanizarNombreCampo(llave),
          valorAnterior: valAnt,
          valorNuevo: valDesp,
          fueModificado: valAnt !== valDesp
        });
      }
    }

    // 2. Extraemos metadatos complementarios (Folios, Justificaciones, Conteos)
    for (const [k, v] of Object.entries(detalles)) {
      if (k === 'antes' || k === 'despues' || k === 'detalleAnomalias') continue;
      this.metadatosResumen.push({
        etiqueta: this.humanizarNombreCampo(k),
        valor: this.formatearValorLegible(v)
      });
    }
  }

  private humanizarNombreCampo(llave: string): string {
    return llave
      .replace(/([A-Z])/g, ' $1')
      .replace(/_/g, ' ')
      .trim()
      .toUpperCase();
  }

  private formatearValorLegible(valor: any): string {
    if (valor === null || valor === undefined || valor === '') return '—';
    if (typeof valor === 'boolean') return valor ? 'SÍ (ACREDITADO)' : 'NO';
    if (Array.isArray(valor)) return `${valor.length} elemento(s)`;
    if (typeof valor === 'object') {
      return Object.entries(valor)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' • ');
    }
    return String(valor);
  }

  solicitarAperturaVisor360(): void {
    if (this.evento?.numControl && this.evento.numControl !== 'GLOBAL') {
      this.abrirVisor360.emit(this.evento.numControl);
      this.close.emit();
    }
  }
}