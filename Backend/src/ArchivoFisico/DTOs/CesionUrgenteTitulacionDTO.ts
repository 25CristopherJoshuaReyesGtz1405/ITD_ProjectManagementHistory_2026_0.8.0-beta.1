import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CesionUrgenteTitulacionDTO {
  @ApiProperty({
    description: 'Número de control del expediente bajo custodia de Titulación',
    example: '22040000',
  })
  @IsString({ message: 'El número de control debe ser una cadena de texto válida.' })
  @IsNotEmpty({ message: 'El número de control es obligatorio.' })
  numControl: string;

  @ApiProperty({
    description: 'Folio activo del trámite de Titulación (ej. TI_2026_0001)',
    example: 'TI_2026_0001',
  })
  @IsString({ message: 'El folio de Titulación debe ser texto.' })
  @IsNotEmpty({ message: 'El folio del trámite de Titulación es obligatorio.' })
  folioTramiteTitulacion: string;

  @ApiProperty({
    description: 'UUID v4 del operador activo de Ventanilla que recibirá la carpeta',
  })
  @IsUUID('4', { message: 'El destinatario debe ser un UUID v4 válido.' })
  @IsNotEmpty({ message: 'Debes seleccionar un operador de Ventanilla destino.' })
  idUsuarioVentanillaDestino: string;

  @ApiProperty({
    description: 'Motivo oficial de la cesión temporal por urgencia',
    example: 'Cotejo Presencial Urgente',
  })
  @IsString({ message: 'El motivo de urgencia debe ser una cadena de texto.' })
  @IsNotEmpty({ message: 'El motivo de urgencia es obligatorio.' })
  @MaxLength(160, { message: 'El motivo no puede exceder los 160 caracteres.' })
  motivoUrgencia: string;

  @ApiPropertyOptional({
    description: 'Indicaciones o justificación forense adicional para bitácora',
  })
  @IsOptional()
  @IsString({ message: 'Las observaciones deben ser texto.' })
  @MaxLength(500, { message: 'Las observaciones no pueden exceder los 500 caracteres.' })
  observaciones?: string;
}