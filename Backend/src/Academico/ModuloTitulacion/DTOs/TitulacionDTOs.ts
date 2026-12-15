import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  REGEX_CURP_OFICIAL_MX,
  REGEX_NUM_CONTROL_ITD,
} from '../../ModuloInteroperabilidad/DTOs/InteroperabilidadDTOs.js';
import { EsCurpOficialValida } from '../../utils/ValidadorCurpMx.js';

export class IniciarTramiteTitulacionDTO {
  @ApiProperty({ example: '22040123' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @Matches(REGEX_NUM_CONTROL_ITD, {
    message: 'Número de control inválido.',
  })
  numControl: string;

  @ApiProperty({ example: 'Titulación Integral — Residencia Profesional' })
  @IsString()
  @IsNotEmpty()
  @MinLength(4)
  @MaxLength(160)
  opcionTitulacion: string;

  @ApiPropertyOptional({
    example: 'Sistema Integral de Gestión de Archivos Históricos (SIGAH)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(350)
  nombreProyecto?: string;
}

export class ValidarCurpRenapoDTO {
  @ApiProperty({ example: 'REGC040514HDGYNR05' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @EsCurpOficialValida()
  curp: string;

  @ApiPropertyOptional({
    description: 'Fuerza la validación solo si Jefatura liberó el candado diario FinOps',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  justificacion?: string;
}

export class SinodalDesignadoDTO {
  @ApiProperty({ example: 'a7b4f620-3d21-4c9a-9f88-1b2c3d4e5f6a' })
  @IsUUID('4', { message: 'El ID del sinodal debe ser un UUID v4 válido.' })
  idSinodal: string;

  @ApiProperty({ enum: ['PRESIDENTE', 'SECRETARIO', 'VOCAL', 'SUPLENTE'] })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(['PRESIDENTE', 'SECRETARIO', 'VOCAL', 'SUPLENTE'])
  cargoJurado: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL' | 'SUPLENTE';
}

export class ProgramarActoProtocolarioDTO {
  @ApiProperty({ example: '2026-12-05T10:00:00.000Z' })
  @IsDateString({}, { message: 'La fecha del acto protocolario debe estar en formato ISO 8601.' })
  fechaActo: string;

  @ApiProperty({ example: 'Sala de Titulación • Edificio Administrativo ITD' })
  @IsString()
  @IsNotEmpty()
  @MinLength(4)
  @MaxLength(200)
  lugarActo: string;

  @ApiProperty({ type: [SinodalDesignadoDTO] })
  @IsArray()
  @ArrayMinSize(3, { message: 'El jurado debe contar con al menos 3 sinodales (Presidente, Secretario y Vocal).' })
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => SinodalDesignadoDTO)
  sinodales: SinodalDesignadoDTO[];
}

export class AsentarActaEnLibroDTO {
  @ApiProperty({ example: 42 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9999)
  numeroLibro: number;

  @ApiProperty({ example: 118 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99999)
  numeroFoja: number;

  @ApiProperty({ enum: ['APROBADO', 'APROBADO_UNANIMIDAD', 'MENCION_HONORIFICA', 'SUSPENDIDO'] })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(['APROBADO', 'APROBADO_UNANIMIDAD', 'MENCION_HONORIFICA', 'SUSPENDIDO'])
  dictamenJurado:
    | 'APROBADO'
    | 'APROBADO_UNANIMIDAD'
    | 'MENCION_HONORIFICA'
    | 'SUSPENDIDO';

  @ApiPropertyOptional({ example: 'Acta asentada y cotejada con firmas autógrafas.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  observaciones?: string;
}