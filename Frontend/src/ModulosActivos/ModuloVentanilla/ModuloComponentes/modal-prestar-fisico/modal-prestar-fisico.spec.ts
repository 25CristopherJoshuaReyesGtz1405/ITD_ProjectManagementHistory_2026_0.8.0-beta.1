import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { ModalPrestarFisico } from './modal-prestar-fisico';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { PrestamoService } from '../../../../ServiciosActivos/prestamo.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { AlertasCampanaService } from '../../../../ServiciosActivos/alerta-campana.service';
import {
  TitulacionFrontendService,
  EstadoTitulacionFSM,
} from '../../../../ServiciosActivos/titulacion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';

describe('ModalPrestarFisico (Candado Titulación, Validaciones Zod, Pegado OTP y Devolución Forense)', () => {
  let fixture: ComponentFixture<ModalPrestarFisico>;
  let component: ModalPrestarFisico;

  let rolSig: ReturnType<typeof signal<string | null>>;
  let prestamoMock: {
    solicitarPrestamo: ReturnType<typeof vi.fn>;
    entregarExpediente: ReturnType<typeof vi.fn>;
    regenerarOtp: ReturnType<typeof vi.fn>;
    devolverExpediente: ReturnType<typeof vi.fn>;
    obtenerMisPrestamosActivos: ReturnType<typeof vi.fn>;
  };
  let expedienteMock: { buscarExpedientes: ReturnType<typeof vi.fn> };
  let alertasMock: {
    registrarSolicitudPrestamoIncompletaLocal: ReturnType<typeof vi.fn>;
    notificarPrestamoCompletadoConOtp: ReturnType<typeof vi.fn>;
  };
  let titulacionMock: { listarTramitesActivos: ReturnType<typeof vi.fn> };
  let notifMock: {
    mostrar: ReturnType<typeof vi.fn>;
    mostrarLoading: ReturnType<typeof vi.fn>;
    ocultarLoading: ReturnType<typeof vi.fn>;
  };

  const expBase: any = {
    idExpediente: 'exp-01',
    numControl: '22040123',
    estatus: 'ACTIVO',
    persona: { nombre: 'Luis', primerApellido: 'Pérez' },
  };

  const montarModal = async (
    modo: 'SOLICITAR' | 'ENTREGAR_OTP' | 'DEVOLVER' = 'SOLICITAR',
    exp: any = null,
    prestamo: any = null,
  ): Promise<void> => {
    await TestBed.configureTestingModule({
      imports: [ModalPrestarFisico],
      providers: [
        { provide: PrestamoService, useValue: prestamoMock },
        { provide: ExpedienteService, useValue: expedienteMock },
        { provide: AlertasCampanaService, useValue: alertasMock },
        { provide: TitulacionFrontendService, useValue: titulacionMock },
        { provide: NotificacionesService, useValue: notifMock },
        {
          provide: AuthService,
          useValue: {
            rolActual: rolSig,
            usuarioActual: () => ({ usuarioActual: { departamento: 'Servicios Escolares' } }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalPrestarFisico);
    component = fixture.componentInstance;
    component.modoInicial = modo;
    component.expedienteSeleccionado = exp;
    component.prestamoActivo = prestamo;
    fixture.detectChanges();
  };

  beforeEach(() => {
    rolSig = signal<string | null>('VENTANILLA');
    prestamoMock = {
      solicitarPrestamo: vi.fn().mockReturnValue(
        of({ data: { folio: 'PR-2026-0080', otp: '654321', expira: new Date(Date.now() + 3_600_000).toISOString() } }),
      ),
      entregarExpediente: vi.fn().mockReturnValue(of({ ok: true })),
      regenerarOtp: vi.fn().mockReturnValue(
        of({ data: { folio: 'PR-2026-0080', nuevoOtp: '112233', expira: new Date().toISOString() } }),
      ),
      devolverExpediente: vi.fn().mockReturnValue(of({ ok: true })),
      obtenerMisPrestamosActivos: vi.fn().mockReturnValue(of([])),
    };
    expedienteMock = { buscarExpedientes: vi.fn().mockReturnValue(of([expBase])) };
    alertasMock = {
      registrarSolicitudPrestamoIncompletaLocal: vi.fn(),
      notificarPrestamoCompletadoConOtp: vi.fn(),
    };
    titulacionMock = {
      listarTramitesActivos: vi.fn().mockReturnValue(
        of([
          {
            folio: 'TIT-2026-0007',
            estatusActual: EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS,
            progresoPorcentaje: 30,
            expediente: { numControl: '22040123' },
          },
        ]),
      ),
    };
    notifMock = { mostrar: vi.fn(), mostrarLoading: vi.fn(), ocultarLoading: vi.fn() };
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('bloquea en TypeScript autorizarSalida() para Ventanilla si el expediente tiene trámite activo en Titulación, pero lo permite al rol Titulación', async () => {
    await montarModal('SOLICITAR', expBase);

    expect(component.tramiteTitulacionBloqueante?.folio).toBe('TIT-2026-0007');
    component.autorizarSalida();
    expect(prestamoMock.solicitarPrestamo).not.toHaveBeenCalled();

    // Si el rol es TITULACION, sí puede operar su propia carpeta
    rolSig.set('TITULACION');
    component.autorizarSalida();
    expect(prestamoMock.solicitarPrestamo).toHaveBeenCalledTimes(1);
    expect(component.modoVistaActual).toBe('TICKET_OTP');
  });

  it('rechaza observacionesSalida > 500 caracteres y expedientes en estatus TRANSITO', async () => {
    titulacionMock.listarTramitesActivos.mockReturnValue(of([]));
    await montarModal('SOLICITAR', null);

    component.seleccionarExpediente({ ...expBase, estatus: 'TRANSITO' });
    expect(component.expedienteSeleccionado).toBeNull();
    expect(notifMock.mostrar).toHaveBeenCalledWith('error', 'No Disponible', expect.any(String));

    component.seleccionarExpediente(expBase);
    component.prestamoForm.patchValue({ observacionesSalida: 'A'.repeat(501) });
    expect(component.prestamoForm.invalid).toBe(true);

    component.autorizarSalida();
    expect(prestamoMock.solicitarPrestamo).not.toHaveBeenCalled();
  });

  it('limpia caracteres no numéricos al pegar OTP, dispara canje automático y limpia cajas con shake si el servidor rechaza el código', async () => {
    vi.useFakeTimers();
    await montarModal('ENTREGAR_OTP', expBase, { folio: 'PR-2026-0080' });

    // Caso 1: OTP inválido desde servidor -> activa errorOtpShake y tras 420ms limpia cajas
    prestamoMock.entregarExpediente.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'OTP expirado' } })),
    );

    const pasteEvent = {
      preventDefault: vi.fn(),
      clipboardData: { getData: () => 'AB 98-76-54 CD' },
    } as unknown as ClipboardEvent;

    component.alPegarCodigoOtp(pasteEvent);

    expect(prestamoMock.entregarExpediente).toHaveBeenCalledWith({
      folio: 'PR-2026-0080',
      otp: '987654',
    });
    expect(component.errorOtpShake).toBe(true);
    expect(component.mensajeErrorOtp).toBe('OTP expirado');

    vi.advanceTimersByTime(450);
    expect(component.errorOtpShake).toBe(false);
    expect(component.otpArray).toEqual(['', '', '', '', '', '']);
  });

  it('en Devolución exige observaciones >= 5 y <= 500 caracteres cuando hay deterioro físico y procesa lotes múltiples con forkJoin', async () => {
    vi.useFakeTimers();
    const lote = [
      { folio: 'PR-2026-0010', expediente: expBase },
      { folio: 'PR-2026-0011', expediente: { ...expBase, numControl: '22040124' } },
    ];
    await montarModal('DEVOLVER', expBase, lote[0]);
    component.prestamosSeleccionadosDevolucion = lote;

    // Estado 2 (REGULAR / DAÑADO) con menos de 5 caracteres -> bloqueado
    component.seleccionarEstadoConservacion(2);
    component.devolucionForm.patchValue({ observacionesRetorno: 'roto' });
    expect(component.puedeConfirmarDevolucion).toBe(false);

    // Con > 500 caracteres -> también bloqueado (regla Zod maxLength)
    component.devolucionForm.patchValue({ observacionesRetorno: 'D'.repeat(501) });
    expect(component.puedeConfirmarDevolucion).toBe(false);

    // Con descripción válida -> ejecuta 2 peticiones POST /devolver
    component.devolucionForm.patchValue({ observacionesRetorno: 'Carpeta con lomo desprendido' });
    expect(component.puedeConfirmarDevolucion).toBe(true);

    component.confirmarDevolucionFisica();
    expect(prestamoMock.devolverExpediente).toHaveBeenCalledTimes(2);
    expect(component.modoVistaActual).toBe('EXITO_OPERACION');
  });
});