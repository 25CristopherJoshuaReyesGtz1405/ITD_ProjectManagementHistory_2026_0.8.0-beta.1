import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fsPromises from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

import { CircuitBreakerService } from '../../Resiliencia/CircuitBreakerService.js';
import { InteligenciaDmaicService } from '../ModuloMonitoreo/InteligenciaDmaicService.js';
import { TelemetriaHttpService } from '../ModuloMonitoreo/TelemetriaHttpService.js';


describe('Paso 4.3: Circuit Breaker, Reconciliación SHA-256 y Calidad DMAIC', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'sigah-43-'));
  });

  afterEach(async () => {
    await fsPromises.rm(tmpDir, { recursive: true, force: true });
  });

  it('1. CircuitBreaker abre el circuito tras 3 fallos consecutivos y permite reset manual', async () => {
    const cb = new CircuitBreakerService();

    for (let i = 0; i < 3; i++) {
      await expect(
        cb.ejecutar('VERIFICAMEX_RENAPO', async () => {
          throw new Error('ECONNRESET');
        }),
      ).rejects.toThrow('ECONNRESET');
    }

    // 4ta llamada debe fallar rápido sin invocar la operación externa
    const spyOp = vi.fn();
    await expect(cb.ejecutar('VERIFICAMEX_RENAPO', spyOp)).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(spyOp).not.toHaveBeenCalled();

    const snapAbierto = cb.obtenerEstadoCircuitos().find((c) => c.canal === 'VERIFICAMEX_RENAPO');
    expect(snapAbierto?.estado).toBe('OPEN');
    expect(snapAbierto?.rechazosCircuitoAbierto).toBe(1);

    // Reset manual por Jefatura
    const snapCerrado = cb.reiniciarCircuito('VERIFICAMEX_RENAPO');
    expect(snapCerrado.estado).toBe('CLOSED');
    expect(snapCerrado.fallosConsecutivos).toBe(0);
  });

  it('2. Reconciliación Forense detecta archivos ÍNTEGROS, CORRUPTOS por SHA-256 y DESAPARECIDOS', async () => {
    const archivoOk = path.join(tmpDir, 'ok.pdf');
    const archivoCorrupto = path.join(tmpDir, 'alterado.pdf');
    const archivoAusente = path.join(tmpDir, 'no_existe.pdf');

    await fsPromises.writeFile(archivoOk, Buffer.from('%PDF-1.4 INTEGRO'));
    await fsPromises.writeFile(archivoCorrupto, Buffer.from('%PDF-1.4 MODIFICADO'));

    const hashOk = crypto.createHash('sha256').update('%PDF-1.4 INTEGRO').digest('hex');
    const hashFalso = 'f'.repeat(64);

    const mockDataSource: any = {
      query: vi
        .fn()
        .mockResolvedValueOnce([{ total: 3 }])
        .mockResolvedValueOnce([
          {
            idArchivo: 'a1',
            numControl: '22040001',
            nombreOriginal: 'ok.pdf',
            rutaLocal: archivoOk,
            hashSha256: hashOk,
          },
          {
            idArchivo: 'a2',
            numControl: '22040002',
            nombreOriginal: 'alterado.pdf',
            rutaLocal: archivoCorrupto,
            hashSha256: hashFalso,
          },
          {
            idArchivo: 'a3',
            numControl: '22040003',
            nombreOriginal: 'no_existe.pdf',
            rutaLocal: archivoAusente,
            hashSha256: hashOk,
          },
        ]),
    };

    const service = new InteligenciaDmaicService(
      mockDataSource,
      new TelemetriaHttpService(),
      new CircuitBreakerService(),
    );

    const rep = await service.ejecutarReconciliacionBoveda(10);
    expect(rep.integros).toBe(1);
    expect(rep.corruptosHash).toBe(1);
    expect(rep.desaparecidosDisco).toBe(1);
    expect(rep.veredicto).toBe('CRITICO');
    expect(rep.hallazgos).toHaveLength(2);
  });

  it('3. Calcula Data Quality Score ponderado y escala Sigma conforme a DPMO', async () => {
    const mockDataSource: any = {
      query: vi
        .fn()
        .mockResolvedValueOnce([
          {
            total: 100,
            pct_identidad: 100,
            pct_topografia: 80,
            pct_digital: 90,
            pct_metadatos: 100,
          },
        ])
        .mockResolvedValueOnce([
          {
            idExpediente: 'exp-1',
            numControl: '22040100',
            titular: 'Ana López',
            carrera: 'Ing. Sistemas',
            ok_identidad: true,
            ok_topografia: false,
            ok_digital: false,
            ok_metadatos: true,
          },
        ]),
    };

    const service = new InteligenciaDmaicService(
      mockDataSource,
      new TelemetriaHttpService(),
      new CircuitBreakerService(),
    );

    const dq = await service.obtenerDataQualityScore(10);
    // 100*0.30 + 90*0.30 + 80*0.25 + 100*0.15 = 30 + 27 + 20 + 15 = 92
    expect(dq.scoreGlobalPct).toBe(92);
    expect(dq.clasificacion).toBe('ESTABLE');
    expect(dq.saneamientoRapido[0].brechas).toEqual([
      'Sin PDF sellado SHA-256',
      'Sin ubicación topográfica',
    ]);
    expect(service.calcularNivelSigmaAprox(2)).toBe(6.0);
    expect(service.calcularNivelSigmaAprox(5000)).toBe(4.0);
  });
});