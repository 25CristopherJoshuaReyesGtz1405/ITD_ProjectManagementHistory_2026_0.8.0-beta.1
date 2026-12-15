import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminGobernanzaService } from '../AdminGobernanzaService.js';

describe('Paso 2.3A: Contabilidad Real FinOps RENAPO y Comunicados Persistentes', () => {
  let service: AdminGobernanzaService;

  const mockQbHistorico = {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    getRawOne: vi.fn(),
  };

  const mockFinopsRepo = {
    createQueryBuilder: vi.fn(),
    find: vi.fn(),
    create: vi.fn((data: any) => data),
    save: vi.fn(async (ent: any) => ent),
  };

  const mockUsuarioQb = {
    innerJoin: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    getMany: vi.fn(),
  };

  const mockUsuarioRepo = {
    find: vi.fn(),
    findOne: vi.fn(),
    createQueryBuilder: vi.fn(() => mockUsuarioQb),
  };

  const mockNotifInsertQb = {
    insert: vi.fn().mockReturnThis(),
    into: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue({ identifiers: [] }),
  };

  const mockNotificacionRepo = {
    createQueryBuilder: vi.fn(() => mockNotifInsertQb),
  };

  const mockConfig = {
    get: vi.fn((key: string) =>
      key === 'FINOPS_RENAPO_BOLSA_TOTAL' ? '100' : undefined,
    ),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUsuarioRepo.createQueryBuilder.mockReturnValue(mockUsuarioQb);
    mockNotificacionRepo.createQueryBuilder.mockReturnValue(mockNotifInsertQb);
    mockNotifInsertQb.execute.mockResolvedValue({ identifiers: [] });

    service = Object.create(AdminGobernanzaService.prototype);
    (service as any).finopsRenapoRepo = mockFinopsRepo;
    (service as any).usuarioRepo = mockUsuarioRepo;
    (service as any).notificacionRepo = mockNotificacionRepo;
    (service as any).configService = mockConfig;
    (service as any).logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  });

  it('1. Calcula saldo exacto de tokens FinOps (base + recargas - consumidos) y alerta CRITICA', async () => {
    mockFinopsRepo.createQueryBuilder
      .mockReturnValueOnce({
        ...mockQbHistorico,
        getRawOne: vi.fn().mockResolvedValue({ consumidos: '138', recargados: '50' }),
      })
      .mockReturnValueOnce({
        ...mockQbHistorico,
        getRawOne: vi.fn().mockResolvedValue({ hoy: '4' }),
      });

    mockFinopsRepo.find.mockResolvedValue([]);

    const resumen = await service.obtenerResumenFinopsRenapo();

    expect(resumen.bolsaTotalContratada).toBe(150);
    expect(resumen.tokensConsumidosHistorico).toBe(138);
    expect(resumen.tokensConsumidosHoy).toBe(4);
    expect(resumen.tokensDisponibles).toBe(12);
    expect(resumen.porcentajeDisponible).toBe(8);
    expect(resumen.nivelAlerta).toBe('CRITICA');
  });

  it('2. Persiste comunicados en lote filtrando por ROL:VENTANILLA en PostgreSQL', async () => {
    mockUsuarioQb.getMany.mockResolvedValue([
      { idUsuario: 'u-1', nombreCompleto: 'Francisco Reyes' },
      { idUsuario: 'u-3', nombreCompleto: 'Carlos Ruiz' },
    ]);

    const res = await service.emitirComunicadoGlobalOperadores(
      {
        destinatario: 'ROL:VENTANILLA',
        prioridad: 'ALTA',
        titulo: 'Corte de Bóveda Física',
        mensaje: 'Devolver expedientes antes de las 15:00 hrs.',
      },
      { idUsuario: 'admin-1', nombreCompleto: 'Dra. Niltza González' },
    );

    expect(mockUsuarioQb.where).toHaveBeenCalledWith(
      'UPPER(r.nombre) = :rolBuscado',
      { rolBuscado: 'VENTANILLA' },
    );
    expect(res.totalDestinatariosNotificados).toBe(2);
    expect(res.destinatariosResumen).toEqual(['Francisco Reyes', 'Carlos Ruiz']);

    expect(mockNotifInsertQb.execute).toHaveBeenCalledTimes(1);
    const filasInsertadas = mockNotifInsertQb.values.mock.calls[0][0];
    expect(filasInsertadas).toHaveLength(2);
    expect(filasInsertadas[0].tipoAlerta).toBe('COMUNICADO_URGENTE');
    expect(filasInsertadas[0].leida).toBe(false);
    expect(filasInsertadas[0].usuarioDestino).toEqual({ idUsuario: 'u-1' });
  });

  it('3. Lanza NotFoundException si no existen operadores activos para el destino solicitado', async () => {
    mockUsuarioRepo.findOne.mockResolvedValue(null);

    await expect(
      service.emitirComunicadoGlobalOperadores(
        {
          destinatario: '00000000-0000-4000-8000-000000000000',
          prioridad: 'NORMAL',
          titulo: 'Prueba',
          mensaje: 'Mensaje de prueba',
        },
        { nombreCompleto: 'Administrador' },
      ),
    ).rejects.toThrow(/No se encontraron operadores activos/);
  });
});