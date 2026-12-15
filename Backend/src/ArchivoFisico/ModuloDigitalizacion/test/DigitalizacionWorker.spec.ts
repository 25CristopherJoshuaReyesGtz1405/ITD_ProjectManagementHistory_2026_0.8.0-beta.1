import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fsPromises from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import * as crypto from 'crypto';

const { mockRename, fsReal } = vi.hoisted(() => ({
  mockRename: vi.fn(),
  fsReal: { rename: null as any },
}));

vi.mock('fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs/promises')>();
  fsReal.rename = actual.rename;
  return {
    ...actual,
    default: {
      ...actual,
      rename: (...args: any[]) => mockRename(...args),
    },
    rename: (...args: any[]) => mockRename(...args),
  };
});

import { DigitalizacionWorker } from '../DigitalizacionWorker.js';

describe('DigitalizacionWorker: Resiliencia EXDEV, SHA-256 real e Idempotencia', () => {
  let tmpRoot: string;
  let worker: DigitalizacionWorker;

  const mockDriveService = {};
  const mockExpedienteService = {
    extraerTextoYGuardar: vi.fn().mockResolvedValue(undefined),
  };
  const mockArchivoRepo = {
    findOne: vi.fn(),
    create: vi.fn((data: any) => ({ idArchivo: 'arch-uuid-01', ...data })),
    save: vi.fn(async (ent: any) => ent),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockRename.mockReset();
    mockRename.mockImplementation((oldP: any, newP: any) => fsReal.rename(oldP, newP));

    tmpRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'sigah-worker-'));

    const mockConfigService: any = {
      get: vi.fn((key: string, def: string) =>
        key === 'STORAGE_HOT_PATH' ? path.join(tmpRoot, 'boveda_test') : def,
      ),
    };

    worker = new DigitalizacionWorker(
      mockDriveService as any,
      mockExpedienteService as any,
      mockConfigService,
      mockArchivoRepo as any,
    );
  });

  afterEach(async () => {
    await fsPromises.rm(tmpRoot, { recursive: true, force: true });
  });

  it('1. Recupera automáticamente de EXDEV copiando de forma atómica y calculando SHA-256 real', async () => {
    const contenidoPdf = Buffer.from('%PDF-1.4\nContenido de prueba SIGAH ITD\n%%EOF');
    const hashEsperado = crypto.createHash('sha256').update(contenidoPdf).digest('hex');

    const rutaTemporal = path.join(tmpRoot, 'temp_123.pdf');
    await fsPromises.writeFile(rutaTemporal, contenidoPdf);

    mockArchivoRepo.findOne.mockResolvedValue(null);

    // Simula EXDEV únicamente en el primer rename (temp -> bóveda)
    mockRename.mockImplementationOnce(async () => {
      const err: any = new Error('EXDEV: cross-device link not permitted');
      err.code = 'EXDEV';
      throw err;
    });

    const res = await worker.process({
      id: 'job-exdev-1',
      data: {
        idExpediente: 'exp-001',
        idTipoArchivo: 1,
        idUsuarioSube: 'user-001',
        rutaTemporal,
        nombreOriginal: 'CERTIFICADO_TEST.pdf',
      },
    } as any);

    expect(mockRename).toHaveBeenCalledTimes(2); // 1 fallido EXDEV + 1 atómico .tmp -> destino
    expect(res.status).toBe('completado');
    expect(res.hashSha256).toBe(hashEsperado);

    // Confirma que el archivo llegó íntegro al destino y el temporal se limpió
// Confirma que el archivo llegó íntegro al destino con sharding de 2 niveles (e0/01/exp-001)
    const rutaFinalEsperada = path.join(
      tmpRoot,
      'boveda_test',
      'e0',
      '01',
      'exp-001',
      'CERTIFICADO_TEST.pdf',
    );
    const bytesDestino = await fsPromises.readFile(rutaFinalEsperada);
    expect(bytesDestino.equals(contenidoPdf)).toBe(true);
    await expect(fsPromises.access(rutaTemporal)).rejects.toThrow();

    expect(mockArchivoRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        hashSha256: hashEsperado,
        pesoBytes: String(contenidoPdf.length),
      }),
    );
    expect(mockExpedienteService.extraerTextoYGuardar).toHaveBeenCalledWith(
      'arch-uuid-01',
      rutaFinalEsperada,
    );
  });

  it('2. Es idempotente si BullMQ reintenta después de haber movido el PDF y guardado en BD', async () => {
    const contenidoPdf = Buffer.from('%PDF-1.4\nPDF ya movido en intento 1\n%%EOF');
    const dirDestino = path.join(tmpRoot, 'boveda_test', 'e0', '02', 'exp-002');
    await fsPromises.mkdir(dirDestino, { recursive: true });
    await fsPromises.writeFile(path.join(dirDestino, 'ACTA.pdf'), contenidoPdf);

    mockArchivoRepo.findOne.mockResolvedValue({
      idArchivo: 'arch-existente-99',
      hashSha256: 'calculo_pendiente',
    });

    const res = await worker.process({
      id: 'job-retry-2',
      data: {
        idExpediente: 'exp-002',
        idTipoArchivo: 1,
        idUsuarioSube: 'user-001',
        rutaTemporal: path.join(tmpRoot, 'ya_no_existe.pdf'),
        nombreOriginal: 'ACTA.pdf',
      },
    } as any);

    expect(res.status).toBe('completado');
    expect(res.idArchivo).toBe('arch-existente-99');
    expect(mockArchivoRepo.create).not.toHaveBeenCalled();
    expect(mockExpedienteService.extraerTextoYGuardar).toHaveBeenCalledWith(
      'arch-existente-99',
      expect.stringContaining('ACTA.pdf'),
    );
  });
});