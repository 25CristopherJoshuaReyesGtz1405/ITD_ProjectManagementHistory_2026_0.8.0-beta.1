import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { ModalNuevoExpediente } from './modal-nuevo-expediente';
import { PersonaService } from '../../../../ServiciosActivos/persona.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { BorradorFormularioService } from '../../../../ServiciosActivos/borrador-formulario.service';

describe('ModalNuevoExpediente (Validaciones Zod-Mirror, Traslado Foráneo, Modo Ráfaga y Evolución)', () => {
  let fixture: ComponentFixture<ModalNuevoExpediente>;
  let component: ModalNuevoExpediente;

  let personaMock: {
    asegurarIdentidadPorCurp: ReturnType<typeof vi.fn>;
    actualizarPersona: ReturnType<typeof vi.fn>;
  };
  let expedienteMock: {
    crearExpediente: ReturnType<typeof vi.fn>;
    evolucionarExpediente: ReturnType<typeof vi.fn>;
    resolverIdCarrera: ReturnType<typeof vi.fn>;
  };
  let notifMock: {
    mostrar: ReturnType<typeof vi.fn>;
    confirmar: ReturnType<typeof vi.fn>;
  };
  let borradorMock: {
    guardar: ReturnType<typeof vi.fn>;
    recuperar: ReturnType<typeof vi.fn>;
    limpiar: ReturnType<typeof vi.fn>;
  };

  const montarModal = async (expedienteExistente: any = null): Promise<void> => {
    await TestBed.configureTestingModule({
      imports: [ModalNuevoExpediente],
      providers: [
        { provide: PersonaService, useValue: personaMock },
        { provide: ExpedienteService, useValue: expedienteMock },
        { provide: NotificacionesService, useValue: notifMock },
        { provide: BorradorFormularioService, useValue: borradorMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalNuevoExpediente);
    component = fixture.componentInstance;
    component.expedienteExistente = expedienteExistente;
    fixture.detectChanges();
  };

  beforeEach(() => {
    personaMock = {
      asegurarIdentidadPorCurp: vi.fn().mockReturnValue(of({ idPersona: 'per-1' })),
      actualizarPersona: vi.fn().mockReturnValue(of({ ok: true })),
    };
    expedienteMock = {
      crearExpediente: vi.fn().mockReturnValue(of({ data: { idExpediente: 'exp-1', numControl: '22041100' } })),
      evolucionarExpediente: vi.fn().mockReturnValue(of({ data: { ok: true } })),
      resolverIdCarrera: vi.fn().mockReturnValue(1),
    };
    notifMock = { mostrar: vi.fn(), confirmar: vi.fn() };
    borradorMock = { guardar: vi.fn(), recuperar: vi.fn().mockReturnValue(null), limpiar: vi.fn() };
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('detecta matrícula nativa ITD (04) vs foránea (12), calcula generación automática y bloquea traslado sin motivo/origen', async () => {
    await montarModal(null);

    // Matrícula nativa ITD (código 04)
    component.expediente.matricula = '22041100';
    component.validarMatricula();
    expect(component.mostrarMotivoTraslado).toBe(false);
    expect(component.expediente.generacion).toBe('2022-2026');

    // Matrícula foránea (código 12 != 04) sin motivo ni tecnológico -> DEBE bloquear guardado
    component.expediente.matricula = '22120455';
    component.expediente.nombre = 'María José';
    component.expediente.apellidos = 'Hernández López';
    component.validarMatricula();
    expect(component.mostrarMotivoTraslado).toBe(true);

    component.guardar();
    expect(personaMock.asegurarIdentidadPorCurp).not.toHaveBeenCalled();
    expect(notifMock.mostrar).toHaveBeenCalledWith(
      'error',
      'Validación de Expediente',
      expect.stringContaining('motivo de ingreso'),
    );
  });

  it('rechaza matrículas mal formadas, nombres con números y observaciones > 500 caracteres antes de tocar la API', async () => {
    await montarModal(null);

    // 1. Matrícula inválida
    component.expediente.matricula = '###12';
    component.expediente.nombre = 'Carlos';
    component.expediente.apellidos = 'Gómez Ruiz';
    component.guardar();
    expect(personaMock.asegurarIdentidadPorCurp).not.toHaveBeenCalled();

    // 2. Nombre con números
    component.expediente.matricula = '22041100';
    component.expediente.nombre = 'Carlos 123';
    component.guardar();
    expect(personaMock.asegurarIdentidadPorCurp).not.toHaveBeenCalled();

    // 3. Observaciones > 500 chars
    component.expediente.nombre = 'Carlos';
    component.expediente.observaciones = 'X'.repeat(501);
    component.guardar();
    expect(personaMock.asegurarIdentidadPorCurp).not.toHaveBeenCalled();
  });

  it('en Modo Ráfaga 60k crea el expediente, incrementa contadorSesion y limpia campos manteniendo Carrera y Modalidad', async () => {
    vi.useFakeTimers();
    await montarModal(null);

    component.modoRafaga60k = true;
    component.expediente.idCarrera = 3;
    component.expediente.modalidad = 'VIRTUAL';
    component.expediente.matricula = '22041100';
    component.expediente.nombre = 'Cristopher';
    component.expediente.apellidos = 'Reyes Gutiérrez';
    component.validarMatricula();

    const creadoSpy = vi.fn();
    component.expedienteCreado.subscribe(creadoSpy);

    component.guardar();

    expect(personaMock.asegurarIdentidadPorCurp).toHaveBeenCalledTimes(1);
    expect(expedienteMock.crearExpediente).toHaveBeenCalledWith(
      expect.objectContaining({
        numControl: '22041100',
        idCarrera: 3,
        modalidad: 'VIRTUAL',
        folioDigital: 'FD-22041100',
      }),
    );
    expect(creadoSpy).toHaveBeenCalledTimes(1);
    expect(component.contadorSesion).toBe(1);
    // Mantiene Carrera y Modalidad fijas y limpia datos del alumno
    expect(component.expediente.matricula).toBe('');
    expect(component.expediente.idCarrera).toBe(3);
    expect(component.expediente.modalidad).toBe('VIRTUAL');
  });

  it('en Modo Completar bloquea CURP con dígito alterado, RFC inválido, generación invertida y extranjero sin documento alterno', async () => {
    await montarModal({
      idExpediente: 'exp-99',
      numControl: '22041100',
      carrera: { idCarrera: 1 },
      nivelAcademico: { idNivel: 2 },
      estatus: { idEstatus: 1 },
      persona: {
        nombre: 'Sofía',
        primerApellido: 'Ramírez',
        segundoApellido: 'Soto',
        curp: 'ROGA960229HDGRMN08',
        genero: 'F',
      },
    });

    // 1. CURP alterada redirige a pestaña IDENTIDAD y bloquea envío
    component.pestanaCompletar = 'TITULACION';
    component.expediente.curpOficial = 'ROGA960229HDGRMN09';
    component.evaluarCurpEnVivo();
    component.guardar();
    expect(component.pestanaCompletar).toBe('IDENTIDAD');
    expect(expedienteMock.evolucionarExpediente).not.toHaveBeenCalled();

    // 2. CURP válida pero RFC corrupto -> bloquea envío
    component.expediente.curpOficial = 'ROGA960229HDGRMN08';
    component.evaluarCurpEnVivo();
    component.expediente.rfc = 'RFC-MALO';
    component.guardar();
    expect(expedienteMock.evolucionarExpediente).not.toHaveBeenCalled();

    // 3. RFC limpio pero Generación invertida (2026-2022) -> redirige a TRAYECTORIA y bloquea
    component.expediente.rfc = '';
    component.expediente.generacion = '2026-2022';
    component.guardar();
    expect(component.pestanaCompletar).toBe('TRAYECTORIA');
    expect(expedienteMock.evolucionarExpediente).not.toHaveBeenCalled();

    // 4. Origen EXTRANJERO sin documento alterno -> bloquea
    component.expediente.generacion = '2022-2026';
    component.cambiarOrigenIdentidad('EXTRANJERO');
    component.documentoAlterno = '12';
    component.guardar();
    expect(expedienteMock.evolucionarExpediente).not.toHaveBeenCalled();
  });

  it('pide confirmación antes de cerrar cuando existen cambios sin guardar en Modo Completar y libera guardando si falla HTTP', async () => {
    await montarModal({
      idExpediente: 'exp-99',
      numControl: '22041100',
      carrera: { idCarrera: 1 },
      estatus: { idEstatus: 1 },
      persona: { nombre: 'Ana', primerApellido: 'López', curp: 'ROGA960229HDGRMN08' },
    });

    component.marcarRequisitosBase(true);
    expect(component.formularioModificado).toBe(true);

    component.intentarCerrarModal();
    expect(notifMock.confirmar).toHaveBeenCalledWith(
      'Cambios pendientes en el expediente',
      expect.any(String),
      expect.any(Function),
      'Cerrar sin guardar',
    );

    // Fallo de red al guardar debe destrabar guardando=false
    expedienteMock.evolucionarExpediente.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    component.guardar();
    expect(component.guardando).toBe(false);
    expect(component.pasoActualGuardado).toBe(0);
  });
});