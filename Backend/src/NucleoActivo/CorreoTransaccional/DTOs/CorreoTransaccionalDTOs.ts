import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const COLA_CORREO_TRANSACCIONAL = 'correo-transaccional-queue';

export type TipoCorreoInstitucional =
  | 'BIENVENIDA_OPERADOR_IAM'
  | 'KIT_INTEGRACION_B2B'
  | 'ROTACION_API_KEY_B2B';

export interface PayloadCorreoBienvenidaOperador {
  emailDestino: string;
  nombreCompleto: string;
  rolAsignado: string;
  departamento: string;
  passwordTemporal: string;
  urlAccesoSistema: string;
}

export interface PayloadCorreoKitB2B {
  emailDestino: string;
  nombreContacto?: string;
  nombreInstitucion: string;
  folioConvenio: string;
  apiKeyPlana: string;
  cuotaDiaria: number;
  fechaVencimiento: string;
  urlBaseApi: string;
  esRotacion?: boolean;
}

export interface JobCorreoTransaccional {
  tipo: TipoCorreoInstitucional;
  destinatario: string;
  asunto: string;
  html: string;
  textoPlano: string;
  metadatosAuditoria: Record<string, string | number>;
}

export class EnviarKitConvenioB2BCorreoDTO {
  @ApiProperty({
    description: 'Correo electrónico oficial del enlace técnico de la dependencia externa',
    example: 'integraciones@dependencia.gob.mx',
  })
  @IsEmail({}, { message: 'El correo del enlace técnico no tiene un formato válido.' })
  @IsNotEmpty()
  emailDestino: string;

  @ApiPropertyOptional({
    description: 'Nombre del responsable técnico receptor',
    example: 'Ing. Roberto Salazar',
  })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  nombreContacto?: string;
}