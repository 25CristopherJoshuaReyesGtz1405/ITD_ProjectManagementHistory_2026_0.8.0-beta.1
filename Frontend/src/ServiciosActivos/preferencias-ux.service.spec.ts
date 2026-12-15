import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { PreferenciasUxService } from './preferencias-ux.service';
import { PaseoNavidenoTopbar } from '../ModulosActivos/ModuloComponentesActivos/paseo-navideno-topbar/paseo-navideno-topbar';

describe('PreferenciasUxService + PaseoNavidenoTopbar (Casos Estacionales y Resiliencia UX)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.classList.remove('densidad-compacta', 'modo-navideno');
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    document.body.classList.remove('densidad-compacta', 'modo-navideno');
  });

  it('auto-activa el Modo Navideño en diciembre cuando no existe preferencia previa sin contaminar localStorage', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 15, 10, 0, 0)); // 15 de diciembre

    TestBed.configureTestingModule({});
    const service = TestBed.inject(PreferenciasUxService);

    expect(service.modoNavideno()).toBe(true);
    expect(document.body.classList.contains('modo-navideno')).toBe(true);
    expect(localStorage.getItem('sigah_modo_navideno_ux')).toBeNull();
  });

  it('respeta la decisión explícita de apagar Navidad ("off") incluso en diciembre y permite activarlo en julio', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0)); // Diciembre
    localStorage.setItem('sigah_modo_navideno_ux', 'off');

    TestBed.configureTestingModule({});
    const serviceDic = TestBed.inject(PreferenciasUxService);
    expect(serviceDic.modoNavideno()).toBe(false);
    expect(document.body.classList.contains('modo-navideno')).toBe(false);

    // Reinicio simulando mes de julio con activación manual del operador
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.setSystemTime(new Date(2026, 6, 10, 12, 0, 0)); // Julio (mes 6)

    TestBed.configureTestingModule({});
    const serviceJul = TestBed.inject(PreferenciasUxService);
    expect(serviceJul.modoNavideno()).toBe(false);

    serviceJul.alternarModoNavideno();
    expect(serviceJul.modoNavideno()).toBe(true);
    expect(localStorage.getItem('sigah_modo_navideno_ux')).toBe('on');
  });

  it('sobrevive a valores corruptos o manipulados en localStorage cayendo a estado seguro', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 14, 9, 0, 0)); // Mayo
    localStorage.setItem('sigah_densidad_ux', 'valor-corrupto-123');
    localStorage.setItem('sigah_modo_navideno_ux', 'invalido');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(PreferenciasUxService);

    expect(service.densidad()).toBe('confortable');
    expect(document.body.classList.contains('densidad-compacta')).toBe(false);
    expect(service.modoNavideno()).toBe(false);
  });

  it('mantiene sincronizado document.body ante ráfagas rápidas de alternancia de densidad', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(PreferenciasUxService);

    for (let i = 0; i < 5; i++) {
      service.alternarDensidad();
    }

    // 5 alternancias desde 'confortable' => debe terminar en 'compacta'
    expect(service.densidad()).toBe('compacta');
    expect(document.body.classList.contains('densidad-compacta')).toBe(true);
    expect(localStorage.getItem('sigah_densidad_ux')).toBe('compacta');
  });

  it('PaseoNavidenoTopbar monta el sprite accesible cuando está activo y desmonta por completo el DOM al pausar', async () => {
    localStorage.setItem('sigah_modo_navideno_ux', 'off');

    await TestBed.configureTestingModule({
      imports: [PaseoNavidenoTopbar],
    }).compileComponents();

    const uxPrefs = TestBed.inject(PreferenciasUxService);
    const fixture = TestBed.createComponent(PaseoNavidenoTopbar);
    fixture.detectChanges();

    // Apagado: cero elementos en el DOM
    expect(fixture.nativeElement.querySelector('.seasonal-topbar-stage')).toBeNull();

    // Activación en caliente
    uxPrefs.alternarModoNavideno();
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector('.seasonal-topbar-stage') as HTMLElement | null;
    const img = fixture.nativeElement.querySelector('img.santa-sprite-img') as HTMLImageElement | null;

    expect(stage).not.toBeNull();
    expect(stage?.getAttribute('aria-hidden')).toBe('true');
    expect(img?.getAttribute('src')).toBe('/seasonal/santa-caminando.gif');

    // Apagado en caliente: limpieza total del DOM
    uxPrefs.alternarModoNavideno();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.seasonal-topbar-stage')).toBeNull();
  });
});