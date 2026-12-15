import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Expresión regular oficial de la CURP mexicana (18 caracteres, entidades federativas válidas + homoclave).
 */
export const REGEX_CURP_OFICIAL_MX =
  /^[A-Z][AEIOUX][A-Z]{2}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[HM](AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d$/;

export const REGEX_NUM_CONTROL_ITD = /^[A-Z0-9-]{6,20}$/;

export class ValidarCurpB2BParamDTO {
  @ApiProperty({
    description: 'CURP oficial de 18 caracteres del egresado o sustentante',
    example: 'REGC040514HDGYNR01',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @Matches(REGEX_CURP_OFICIAL_MX, {
    message: 'La CURP proporcionada no cumple con el formato oficial de 18 caracteres de RENAPO.',
  })
  curp: string;
}

export class ConsultaValidacionAcademicaB2BQueryDTO {
  @ApiPropertyOptional({
    description: 'Matrícula institucional opcional para cotejo cruzado',
    example: 'C22040000',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(REGEX_NUM_CONTROL_ITD, {
    message: 'El número de control debe tener entre 6 y 20 caracteres alfanuméricos.',
  })
  numControl?: string;

  @ApiPropertyOptional({
    description: 'Referencia de solicitud del sistema cliente B2B para trazabilidad',
    example: 'REQ-SEP-2026-9081',
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  referenciaExterna?: string;
}