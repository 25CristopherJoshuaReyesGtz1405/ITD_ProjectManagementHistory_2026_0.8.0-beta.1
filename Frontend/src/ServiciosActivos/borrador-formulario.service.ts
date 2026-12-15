import { Injectable } from '@angular/core';

export interface BorradorGuardado<T> {
  datos: T;
  guardadoEn: string;
}

@Injectable({ providedIn: 'root' })
export class BorradorFormularioService {
  private readonly PREFIJO = 'sigah_draft_v1::';

  guardar<T>(clave: string, datos: T): void {
    try {
      const payload: BorradorGuardado<T> = {
        datos,
        guardadoEn: new Date().toISOString(),
      };
      sessionStorage.setItem(`${this.PREFIJO}${clave}`, JSON.stringify(payload));
    } catch {
      // Ignora cuota llena en modo incógnito
    }
  }

  recuperar<T>(clave: string, maxAntiguedadMin = 120): BorradorGuardado<T> | null {
    try {
      const raw = sessionStorage.getItem(`${this.PREFIJO}${clave}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as BorradorGuardado<T>;
      const edadMs = Date.now() - new Date(parsed.guardadoEn).getTime();
      if (!Number.isFinite(edadMs) || edadMs > maxAntiguedadMin * 60_000) {
        this.limpiar(clave);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  limpiar(clave: string): void {
    try {
      sessionStorage.removeItem(`${this.PREFIJO}${clave}`);
    } catch {
      // Silencioso
    }
  }
}