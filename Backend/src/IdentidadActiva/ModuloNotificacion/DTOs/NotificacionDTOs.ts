import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ConsultarNotificacionesQueryDTO {
  @ApiPropertyOptional({
    description: 'Filtra únicamente las alertas pendientes de lectura',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.toLowerCase() === 'true';
    return false;
  })
  @IsBoolean()
  soloNoLeidas?: boolean;

  @ApiPropertyOptional({
    description: 'Cantidad máxima de alertas a recuperar (protección de memoria)',
    default: 30,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;
}

export class ParamNotificacionIdDTO {
  @ApiProperty({
    description: 'UUID v4 de la notificación a marcar como leída',
    example: '10c83413-8b60-48af-b65d-0eb4a16172fd',
  })
  @IsUUID('4', { message: 'El identificador de notificación debe ser un UUID v4 válido.' })
  idNotificacion: string;
}