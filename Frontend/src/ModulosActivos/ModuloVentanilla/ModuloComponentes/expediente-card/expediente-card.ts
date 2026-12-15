import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Expediente } from '../../../../ModelosActivos/ModelosAplicacion.model';

export type EstadoVisualExpediente = 'COMPLETADO' | 'FASE_1_HISTORICO' | 'BAJA_DEFINITIVA';

@Component({
  selector: 'app-expediente-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './expediente-card.html',
  styleUrl: './expediente-card.scss',
})
export class ExpedienteCard {
  @Input({ required: true }) expediente!: Expediente;

  get nombreCompleto(): string {
    const p = this.expediente?.persona;
    if (!p) return 'Titular en Registro';
    return `${p.nombre || ''}`.trim();
  }

  get apellidosCompletos(): string {
    const p = this.expediente?.persona;
    if (!p) return '';
    return [p?.primerApellido, p?.segundoApellido]
      .map((v) => (v || '').trim())
      .filter((v) => v && v.toUpperCase() !== 'N/A')
      .join(' ');
  }

  get iniciales(): string {
    const n = this.nombreCompleto.charAt(0) || 'E';
    const a = this.apellidosCompletos.charAt(0) || 'X';
    return `${n}${a}`.toUpperCase();
  }

  get esBajaDefinitiva(): boolean {
    const est = this.expediente?.estatus;
    const texto = typeof est === 'object' ? est?.nombre : est;
    return String(texto || '').toUpperCase().includes('BAJA');
  }

  get esCurpProvisionalOHistorico(): boolean {
    const persona: any = this.expediente?.persona;
    const curp = (persona?.curp || '').trim().toUpperCase();
    if (!curp) return true;
    if (persona?.origenIdentidad === 'HISTORICO_SIN_CURP') return true;
    return curp.substring(6, 13) === '0101HDG';
  }

  get estadoVisual(): EstadoVisualExpediente {
    if (this.esBajaDefinitiva) return 'BAJA_DEFINITIVA';
    if (this.esCurpProvisionalOHistorico) return 'FASE_1_HISTORICO';
    return 'COMPLETADO';
  }

  get etiquetaEstado(): string {
    switch (this.estadoVisual) {
      case 'BAJA_DEFINITIVA':
        return 'Baja Definitiva';
      case 'FASE_1_HISTORICO':
        return 'Fase 1 / Histórico';
      default:
        return 'Completado';
    }
  }

  get totalDocumentos(): number {
    return this.expediente?.archivosDigitales?.length || this.expediente?.archivos?.length || 0;
  }
}