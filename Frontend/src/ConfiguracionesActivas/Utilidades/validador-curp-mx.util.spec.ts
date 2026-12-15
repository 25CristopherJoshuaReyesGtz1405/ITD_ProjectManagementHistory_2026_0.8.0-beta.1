import { FormControl } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import {
  validarCurpMatematicaUi,
  curpMatematicaValidator,
} from './validador-curp-mx.util';

describe('Validador Matemático CURP MX (Protección FinOps RENAPO)', () => {
  it('acepta y normaliza una CURP válida del siglo XX (año bisiesto 1996)', () => {
    const res = validarCurpMatematicaUi('  roga960229hdgrmn08  ');
    expect(res.valida).toBe(true);
    expect(res.curpNormalizada).toBe('ROGA960229HDGRMN08');
    expect(res.digitoEsperado).toBe(8);
  });

  it('acepta una CURP válida del siglo XXI (año bisiesto 2000 con homoclave letra A)', () => {
    const res = validarCurpMatematicaUi('HEML000229MDGTRNA2');
    expect(res.valida).toBe(true);
    expect(res.digitoEsperado).toBe(2);
  });

  it('rechaza 29 de febrero de 1900 (siglo XX no bisiesto con homoclave dígito 0)', () => {
    const res = validarCurpMatematicaUi('HEML000229MDGTRN02');
    expect(res.valida).toBe(false);
    expect(res.motivo).toContain('Fecha de nacimiento inexistente');
  });

  it('rechaza longitud distinta de 18 caracteres', () => {
    const res = validarCurpMatematicaUi('GOPJ040514HDGR');
    expect(res.valida).toBe(false);
    expect(res.motivo).toContain('18 caracteres');
  });

  it('rechaza entidad federativa inexistente (ej. XX)', () => {
    const res = validarCurpMatematicaUi('GOPJ040514HXXRSNA5');
    expect(res.valida).toBe(false);
    expect(res.motivo).toContain('entidad federativa inválida');
  });

  it('detecta dígito verificador alterado y calcula el dígito esperado', () => {
    const res = validarCurpMatematicaUi('ROGA960229HDGRMN09');
    expect(res.valida).toBe(false);
    expect(res.digitoEsperado).toBe(8);
    expect(res.motivo).toContain('se esperaba "8"');
  });

  it('curpMatematicaValidator() permite vacío (delegado a Validators.required) y bloquea CURP inválida', () => {
    const validator = curpMatematicaValidator();

    expect(validator(new FormControl(''))).toBeNull();
    expect(validator(new FormControl('GOPJ040514HDGRSNA5'))).toBeNull();

    const error = validator(new FormControl('GOPJ040514HDGRSNA9'));
    expect(error).not.toBeNull();
    expect(error?.['curpMatematica']).toContain('Dígito verificador inválido');
  });
});