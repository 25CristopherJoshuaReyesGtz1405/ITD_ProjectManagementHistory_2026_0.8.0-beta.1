import {
  IsString,
  Length,
  IsOptional,
  Matches,
  IsIn,
  IsNotEmpty,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CrearPersonaDTO {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn(['NACIONAL_CON_CURP', 'HISTORICO_SIN_CURP', 'EXTRANJERO'], {
    message: 'El origen de identidad debe ser NACIONAL_CON_CURP, HISTORICO_SIN_CURP o EXTRANJERO.',
  })
  origenIdentidad?: 'NACIONAL_CON_CURP' | 'HISTORICO_SIN_CURP' | 'EXTRANJERO';

  @ValidateIf(
    (o: CrearPersonaDTO) =>
      !o.origenIdentidad || o.origenIdentidad === 'NACIONAL_CON_CURP' || Boolean(o.curp),
  )
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString({ message: 'La CURP debe ser una cadena de texto.' })
  @IsNotEmpty({ message: 'La CURP es obligatoria para personas con origen NACIONAL_CON_CURP.' })
  @Length(18, 18, { message: 'La CURP debe tener exactamente 18 caracteres.' })
  @Matches(/^[A-Z]{4}[0-9]{6}[H,M][A-Z]{5}[A-Z0-9]{2}$/, {
    message: 'El formato de la CURP es inválido según la normatividad mexicana.',
  })
  curp?: string;

  @IsOptional()
  @IsString()
  @Length(3, 40, { message: 'El documento alterno debe tener entre 3 y 40 caracteres.' })
  documentoAlterno?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString({ message: 'El RFC debe ser una cadena de texto.' })
  @Length(13, 13, { message: 'El RFC (Personas Físicas) debe tener exactamente 13 caracteres.' })
  rfc?: string;

  @IsString({ message: 'El nombre debe ser una cadena de texto.' })
  @IsNotEmpty({ message: 'El nombre es obligatorio.' })
  @Length(2, 100, { message: 'El nombre debe tener entre 2 y 100 caracteres.' })
  nombre: string;

  @IsString({ message: 'El primer apellido debe ser una cadena de texto.' })
  @IsNotEmpty({ message: 'El primer apellido es obligatorio.' })
  @Length(2, 50, { message: 'El primer apellido debe tener entre 2 y 50 caracteres.' })
  primerApellido: string;

  @IsOptional()
  @IsString({ message: 'El segundo apellido debe ser una cadena de texto.' })
  @Length(1, 50, { message: 'El segundo apellido debe tener entre 1 y 50 caracteres.' })
  segundoApellido?: string;

  @IsOptional()
  @IsString()
  @IsIn(['M', 'F', 'O'], {
    message: 'El género no es válido. Opciones permitidas: M (Masculino), F (Femenino), O (Otro).',
  })
  genero?: string;
}