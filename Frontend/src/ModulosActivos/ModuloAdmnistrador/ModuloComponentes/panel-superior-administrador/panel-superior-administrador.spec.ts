import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { PanelSuperiorAdministrador } from './panel-superior-administrador';
import { ModalPrestarFisico } from '../../../ModuloVentanilla/ModuloComponentes/modal-prestar-fisico/modal-prestar-fisico';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { TemaService } from '../../../../ServiciosActivos/tema.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import {
  AlertasCampanaService,
  AlertaCampanaItem,
} from '../../../../ServiciosActivos/alerta-campana.service';
import { PreferenciasUxService } from '../../../../ServiciosActivos/preferencias-ux.service';
import { TutorialInteractivoService } from '../../../../ServiciosActivos/tutorial-interactivo.service';

describe('PanelSuperiorAdministrador (Topbar, Campana OTP, Menús y Búsqueda Global)', () => {
  let fixture: ComponentFixture<PanelSuperiorAdministrador>;
  let component: PanelSuperiorAdministrador;
  let router: Router;

  let alertasSubject$: BehaviorSubject<AlertaCampanaItem[]>;
  let alertasMock: {
    alertasActivas$: Observable<AlertaCampanaItem[]>;
    refrescarAhora: ReturnType<typeof vi.fn>;
    marcarAlertaComoLeida: ReturnType<typeof vi.fn>;
  };
  let authMock: {
    usuarioActual: ReturnType<typeof vi.fn>;
    cerrarSesion: ReturnType<typeof vi.fn>;
  };
  let notifMock: { mostrar: ReturnType<typeof vi.fn> };
  let clipboardWriteMock: ReturnType<typeof vi.fn>;

  const alertaOtpReal: AlertaCampanaItem = {
    idNotificacion: '11111111-1111-4111-8111-111111111111',
    titulo: 'Firma de No Repudio OTP • PR-2026-0088',
    mensaje: 'Recibe la carpeta 22040123 con el OTP 847291',
    leida: false,
    fechaEmision: new Date().toISOString(),
    esNoRepudioOtp: true,
    folioExtraido: 'PR-2026-0088',
    matriculaExtraida: '22040123',
    otpExtraido: '847291',
  };

  const alertaTicketSoporte: AlertaCampanaItem = {
    idNotificacion: '22222222-2222-4222-8222-222222222222',
    titulo: 'Nuevo Ticket de Soporte SOP-2026-0115',
    mensaje: 'Ventanilla reportó incidencia',
    leida: false,
    fechaEmision: new Date().toISOString(),
    esNoRepudioOtp: false,
  };

  beforeEach(async () => {
    clipboardWriteMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: clipboardWriteMock },
      configurable: true,
    });

    alertasSubject$ = new BehaviorSubject<AlertaCampanaItem[]>([
      alertaOtpReal,
      alertaTicketSoporte,
    ]);

    alertasMock = {
      alertasActivas$: alertasSubject$.asObservable(),
      refrescarAhora: vi.fn(),
      marcarAlertaComoLeida: vi.fn().mockReturnValue(of(null)),
    };

    authMock = {
      usuarioActual: vi.fn().mockReturnValue({
        rol: 'Administrador',
        usuarioActual: {
          nombreCompleto: 'Cristopher Reyes',
          email: 'admin@itdurango.edu.mx',
          departamento: 'Servicios Escolares ITD',
        },
      }),
      cerrarSesion: vi.fn().mockResolvedValue(undefined),
    };

    notifMock = { mostrar: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [PanelSuperiorAdministrador],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authMock },
        { provide: TemaService, useValue: { esOscuro$: of(false), alternarTema: vi.fn() } },
        { provide: NotificacionesService, useValue: notifMock },
        { provide: AlertasCampanaService, useValue: alertasMock },
        {
          provide: PreferenciasUxService,
          useValue: {
            densidad: signal('confortable'),
            modoNavideno: signal(false),
            alternarDensidad: vi.fn(),
            alternarModoNavideno: vi.fn(),
          },
        },
        {
          provide: TutorialInteractivoService,
          useValue: {
            tieneGuiasPendientes: signal(true),
            alternarHub: vi.fn(),
          },
        },
      ],
    })
      .overrideComponent(PanelSuperiorAdministrador, {
        remove: { imports: [ModalPrestarFisico] },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      })
      .compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(PanelSuperiorAdministrador);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('mantiene exclusión mutua entre Perfil y Campana, refresca alertas al abrir y cierra ambos al hacer clic fuera', () => {
    const ev = { stopPropagation: vi.fn() } as unknown as Event;

    component.toggleNotificationMenu(ev);
    expect(component.isNotificationMenuOpen).toBe(true);
    expect(component.isProfileMenuOpen).toBe(false);
    expect(alertasMock.refrescarAhora).toHaveBeenCalledTimes(1);

    component.toggleProfileMenu(ev);
    expect(component.isProfileMenuOpen).toBe(true);
    expect(component.isNotificationMenuOpen).toBe(false);

    // Clic exterior en el documento cierra cualquier menú abierto
    document.dispatchEvent(new MouseEvent('click'));
    expect(component.isProfileMenuOpen).toBe(false);
    expect(component.isNotificationMenuOpen).toBe(false);
  });

  it('ignora búsquedas en blanco en el topbar y navega con queryParam limpio para consultas válidas', () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.terminoBusquedaRapida = '    ';
    component.ejecutarBusquedaGlobalTopbar();
    expect(navSpy).not.toHaveBeenCalled();

    component.terminoBusquedaRapida = '  22040123  ';
    component.ejecutarBusquedaGlobalTopbar();
    expect(navSpy).toHaveBeenCalledWith(['/admin/expedientes'], {
      queryParams: { q: '22040123' },
    });
  });

  it('filtra correctamente alertas de No Repudio OTP frente a alertas generales', () => {
    expect(component.totalAlertasNoRepudio).toBe(1);
    expect(component.alertasFiltradasVista.length).toBe(2);

    component.filtroCampana = 'NO_REPUDIO';
    expect(component.alertasFiltradasVista.map((a) => a.folioExtraido)).toEqual(['PR-2026-0088']);
  });

  it('copia el código OTP al portapapeles, abre el modal de 6 casillas y marca alerta real como leída (omitiendo LOCAL-)', () => {
    const ev = { stopPropagation: vi.fn() } as unknown as Event;

    component.firmarRecepcionConOtp(alertaOtpReal, ev);

    expect(clipboardWriteMock).toHaveBeenCalledWith('847291');
    expect(component.mostrarModalValidarOtpAdmin).toBe(true);
    expect(component.prestamoParaFirmarOtp).toEqual({
      folio: 'PR-2026-0088',
      numControl: '22040123',
    });
    expect(alertasMock.marcarAlertaComoLeida).toHaveBeenCalledWith(alertaOtpReal.idNotificacion);

    // Alerta efímera LOCAL- no debe enviarse a PostgreSQL
    alertasMock.marcarAlertaComoLeida.mockClear();
    component.firmarRecepcionConOtp({ ...alertaOtpReal, idNotificacion: 'LOCAL-999' }, ev);
    expect(alertasMock.marcarAlertaComoLeida).not.toHaveBeenCalled();
  });

  it('redirige alertas de Soporte a /admin/torre-soporte-finops y completa el descarte animado tras 240ms', () => {
    vi.useFakeTimers();
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const ev = { stopPropagation: vi.fn() } as unknown as Event;

    component.abrirContextoDeAlerta(alertaTicketSoporte, ev);

    expect(navSpy).toHaveBeenCalledWith(['/admin/torre-soporte-finops']);
    expect(component.alertasDescartandoSet.has(alertaTicketSoporte.idNotificacion)).toBe(true);
    expect(alertasMock.marcarAlertaComoLeida).not.toHaveBeenCalled();

    vi.advanceTimersByTime(250);
    expect(component.alertasDescartandoSet.has(alertaTicketSoporte.idNotificacion)).toBe(false);
    expect(alertasMock.marcarAlertaComoLeida).toHaveBeenCalledWith(alertaTicketSoporte.idNotificacion);
  });

  it('marca todas las alertas como leídas en limpiarTodasLasAlertas()', () => {
    const ev = { stopPropagation: vi.fn() } as unknown as Event;

    component.limpiarTodasLasAlertas(ev);

    expect(alertasMock.marcarAlertaComoLeida).toHaveBeenCalledTimes(2);
    expect(notifMock.mostrar).toHaveBeenCalledWith(
      'exito',
      'Bandeja Limpia',
      expect.any(String),
    );
  });
});