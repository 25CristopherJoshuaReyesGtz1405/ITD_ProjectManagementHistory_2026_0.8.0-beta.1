import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';
import { REGEX_CURP_OFICIAL_MX } from '../ModuloInteroperabilidad/DTOs/InteroperabilidadDTOs.js';

const DICCIONARIO_RENAPO = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';

export interface ResultadoValidacionCurp {
  valida: boolean;
  curpNormalizada: string;
  motivo?: string;
  digitoEsperado?: number;
}

export function calcularDigitoVerificadorCurp(curp17: string): number {
  const prefijo = curp17.trim().toUpperCase();
  if (prefijo.length !== 17) return -1;

  let suma = 0;
  for (let i = 0; i < 17; i++) {
    const valor = DICCIONARIO_RENAPO.indexOf(prefijo[i]);
    if (valor === -1) return -1;
    suma += valor * (18 - i);
  }
  const digito = 10 - (suma % 10);
  return digito === 10 ? 0 : digito;
}

export function validarCurpMatematicaMx(curpRaw: string): ResultadoValidacionCurp {
  const curp = String(curpRaw || '').trim().toUpperCase();

  if (curp.length !== 18) {
    return {
      valida: false,
      curpNormalizada: curp,
      motivo: 'La CURP debe tener exactamente 18 caracteres.',
    };
  }

  if (!REGEX_CURP_OFICIAL_MX.test(curp)) {
    return {
      valida: false,
      curpNormalizada: curp,
      motivo: 'Estructura, sexo o entidad federativa inválida conforme a RENAPO.',
    };
  }

  // Validar fecha calendario real (posiciones 4..9 = AAMMDD) usando diferenciador de siglo (pos. 17)
  const anio2 = Number(curp.slice(4, 6));
  const mes = Number(curp.slice(6, 8));
  const dia = Number(curp.slice(8, 10));
  const diferenciadorSiglo = curp[16];
  const anioCompleto = /[A-Z]/.test(diferenciadorSiglo) ? 2000 + anio2 : 1900 + anio2;

  const fecha = new Date(Date.UTC(anioCompleto, mes - 1, dia));
  const fechaValida =
    fecha.getUTCFullYear() === anioCompleto &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia;

  if (!fechaValida) {
    return {
      valida: false,
      curpNormalizada: curp,
      motivo: `La fecha de nacimiento codificada (${curp.slice(4, 10)}) no existe en el calendario.`,
    };
  }

  // Validar dígito verificador matemático oficial (posición 18)
  const digitoEsperado = calcularDigitoVerificadorCurp(curp.slice(0, 17));
  const digitoRecibido = Number(curp[17]);

  if (digitoEsperado !== digitoRecibido) {
    return {
      valida: false,
      curpNormalizada: curp,
      digitoEsperado,
      motivo: `Error de dígito verificador (pos. 18): se esperaba "${digitoEsperado}" y se recibió "${curp[17]}". Verifica si hay un error de captura antes de consultar RENAPO.`,
    };
  }

  return { valida: true, curpNormalizada: curp, digitoEsperado };
}

export function EsCurpOficialValida(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'esCurpOficialValida',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string') return false;
          return validarCurpMatematicaMx(value).valida;
        },
        defaultMessage(args: ValidationArguments) {
          const check = validarCurpMatematicaMx(String(args.value || ''));
          return check.motivo || 'La CURP no supera la validación matemática de RENAPO.';
        },
      },
    });
  };
}