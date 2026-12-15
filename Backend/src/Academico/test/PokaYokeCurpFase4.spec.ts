import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  calcularDigitoVerificadorCurp,
  validarCurpMatematicaMx,
} from '../utils/ValidadorCurpMx.js';
import { ValidarCurpRenapoDTO } from '../ModuloTitulacion/DTOs/TitulacionDTOs.js';

describe('Paso 4.2: Poka-Yoke Matemático de CURP (Protección FinOps RENAPO)', () => {
  it('1. Calcula y valida correctamente el dígito verificador oficial (pos. 18)', () => {
    expect(calcularDigitoVerificadorCurp('REGC040514HDGYNR0')).toBe(5);
    expect(validarCurpMatematicaMx('REGC040514HDGYNR05').valida).toBe(true);
  });

  it('2. Detiene a costo $0 una CURP con dígito verificador alterado', async () => {
    const dto = plainToInstance(ValidarCurpRenapoDTO, {
      curp: 'regc040514hdgynr01', // Dígito erróneo (debe ser 5)
    });
    const errores = await validate(dto);
    expect(errores.length).toBeGreaterThan(0);
    expect(validarCurpMatematicaMx(dto.curp).digitoEsperado).toBe(5);
  });

  it('3. Rechaza fechas calendario inexistentes (ej. 30 de febrero) y acepta bisiestos reales', () => {
    const fechaImposible = validarCurpMatematicaMx('REGC040230HDGYNR00');
    expect(fechaImposible.valida).toBe(false);
    expect(fechaImposible.motivo).toContain('no existe en el calendario');

    const bisiestoPrefijo = 'REGC040229HDGYNRA'; // 29 feb 2004 (siglo XXI por 'A')
    const dv = calcularDigitoVerificadorCurp(bisiestoPrefijo);
    expect(validarCurpMatematicaMx(`${bisiestoPrefijo}${dv}`).valida).toBe(true);
  });
});