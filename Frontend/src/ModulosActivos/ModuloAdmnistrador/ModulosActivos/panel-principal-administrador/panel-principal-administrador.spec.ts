import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { PanelPrincipalAdministrador } from './panel-principal-administrador';
import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalAsignarCustodiaAdmin } from '../../ModuloComponentes/modal-asignar-custodia-admin/modal-asignar-custodia-admin';
import { ModalArbitrajeEjecutivoAdmin } from '../../ModuloComponentes/modal-arbitraje-ejecutivo-admin/modal-arbitraje-ejecutivo-admin';

import { AdminGobernanzaService } from '../../../../ServiciosActivos/admin-gobernanza.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { TitulacionFrontendService } from '../../../../ServiciosActivos/titulacion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';

describe('PanelPrincipalAdministrador (Centro de Mando, Resiliencia y Limpieza OnDestroy)', () => {
  let fixture: ComponentFixture<PanelPrincipalAdministrador>;
  let component: PanelPrincipalAdministrador;

  let adminMock: {
    obtenerRadiografiaEjecutiva: ReturnType<typeof vi.fn>;
    obtenerSaludInfraestructura: ReturnType<typeof vi.fn>;
    listarPrestamosActivosGlobal: ReturnType<typeof vi.fn>;
    listarOperadoresInstitucionales: ReturnType<typeof vi.fn>;
    obtenerBitacoraGlobalYAlertas: ReturnType<typeof vi.fn>;
    ejecutarBarridoSha256Masivo: ReturnType<typeof vi.fn>;
    purgarCacheRamLru: ReturnType<typeof vi.fn>;
    reintentarTrabajosFallidosBullMq: ReturnType<typeof vi.fn>;
  };
  let expedienteMock: { consultarPorNumControl: ReturnType<typeof vi.fn> };
  let titulacionMock: { listarTramitesActivos: ReturnType<typeof vi.fn> };
  let notifMock: {
    confirmar: ReturnType<typeof vi.fn>;
    iniciarCarga: ReturnType<typeof vi.fn>;
    detenerCarga: ReturnType<typeof vi.fn>;
    mostrar: ReturnType<typeof vi.fn>;
  };

  const crearRadiografiaBase = (carreras: { carrera: string; total: number }[]) => ({
    metaInstitucional60k: { expedientesActuales: 120, porcentajeCompletitud: 0.2 },
    bovedaYSeguridadCriptografica: {
      porcentajeIntegridadSha256: 100,
      totalDocumentosDigitalizados: 45,
      documentosSelladosSha256: 45,
      documentosEnBovedaFriaZip: 5,
    },
    embudoTitulacion: {
      fase1Fiscalizacion: 4,
      fase2NoInconveniencia: 2,
      fase3SinodoYActas: 1,
      finalizadosEntregados: 10,
    },
    demografiaCarreras: carreras,
  });

  const montarComponente = async (): Promise<void> => {
    await TestBed.configureTestingModule({
      imports: [PanelPrincipalAdministrador],
      providers: [
        provideRouter([]),
        { provide: AdminGobernanzaService, useValue: adminMock },
        { provide: ExpedienteService, useValue: expedienteMock },
        { provide: TitulacionFrontendService, useValue: titulacionMock },
        {
          provide: AuthService,
          useValue: {
            usuarioActual: () => ({
              rol: 'Administrador',
              usuarioActual: { nombreCompleto: 'Niltza González', trustScore: 100 },
            }),
          },
        },
        { provide: NotificacionesService, useValue: notifMock },
      ],
    })
      .overrideComponent(PanelPrincipalAdministrador, {
        remove: {
          imports: [
            TarjetaStadistic,
            DrawerExpedienteDetalle,
            ModalAsignarCustodiaAdmin,
            ModalArbitrajeEjecutivoAdmin,
          ],
        },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PanelPrincipalAdministrador);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  beforeEach(() => {
    adminMock = {
      obtenerRadiografiaEjecutiva: vi.fn().mockReturnValue(
        of(
          crearRadiografiaBase([
            { carrera: 'Ingeniería en Sistemas Computacionales', total: 60 },
            { carrera: 'Ingeniería Industrial', total: 40 },
            { carrera: 'Ingeniería Mecánica', total: 20 },
            { carrera: 'Ingeniería Civil', total: 10 },
            { carrera: 'Ingeniería Química', total: 5 },
            { carrera: 'Arquitectura', total: 2 },
          ]),
        ),
      ),
      obtenerSaludInfraestructura: vi.fn().mockReturnValue(
        of({
          colasBullMq: {
            digitalizacionOcrQueue: { completed: 14 },
            titulacionRpaSepQueue: { completed: 6 },
          },
          cacheLruRam: { sesionesVigentesCache: 3 },
        }),
      ),
      listarPrestamosActivosGlobal: vi.fn().mockReturnValue(of([{ idPrestamo: 'p-1', folio: 'PR-2026-0001' }])),
      listarOperadoresInstitucionales: vi.fn().mockReturnValue(of([{ idUsuario: 'u-1', nombreCompleto: 'Francisco' }])),
      obtenerBitacoraGlobalYAlertas: vi.fn().mockReturnValue(
        of({
          eventosForenses: Array.from({ length: 12 }, (_, idx) => ({
            idAuditoria: `ev-${idx}`,
            numControl: '22040123',
            tipoAccion: 'BARRIDO_SHA256',
            responsable: 'Admin',
            ipOrigen: '127.0.0.1',
            fechaAccion: new Date().toISOString(),
            detallesCambio: { totalInspeccionados: 10, selladosNuevos: 2, anomaliasCriticas: 0 },
          })),
        }),
      ),
      ejecutarBarridoSha256Masivo: vi.fn().mockReturnValue(of({ mensaje: 'Bóveda sellada OK' })),
      purgarCacheRamLru: vi.fn().mockReturnValue(of({ mensaje: 'RAM limpia' })),
      reintentarTrabajosFallidosBullMq: vi.fn().mockReturnValue(of({ mensaje: 'Workers OK' })),
    };
    expedienteMock = {
      consultarPorNumControl: vi.fn().mockReturnValue(of({ idExpediente: 'exp-1', numControl: '22040123' })),
    };
    titulacionMock = {
      listarTramitesActivos: vi.fn().mockReturnValue(of([{ idTramite: 't-1' }, { idTramite: 't-2' }])),
    };
    notifMock = {
      confirmar: vi.fn(),
      iniciarCarga: vi.fn(),
      detenerCarga: vi.fn(),
      mostrar: vi.fn(),
    };
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('sobrevive a una caída HTTP 500 en listarTramitesActivos(), limita bitácora a 8 eventos y construye Top 5 Donut SVG sin NaN', async () => {
    vi.useFakeTimers();
    titulacionMock.listarTramitesActivos.mockReturnValue(throwError(() => ({ status: 500 })));

    await montarComponente();
    vi.advanceTimersByTime(600);

    expect(component.cargandoTelemetria).toBe(false);
    expect(component.tramitesTitulacion).toEqual([]);
    expect(component.eventosForenses.length).toBe(8);
    expect(component.segmentosDonutCarreras.length).toBe(5);
    expect(component.kpisAnimados.acervoTotal).toBe(120);
    expect(component.kpisAnimados.carpetasFueraBoveda).toBe(1);
    expect(component.kpisAnimados.tramitesTitulacion).toBe(0);

    for (const seg of component.segmentosDonutCarreras) {
      expect(Number.isNaN(seg.porcentaje)).toBe(false);
      expect(seg.strokeDasharray).not.toContain('NaN');
    }
  });

  it('maneja un catálogo vacío de carreras sin lanzar división por cero', async () => {
    adminMock.obtenerRadiografiaEjecutiva.mockReturnValue(of(crearRadiografiaBase([])));
    await montarComponente();

    expect(component.segmentosDonutCarreras).toEqual([]);
  });

  it('humaniza los 4 tipos de eventos forenses y cae al mensaje certificado en acciones desconocidas', async () => {
    await montarComponente();

    expect(
      component.formatearResumenHumanoAuditoria({
        tipoAccion: 'BARRIDO_SHA256',
        detallesCambio: { totalInspeccionados: 50, selladosNuevos: 3, anomaliasCriticas: 0 },
      } as any),
    ).toBe('Inspeccionados: 50 PDF(s) • Nuevos sellos: 3 • Anomalías: 0');

    expect(
      component.formatearResumenHumanoAuditoria({
        tipoAccion: 'OVERRIDE_FSM',
        detallesCambio: { antes: { estatusActual: 'FASE_1' }, despues: { estatusActual: 'FASE_2' } },
      } as any),
    ).toBe('Transición autorizada: FASE_1 ➔ FASE_2');

    expect(
      component.formatearResumenHumanoAuditoria({
        tipoAccion: 'NO_REPUDIO_OTP',
        detallesCambio: { folioPrestamo: 'PR-2026-0044', operadorAsignado: 'Ventanilla 01' },
      } as any),
    ).toBe('Folio: PR-2026-0044 • Operador: Ventanilla 01');

    expect(
      component.formatearResumenHumanoAuditoria({
        tipoAccion: 'BOVEDA_FRIA_ZIP',
        detallesCambio: { archivosCongelados: 4 },
      } as any),
    ).toBe('4 archivo(s) comprimidos en .ZIP nivel 9');

    expect(
      component.formatearResumenHumanoAuditoria({
        tipoAccion: 'EVENTO_GENERICO',
        detallesCambio: {},
      } as any),
    ).toBe('Evento certificado e inmutable en PostgreSQL');
  });

  it('detiene siempre el escáner láser ante fallo de red en Barrido SHA-256 sin dejar bloqueada la interfaz', async () => {
    await montarComponente();
    adminMock.ejecutarBarridoSha256Masivo.mockReturnValue(throwError(() => ({ status: 503 })));

    component.solicitarConfirmacionBarridoSha256();
    expect(notifMock.confirmar).toHaveBeenCalledTimes(1);

    // Simula clic en "Sí, Sellar Bóveda"
    const callbackConfirmar = notifMock.confirmar.mock.calls[0][2] as () => void;
    callbackConfirmar();

    expect(notifMock.iniciarCarga).toHaveBeenCalledTimes(1);
    expect(notifMock.detenerCarga).toHaveBeenCalledTimes(1);
    expect(notifMock.mostrar).toHaveBeenCalledWith('info', 'Bóveda Verificada', expect.any(String));
  });

  it('ignora GLOBAL y espacios en abrirVisor360PorMatricula() pero normaliza y abre matrículas válidas', async () => {
    await montarComponente();

    component.abrirVisor360PorMatricula('GLOBAL');
    component.abrirVisor360PorMatricula('   ');
    expect(expedienteMock.consultarPorNumControl).not.toHaveBeenCalled();

    component.abrirVisor360PorMatricula('  22040123 ');
    expect(expedienteMock.consultarPorNumControl).toHaveBeenCalledWith('22040123');
    expect(component.mostrarDrawer360).toBe(true);
    expect(component.expedienteSeleccionado360?.numControl).toBe('22040123');
  });

  it('limpia valores N/A en obtenerNombrePersona() y resuelve carreras por objeto, string o fallback', async () => {
    await montarComponente();

    expect(
      component.obtenerNombrePersona({
        nombre: 'Ana',
        primerApellido: 'Martínez',
        segundoApellido: 'N/A',
      }),
    ).toBe('Ana Martínez');
    expect(component.obtenerNombrePersona(null)).toBe('Estudiante Registrado');
    expect(component.obtenerCarreraLimpia('Sistemas')).toBe('Sistemas');
    expect(component.obtenerCarreraLimpia({ nombre: 'Ingeniería Industrial' })).toBe('Ingeniería Industrial');
    expect(component.obtenerCarreraLimpia(null)).toBe('Ingeniería ITD');
  });

  it('no arroja errores si el componente se destruye a mitad de la animación de KPIs (OnDestroy)', async () => {
    vi.useFakeTimers();
    await montarComponente();

    // Destruir inmediatamente antes de que terminen los setInterval
    expect(() => fixture.destroy()).not.toThrow();
    expect(() => vi.advanceTimersByTime(1000)).not.toThrow();
  });
});