import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { getMetadataArgsStorage } from 'typeorm';

import { BuscarExpedienteDTO } from '../DTOs/BuscarExpedienteDTO.js';
import { CrearPersonaDTO } from '../../IdentidadActiva/DTOs/CrearPersonaDTO.js';
import { ArchivoDigitalEntity } from '../../ArchivoFisico/Entities/ArchivoDigitalEntity.js';
import { ExpedienteService } from '../ModuloExpediente/ExpedienteService.js';

describe('Paso 4.1: Escalamiento BD (+60k), Datos Históricos y Búsqueda Híbrida OCR', () => {
  it('1. Bloquea límites abusivos (>100) en BuscarExpedienteDTO y acepta cursores Keyset', async () => {
    const abusivo = plainToInstance(BuscarExpedienteDTO, { limite: '500' });
    const errAbusivo = await validate(abusivo);
    expect(errAbusivo.some((e) => e.property === 'limite')).toBe(true);

    const valido = plainToInstance(BuscarExpedienteDTO, {
      termino: 'garcia',
      pagina: '2',
      limite: '50',
      cursorFecha: '2026-11-24T12:00:00.000Z',
      cursorId: '5a8f567c-6c09-4f58-999a-28e4a5775656',
    });
    expect(await validate(valido)).toHaveLength(0);
  });

  it('2. Permite registrar egresados históricos previos a 1996 sin CURP, pero la exige en NACIONAL_CON_CURP', async () => {
    const historico = plainToInstance(CrearPersonaDTO, {
      origenIdentidad: 'HISTORICO_SIN_CURP',
      nombre: 'José',
      primerApellido: 'García',
      documentoAlterno: 'ACTA-1982-0041',
    });
    expect(await validate(historico)).toHaveLength(0);

    const nacionalSinCurp = plainToInstance(CrearPersonaDTO, {
      nombre: 'María',
      primerApellido: 'López',
    });
    const errores = await validate(nacionalSinCurp);
    expect(errores.some((e) => e.property === 'curp')).toBe(true);
  });

  it('3. Mantiene select: false en ArchivoDigitalEntity.contenidoTexto para proteger RAM en listados', () => {
    const columnaOcr = getMetadataArgsStorage().columns.find(
      (c) => c.target === ArchivoDigitalEntity && c.propertyName === 'contenidoTexto',
    );
    expect(columnaOcr?.options?.select).toBe(false);
  });

  it('4. buscarPorContenidoOCR devuelve relevancia y fragmento resaltado (<mark>)', async () => {
    const mockDataSource: any = {
      query: vi.fn().mockResolvedValue([
        {
          idExpediente: 'exp-1',
          numControl: '22040123',
          nombre: 'Cristopher',
          primerApellido: 'Reyes',
          idArchivo: 'arch-1',
          nombreOriginal: 'CERTIFICADO.pdf',
          relevancia: '0.7854',
          fragmentoResaltado: '...otorga <mark>mención</mark> <mark>honorífica</mark>...',
        },
      ]),
    };

    const service = new ExpedienteService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { get: vi.fn() } as any,
      mockDataSource,
    );

    const res = await service.buscarPorContenidoOCR('mención honorífica');
    expect(res.coincidenciasEncontradas).toBe(1);
    expect(res.resultados[0].fragmentoResaltado).toContain('<mark>');
    expect(res.resultados[0].relevancia).toBe(0.7854);
  });
});