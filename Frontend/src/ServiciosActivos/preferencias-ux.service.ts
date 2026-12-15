import { Injectable, signal } from '@angular/core';

export type DensidadInterfaz = 'confortable' | 'compacta';

@Injectable({ providedIn: 'root' })
export class PreferenciasUxService {
  private readonly STORAGE_KEY = 'sigah_densidad_ux';
  private readonly SEASONAL_STORAGE_KEY = 'sigah_modo_navideno_ux';

  public readonly densidad = signal<DensidadInterfaz>('confortable');
  public readonly modoNavideno = signal<boolean>(false);

  constructor() {
    const guardada = localStorage.getItem(this.STORAGE_KEY);
    this.aplicarDensidad(guardada === 'compacta' ? 'compacta' : 'confortable');

    // Si no hay preferencia guardada, se activa automáticamente solo en diciembre (mes 11)
    const seasonalGuardado = localStorage.getItem(this.SEASONAL_STORAGE_KEY);
    const esDiciembre = new Date().getMonth() === 11;
    const activarInicial =
      seasonalGuardado === null ? esDiciembre : seasonalGuardado === 'on';
    this.aplicarModoNavideno(activarInicial, false);
  }

  alternarDensidad(): void {
    this.aplicarDensidad(this.densidad() === 'compacta' ? 'confortable' : 'compacta');
  }

  aplicarDensidad(modo: DensidadInterfaz): void {
    this.densidad.set(modo);
    localStorage.setItem(this.STORAGE_KEY, modo);
    document.body.classList.toggle('densidad-compacta', modo === 'compacta');
  }

  alternarModoNavideno(): void {
    this.aplicarModoNavideno(!this.modoNavideno(), true);
  }

  aplicarModoNavideno(activo: boolean, persistir: boolean = true): void {
    this.modoNavideno.set(activo);
    if (persistir) {
      localStorage.setItem(this.SEASONAL_STORAGE_KEY, activo ? 'on' : 'off');
    }
    document.body.classList.toggle('modo-navideno', activo);
  }
}