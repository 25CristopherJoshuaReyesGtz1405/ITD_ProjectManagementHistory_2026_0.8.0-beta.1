import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsOptional,
  IsObject,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FirmarDocumentoOficialDTO {
  @ApiProperty({ example: 'ACTA-GOB-2026-4821' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  folio: string;

  @ApiProperty({ example: 'ITD-SE-GOB-001' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  codigoFormatoIso: string;

  @ApiProperty({ example: 'ACTA DE GOBERNANZA OPERATIVA Y PADRÓN ZERO-TRUST' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(220)
  tituloDocumento: string;

  @ApiPropertyOptional({ example: 'C22040000' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  referenciaExpediente?: string;

  @ApiPropertyOptional({
    description:
      'Metadatos NO sensibles que serán visibles al escanear el QR público (nunca incluir CURP ni correos)',
    example: { totalOperadores: 8, areaEmisora: 'Servicios Escolares' },
  })
  @IsOptional()
  @IsObject()
  resumenPublico?: Record<string, string | number | boolean>;
}

export class RevocarDocumentoOficialDTO {
  @ApiProperty({
    example: 'Sustituido por corrección de datos en el acta posterior.',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(10, {
    message: 'Debes indicar un fundamento de al menos 10 caracteres para revocar el documento.',
  })
  @MaxLength(500)
  motivoRevocacion: string;
}