import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { IniciarSesion } from './iniciar-sesion';
import { AuthService } from '../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../ServiciosActivos/notificaciones.service';
import { TemaService } from '../../../ServiciosActivos/tema.service';

import { Observable, of, throwError } from 'rxjs';

describe('IniciarSesion (Integración con CampoEntradaShared + Flujo Zero-Trust)', () => {
  let fixture: ComponentFixture<IniciarSesion>;
  let component: IniciarSesion;
  let router: Router;

  let authMock: {
    estaAutenticado: ReturnType<typeof signal<boolean>>;
    rolActual: ReturnType<typeof signal<string | null>>;
    iniciarSesion: ReturnType<typeof vi.fn>;
    redirigirPorRol: ReturnType<typeof vi.fn>;
  };
  let notifMock: { mostrar: ReturnType<typeof vi.fn> };
  let temaMock: { esOscuro$: Observable<boolean>; alternarTema: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    localStorage.clear();

    authMock = {
      estaAutenticado: signal(false),
      rolActual: signal<string | null>(null),
      iniciarSesion: vi.fn(),
      redirigirPorRol: vi.fn(),
    };
    notifMock = { mostrar: vi.fn() };
    temaMock = { esOscuro$: of(false), alternarTema: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [IniciarSesion],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authMock },
        { provide: NotificacionesService, useValue: notifMock },
        { provide: TemaService, useValue: temaMock },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(IniciarSesion);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('normaliza automáticamente identificadores cortos a @itdurango.edu.mx y respeta correos completos', () => {
    component.loginForm.patchValue({ correo: '  Ventanilla01 ' });
    expect(component.correoNormalizadoPreview).toBe('ventanilla01@itdurango.edu.mx');

    component.loginForm.patchValue({ correo: 'Admin@ITDurango.edu.mx' });
    expect(component.correoNormalizadoPreview).toBe('admin@itdurango.edu.mx');
  });

  it('bloquea envío con formulario incompleto y muestra alerta amigable sin llamar a AuthService', () => {
    component.loginForm.patchValue({ correo: '', contrasena: '123' });
    component.iniciarSesion();

    expect(authMock.iniciarSesion).not.toHaveBeenCalled();
    expect(notifMock.mostrar).toHaveBeenCalledWith(
      'error',
      'Credenciales Incompletas',
      expect.any(String),
    );
  });

  it('autentica, guarda correo en localStorage si recordarEstacion=true y redirige por rol tras 650ms', () => {
    vi.useFakeTimers();

    authMock.iniciarSesion.mockReturnValue(
      of({
        rol: 'Administrador',
        usuarioActual: { nombreCompleto: 'Cristopher Reyes', trustScore: 100 },
      }),
    );

    component.loginForm.setValue({
      correo: 'admin.itd',
      contrasena: 'PasswordSeguro2026!',
      recordarEstacion: true,
    });

    component.iniciarSesion();

    expect(authMock.iniciarSesion).toHaveBeenCalledWith(
      'admin.itd@itdurango.edu.mx',
      'PasswordSeguro2026!',
    );
    expect(localStorage.getItem('sigah_ultimo_correo')).toBe('admin.itd');
    expect(component.estaCargando).toBe(false);
    expect(notifMock.mostrar).toHaveBeenCalledWith(
      'exito',
      '¡Bienvenido, Cristopher!',
      expect.stringContaining('Administrador'),
    );

    vi.advanceTimersByTime(700);
    expect(authMock.redirigirPorRol).toHaveBeenCalledWith('Administrador');
  });

  it('muestra mensaje específico de Bloqueo Zero-Trust ante HTTP 403 y Rate Limit ante HTTP 429', () => {
    component.loginForm.setValue({
      correo: 'externo@itdurango.edu.mx',
      contrasena: 'Password123',
      recordarEstacion: false,
    });

    authMock.iniciarSesion.mockReturnValueOnce(throwError(() => ({ status: 403 })));
    component.iniciarSesion();
    expect(notifMock.mostrar).toHaveBeenCalledWith(
      'error',
      'Bloqueo Zero-Trust (PostgreSQL)',
      expect.stringContaining('14 operadores autorizados'),
    );

    authMock.iniciarSesion.mockReturnValueOnce(throwError(() => ({ status: 429 })));
    component.iniciarSesion();
    expect(notifMock.mostrar).toHaveBeenCalledWith(
      'error',
      'Tráfico Excedido (Rate Limit)',
      expect.any(String),
    );
  });

  it('navega a /recuperar-acceso conservando la cuenta escrita como queryParam', () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.loginForm.patchValue({ correo: 'titulacion@itdurango.edu.mx' });

    component.recuperarAcceso();
    expect(navSpy).toHaveBeenCalledWith(['/recuperar-acceso'], {
      queryParams: { cuenta: 'titulacion@itdurango.edu.mx' },
    });
  });
});
