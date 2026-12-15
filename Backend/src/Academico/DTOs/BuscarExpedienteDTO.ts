import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  IsISO8601,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class BuscarExpedienteDTO {
  @ApiPropertyOptional({
    description: 'Término de búsqueda: No. Control, CURP, Nombre o Apellidos (tolerante a acentos)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  termino?: string;

  @ApiPropertyOptional({ description: 'Filtrar por el ID numérico de la carrera' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El identificador de carrera debe ser un número entero.' })
  id_carrera?: number;

  @ApiPropertyOptional({ description: 'Filtrar por ID de estatus del expediente' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  id_estatus?: number;

  @ApiPropertyOptional({ description: 'Filtrar por generación (ej. 2020-2024)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  generacion?: string;

  @ApiPropertyOptional({ description: 'Número de página (1-based)', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  pagina?: number = 1;

  @ApiPropertyOptional({ description: 'Registros por página (máx. 100)', default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: 'El límite máximo permitido por consulta es de 100 expedientes.' })
  limite?: number = 50;

  @ApiPropertyOptional({
    description: 'Cursor Keyset (ISO timestamp de fechaCreacion del último registro recibido)',
  })
  @IsOptional()
  @IsISO8601()
  cursorFecha?: string;

  @ApiPropertyOptional({
    description: 'Cursor Keyset (UUID del último expediente recibido para desempate exacto)',
  })
  @IsOptional()
  @IsUUID('4')
  cursorId?: string;
}