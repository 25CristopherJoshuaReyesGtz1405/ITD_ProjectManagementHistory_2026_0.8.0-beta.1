import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  CategoriaTicketSoporte,
  PrioridadTicketSoporte,
  EstadoTicketSoporte,
} from '../../IdentidadActiva/Entities/TicketSoporteEntity.js';

export const CATEGORIAS_SOPORTE_VALIDAS: readonly CategoriaTicketSoporte[] = [
  'ESCANER_OCR',
  'PRESTAMOS_OTP',
  'PADRON_EXPEDIENTES',
  'RED_BOVEDA',
  'SUGERENCIA_MEJORA',
];

export const PRIORIDADES_SOPORTE_VALIDAS: readonly PrioridadTicketSoporte[] = [
  'BAJA',
  'MEDIA',
  'ALTA',
  'URGENTE',
];

export const ESTADOS_SOPORTE_VALIDOS: readonly EstadoTicketSoporte[] = [
  'ABIERTO',
  'EN_ATENCION',
  'RESUELTO',
];

export class TelemetriaEstacionDTO {
  @ApiProperty({ example: 'Chrome 130 / Windows 11' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  navegador: string;

  @ApiProperty({ example: '1920x1080' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  resolucion: string;

  @ApiProperty({ example: 16 })
  @IsNumber()
  @Min(0)
  @Max(60000)
  latenciaMs: number;
}

export class CrearTicketSoporteDTO {
  @ApiPropertyOptional({
    enum: CATEGORIAS_SOPORTE_VALIDAS,
    default: 'ESCANER_OCR',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(CATEGORIAS_SOPORTE_VALIDAS, {
    message: `La categoría debe ser una de: ${CATEGORIAS_SOPORTE_VALIDAS.join(', ')}`,
  })
  categoria?: CategoriaTicketSoporte;

  @ApiPropertyOptional({
    enum: PRIORIDADES_SOPORTE_VALIDAS,
    default: 'MEDIA',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(PRIORIDADES_SOPORTE_VALIDAS, {
    message: `La prioridad debe ser una de: ${PRIORIDADES_SOPORTE_VALIDAS.join(', ')}`,
  })
  prioridad?: PrioridadTicketSoporte;

  @ApiProperty({ example: 'Liberación o ajuste de folio en custodia física' })
  @IsString()
  @IsNotEmpty()
  @MinLength(4)
  @MaxLength(180)
  asunto: string;

  @ApiProperty({ example: 'El folio quedó bloqueado tras cambio de turno.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(2000)
  descripcion: string;

  @ApiPropertyOptional({ type: TelemetriaEstacionDTO })
  @IsOptional()
  @ValidateNested()
  @Type(() => TelemetriaEstacionDTO)
  telemetriaEstacion?: TelemetriaEstacionDTO;
}

export class EnviarMensajeSoporteDTO {
  @ApiProperty({ example: 'Folio liberado en custodia física.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(2000)
  texto: string;
}

export class CambiarEstadoTicketSoporteDTO {
  @ApiProperty({ enum: ESTADOS_SOPORTE_VALIDOS })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(ESTADOS_SOPORTE_VALIDOS, {
    message: `El estado debe ser uno de: ${ESTADOS_SOPORTE_VALIDOS.join(', ')}`,
  })
  estado: EstadoTicketSoporte;
}