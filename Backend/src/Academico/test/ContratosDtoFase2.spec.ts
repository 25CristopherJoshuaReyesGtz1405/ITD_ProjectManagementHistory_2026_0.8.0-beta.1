import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import {
  ConsultarNotificacionesQueryDTO,
  ParamNotificacionIdDTO,
} from '../../IdentidadActiva/ModuloNotificacion/DTOs/NotificacionDTOs.js';
import {
  ValidarCurpB2BParamDTO,
} from '../ModuloInteroperabilidad/DTOs/InteroperabilidadDTOs.js';
import {
  ProgramarActoProtocolarioDTO,
  AsentarActaEnLibroDTO,
} from '../ModuloTitulacion/DTOs/TitulacionDTOs.js';

describe('Paso 2.3B: Validación Estricta de Contratos DTO (Notificaciones, B2B y Titulación)', () => {
  it('1. Normaliza y acepta una CURP oficial mexicana válida en ValidarCurpB2BParamDTO', async () => {
    const dto = plainToInstance(ValidarCurpB2BParamDTO, {
      curp: '  regc040514hdgynr01  ',
    });

    const errores = await validate(dto);
    expect(errores).toHaveLength(0);
    expect(dto.curp).toBe('REGC040514HDGYNR01');
  });

  it('2. Rechaza una CURP con entidad federativa inválida o longitud incorrecta', async () => {
    const dto = plainToInstance(ValidarCurpB2BParamDTO, {
      curp: 'REGC040514HXXYNR01', // XX no es una entidad federativa válida en RENAPO
    });

    const errores = await validate(dto);
    expect(errores.length).toBeGreaterThan(0);
    expect(errores[0].property).toBe('curp');
  });

  it('3. Valida query de notificaciones convirtiendo tipos y bloqueando límites abusivos (>100)', async () => {
    const valido = plainToInstance(ConsultarNotificacionesQueryDTO, {
      soloNoLeidas: 'true',
      limite: '25',
    });
    expect(await validate(valido)).toHaveLength(0);
    expect(valido.soloNoLeidas).toBe(true);
    expect(valido.limite).toBe(25);

    const abusivo = plainToInstance(ConsultarNotificacionesQueryDTO, {
      limite: '5000',
    });
    const errores = await validate(abusivo);
    expect(errores.length).toBeGreaterThan(0);
    expect(errores[0].property).toBe('limite');
  });

  it('4. Rechaza UUIDs malformados en ParamNotificacionIdDTO', async () => {
    const invalido = plainToInstance(ParamNotificacionIdDTO, {
      idNotificacion: "1' OR '1'='1",
    });
    const errores = await validate(invalido);
    expect(errores.length).toBeGreaterThan(0);
  });

  it('5. Exige al menos 3 sinodales con UUID v4 válido al programar un Acto Protocolario', async () => {
    const incompleto = plainToInstance(ProgramarActoProtocolarioDTO, {
      fechaActo: '2026-12-05T10:00:00.000Z',
      lugarActo: 'Sala de Titulación ITD',
      sinodales: [
        {
          idSinodal: '10c83413-8b60-48af-b65d-0eb4a16172fd',
          cargoJurado: 'PRESIDENTE',
        },
      ],
    });

    const errores = await validate(incompleto);
    expect(errores.length).toBeGreaterThan(0);
    expect(errores[0].property).toBe('sinodales');
  });

  it('6. Valida asentamiento en libro aceptando enteros válidos y normalizando dictamen', async () => {
    const dto = plainToInstance(AsentarActaEnLibroDTO, {
      numeroLibro: '42',
      numeroFoja: '118',
      dictamenJurado: 'mencion_honorifica',
    });

    const errores = await validate(dto);
    expect(errores).toHaveLength(0);
    expect(dto.numeroLibro).toBe(42);
    expect(dto.dictamenJurado).toBe('MENCION_HONORIFICA');
  });
});