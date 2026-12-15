import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const REGEX_CURP_MX =
  /^[A-Z][AEIOUX][A-Z]{2}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[HM](AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d$/;
const DICCIONARIO_RENAPO = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';

export interface DiagnosticoCurpUi {
  valida: boolean;
  curpNormalizada: string;
  motivo?: string;
  digitoEsperado?: number;
}

export function validarCurpMatematicaUi(curpRaw: string): DiagnosticoCurpUi {
  const curp = String(curpRaw || '').trim().toUpperCase();
  if (curp.length !== 18) {
    return { valida: false, curpNormalizada: curp, motivo: 'Debe contener 18 caracteres.' };
  }
  if (!REGEX_CURP_MX.test(curp)) {
    return { valida: false, curpNormalizada: curp, motivo: 'Formato o entidad federativa inválida.' };
  }

  const anio2 = Number(curp.slice(4, 6));
  const mes = Number(curp.slice(6, 8));
  const dia = Number(curp.slice(8, 10));
  const anioCompleto = /[A-Z]/.test(curp[16]) ? 2000 + anio2 : 1900 + anio2;
  const f = new Date(Date.UTC(anioCompleto, mes - 1, dia));
  if (f.getUTCFullYear() !== anioCompleto || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== dia) {
    return { valida: false, curpNormalizada: curp, motivo: 'Fecha de nacimiento inexistente en el calendario.' };
  }

  let suma = 0;
  for (let i = 0; i < 17; i++) {
    const idx = DICCIONARIO_RENAPO.indexOf(curp[i]);
    if (idx === -1) return { valida: false, curpNormalizada: curp, motivo: 'Carácter no permitido.' };
    suma += idx * (18 - i);
  }
  const digitoEsperado = 10 - (suma % 10) === 10 ? 0 : 10 - (suma % 10);
  if (digitoEsperado !== Number(curp[17])) {
    return {
      valida: false,
      curpNormalizada: curp,
      digitoEsperado,
      motivo: `Dígito verificador inválido (pos. 18): se esperaba "${digitoEsperado}". Evita consumir un token RENAPO.`,
    };
  }

  return { valida: true, curpNormalizada: curp, digitoEsperado };
}

export function curpMatematicaValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = String(control.value || '').trim();
    if (!valor) return null;
    const check = validarCurpMatematicaUi(valor);
    return check.valida ? null : { curpMatematica: check.motivo };
  };
}