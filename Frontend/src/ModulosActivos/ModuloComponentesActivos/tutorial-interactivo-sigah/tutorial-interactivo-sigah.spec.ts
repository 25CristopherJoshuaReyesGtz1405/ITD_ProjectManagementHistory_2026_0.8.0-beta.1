import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { TutorialInteractivoSigah } from './tutorial-interactivo-sigah';
import { TutorialInteractivoService } from '../../../ServiciosActivos/tutorial-interactivo.service';
import { AuthService } from '../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../ServiciosActivos/notificaciones.service';

describe('TutorialInteractivoService + TutorialInteractivoSigah (Pola ITD, RBAC y Resiliencia DOM)', () => {
  let rolSig: ReturnType<typeof signal<string | null>>;
  let routerMock: { url: string; navigateByUrl: ReturnType<typeof vi.fn> };
  let notifMock: { mostrar: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    rolSig = signal<string | null>('VENTANILLA');
    routerMock = {
      url: '/ventanilla/dashboard',
      navigateByUrl: vi.fn().mockResolvedValue(true),
    };
    notifMock = { mostrar: vi.fn() };

    // jsdom no implementa scrollIntoView por defecto
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  const crearEntorno = async (): Promise<{
    service: TutorialInteractivoService;
    fixture: ComponentFixture<TutorialInteractivoSigah>;
  }> => {
    await TestBed.configureTestingModule({
      imports: [TutorialInteractivoSigah],
      providers: [
        TutorialInteractivoService,
        {
          provide: AuthService,
          useValue: {
            rolActual: rolSig,
            usuarioActual: signal(null),
          },
        },
        { provide: Router, useValue: routerMock },
        { provide: NotificacionesService, useValue: notifMock },
      ],
    }).compileComponents();

    const service = TestBed.inject(TutorialInteractivoService);
    const fixture = TestBed.createComponent(TutorialInteractivoSigah);
    fixture.detectChanges();
    return { service, fixture };
  };

  it('filtra estrictamente el catálogo de guías según el rol autenticado (RBAC)', async () => {
    const { service } = await crearEntorno();

    // VENTANILLA: 3 guías (sin guías exclusivas de Titulación ni Admin)
    expect(service.guiasDisponibles().map((g) => g.idGuia)).toEqual([
      'bienvenida-ventanilla',
      'digitalizacion-ocr',
      'prestamos-custodia',
    ]);

    // TITULACION: agrega titulacion-fsm
    rolSig.set('TITULACION');
    expect(service.guiasDisponibles().some((g) => g.idGuia === 'titulacion-fsm')).toBe(true);
    expect(service.guiasDisponibles().some((g) => g.idGuia === 'admin-torre-finops')).toBe(false);

    // ADMIN: agrega admin-torre-finops
    rolSig.set('ADMINISTRADOR');
    expect(service.guiasDisponibles().some((g) => g.idGuia === 'admin-torre-finops')).toBe(true);
    expect(service.guiasDisponibles().some((g) => g.idGuia === 'titulacion-fsm')).toBe(false);
  });

  it('tolera JSON corrupto en localStorage sin lanzar excepciones', async () => {
    localStorage.setItem('sigah_tutoriales_completados_v1', '{json-roto[[[');
    const { service } = await crearEntorno();

    expect(service.completadas()).toEqual([]);
    expect(service.porcentajeProgresoHub()).toBe(0);
  });

  it('detecta automáticamente la guía contextual según la ruta actual del operador', async () => {
    routerMock.url = '/ventanilla/digitalizacion';
    const { service } = await crearEntorno();

    await service.iniciarGuia();
    expect(service.guiaActiva()?.idGuia).toBe('digitalizacion-ocr');
  });

  it('ignora índices fuera de rango y retrocesos en paso 0 sin corromper el estado', async () => {
    const { service } = await crearEntorno();

    await service.iniciarGuia('bienvenida-ventanilla');
    await service.pasoAnterior();
    expect(service.indicePasoActual()).toBe(0);

    await service.irAPaso(-10);
    expect(service.indicePasoActual()).toBe(0);

    await service.irAPaso(999);
    expect(service.indicePasoActual()).toBe(0);
    expect(service.pasoActual()?.idPaso).toBe('intro-bienvenida');
  });

  it('navega por teclado, centra la tarjeta si falta el target DOM y despliega celebración con Pola y confeti al completar', async () => {
    vi.useFakeTimers();
    routerMock.url = '/ventanilla/digitalizacion';
    const { service, fixture } = await crearEntorno();

    // 1) Abre el Hub y valida presencia de Pola
    service.abrirHub();
    fixture.detectChanges();
    const imgHub = fixture.nativeElement.querySelector('img.hub-pola-img') as HTMLImageElement | null;
    expect(imgHub?.getAttribute('src')).toBe('/mascotas/pola.png');

    // 2) Inicia guía de 3 pasos (ningún selector .workflow-stepper-pill existe en el DOM de prueba => fallback centrado)
    await service.iniciarGuia('digitalizacion-ocr');
    fixture.detectChanges();
    vi.advanceTimersByTime(1600);
    fixture.detectChanges();

    expect(fixture.componentInstance.rectObjetivo()).toBeNull();
    expect(fixture.componentInstance.estiloTarjeta()['left']).toBe('50%');
    expect(fixture.nativeElement.querySelector('.pola-live-avatar.mood-tutorial')).not.toBeNull();

    // 3) Avanza con teclado ArrowRight -> Paso 2 (emoción ASOMBRO)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await Promise.resolve();
    fixture.detectChanges();
    expect(service.indicePasoActual()).toBe(1);
    expect(fixture.nativeElement.querySelector('.pola-live-avatar.mood-asombro')).not.toBeNull();

    // 4) Retrocede con ArrowLeft -> vuelve a Paso 1
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await Promise.resolve();
    fixture.detectChanges();
    expect(service.indicePasoActual()).toBe(0);

    // 5) Salta al último paso y completa con Enter -> Celebración + confeti + persistencia sin duplicados
    await service.irAPaso(2);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await Promise.resolve();
    fixture.detectChanges();

    expect(service.estaEnRecorrido()).toBe(false);
    expect(service.estaCompletada('digitalizacion-ocr')).toBe(true);
    expect(service.celebracionGuia()?.idGuia).toBe('digitalizacion-ocr');

    const imgCelebracion = fixture.nativeElement.querySelector(
      'img.celebration-pola-img',
    ) as HTMLImageElement | null;
    const confeti = fixture.nativeElement.querySelectorAll('.confetti-piece');
    expect(imgCelebracion?.getAttribute('src')).toBe('/mascotas/gracias.png');
    expect(confeti.length).toBe(18);

    // 6) Cierra la celebración con Escape
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(service.celebracionGuia()).toBeNull();
  });
});