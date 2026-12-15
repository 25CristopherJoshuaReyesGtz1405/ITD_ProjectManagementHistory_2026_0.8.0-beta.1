import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as crypto from 'crypto';

import { AdminGobernanzaService } from '../AdminGobernanzaService.js';

describe('Paso 2.2: Rotación x-api-key B2B y Despacho de Correos Transaccionales', () => {
  const hashOriginal = crypto
    .createHash('sha256')
    .update('sigah_b2b_llave_anterior_0001')
    .digest('hex');

  let convenioEnMemoria: any;
  const mockConvenioRepo = {
    findOne: vi.fn(),
    save: vi.fn(),
  };

  const mockCorreoService = {
    encolarCorreoBienvenidaOperador: vi.fn(),
    encolarCorreoKitB2B: vi.fn(),
  };

  let service: AdminGobernanzaService;

  beforeEach(() => {
    vi.clearAllMocks();
    convenioEnMemoria = {
      idConvenio: 'conv-uuid-01',
      nombreEmpresa: 'Dirección General de Profesiones (DGP-SEP)',
      folioOficioLegal: 'CONV-ITD-B2B-2026-01',
      limiteDiarioPeticiones: 2500,
      fechaVencimiento: new Date('2027-12-31T00:00:00.000Z'),
      apiKeyHash: hashOriginal,
      activo: true,
    };

    mockConvenioRepo.findOne.mockResolvedValue(convenioEnMemoria);
    mockConvenioRepo.save.mockImplementation(async (ent: any) => ent);
    mockCorreoService.encolarCorreoKitB2B.mockResolvedValue({
      encolado: true,
      jobId: 'job-b2b-rot-01',
    });

    // Instanciamos el servicio inyectando las dependencias usadas por rotarApiKeyConvenioB2B
    service = Object.create(AdminGobernanzaService.prototype);
    (service as any).convenioRepo = mockConvenioRepo;
    (service as any).correoService = mockCorreoService;
    (service as any).logger = { warn: vi.fn(), log: vi.fn(), error: vi.fn() };
  });

  it('1. Rota la x-api-key, reemplaza el hash SHA-256 en BD y encola el correo con esRotacion=true', async () => {
    const res = await service.rotarApiKeyConvenioB2B(
      'conv-uuid-01',
      {
        motivoRotacion: 'Rotación semestral obligatoria de seguridad B2B.',
        emailDestino: 'TI@SEP.GOB.MX',
        nombreContacto: 'Ing. Roberto Salazar',
      },
      'Dra. Niltza Iracema González García',
      '127.0.0.1',
    );

    expect(res.apiKeyPlanaMostrarUnaSolaVez).toMatch(/^sigah_b2b_[a-f0-9]{48}$/);
    expect(res.kitCorreoEncolado).toBe(true);
    expect(res.emailNotificado).toBe('ti@sep.gob.mx');

    // Verifica que en BD se almacenó el SHA-256 de la nueva llave (nunca la llave plana ni el hash anterior)
    const esperadoSha = crypto
      .createHash('sha256')
      .update(res.apiKeyPlanaMostrarUnaSolaVez, 'utf8')
      .digest('hex');

    expect(convenioEnMemoria.apiKeyHash).toBe(esperadoSha);
    expect(convenioEnMemoria.apiKeyHash).not.toBe(hashOriginal);
    expect(convenioEnMemoria.apiKeyHash).not.toBe(res.apiKeyPlanaMostrarUnaSolaVez);

    // Verifica despacho de correo de rotación
    expect(mockCorreoService.encolarCorreoKitB2B).toHaveBeenCalledTimes(1);
    expect(mockCorreoService.encolarCorreoKitB2B).toHaveBeenCalledWith(
      expect.objectContaining({
        emailDestino: 'ti@sep.gob.mx',
        folioConvenio: 'CONV-ITD-B2B-2026-01',
        apiKeyPlana: res.apiKeyPlanaMostrarUnaSolaVez,
        esRotacion: true,
      }),
    );
  });

  it('2. Permite rotar la llave sin enviar correo cuando no se proporciona emailDestino', async () => {
    const res = await service.rotarApiKeyConvenioB2B(
      'conv-uuid-01',
      {
        motivoRotacion: 'Entrega presencial de credencial en acta física.',
      },
      'Administrador SIGAH',
      '127.0.0.1',
    );

    expect(res.kitCorreoEncolado).toBe(false);
    expect(res.emailNotificado).toBeNull();
    expect(mockCorreoService.encolarCorreoKitB2B).not.toHaveBeenCalled();
  });

  it('3. Lanza NotFoundException si el idConvenio no existe', async () => {
    mockConvenioRepo.findOne.mockResolvedValue(null);

    await expect(
      service.rotarApiKeyConvenioB2B(
        'conv-inexistente',
        { motivoRotacion: 'Intento sobre convenio no registrado.' },
        'Administrador SIGAH',
        '127.0.0.1',
      ),
    ).rejects.toThrow(/No existe ningún convenio B2B/);
  });
});