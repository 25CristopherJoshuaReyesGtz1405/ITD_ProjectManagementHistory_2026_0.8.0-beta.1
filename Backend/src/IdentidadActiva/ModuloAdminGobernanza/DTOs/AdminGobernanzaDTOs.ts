import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsEmail,
  IsIn,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoTitulacion } from '../../../Academico/Constant/FSM_Titulacion.js';

export class CrearOActualizarOperadorAdminDTO {
  @ApiPropertyOptional({
    description: 'Opcional: Si no se envía, el backend crea el usuario en Firebase Auth y obtiene su UID real',
  })
  @IsOptional()
  @IsString()
  uidFirebase?: string;

  @ApiProperty({ description: 'Correo electrónico institucional @itdurango.edu.mx' })
  @IsEmail({}, { message: 'El formato del correo institucional no es válido.' })
  @IsNotEmpty()
  email: string;

  @ApiProperty({ description: 'Nombre completo del operador o funcionario' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombreCompleto: string;

  @ApiProperty({
    description: 'Nombre del Rol: ADMIN, JEFATURA, TITULACION, VENTANILLA, SERVICIO_SOCIAL',
  })
  @IsString()
  @IsNotEmpty()
  rolNombre: string;

  @ApiPropertyOptional({ description: 'Departamento de adscripción' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  departamento?: string;

  @ApiPropertyOptional({ description: 'Nivel de confianza Zero-Trust (0 a 100)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  trustScore?: number;

  @ApiPropertyOptional({
    description: 'Contraseña inicial para crear la cuenta en Firebase Authentication',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  passwordTemporal?: string;

  @ApiPropertyOptional({
    description: 'Si es true (por defecto), envía por correo las credenciales iniciales vía BullMQ',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  enviarCorreoBienvenida?: boolean;
}

export class CambiarEstadoOperadorDTO {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  rolNombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  trustScore?: number;

  @ApiPropertyOptional({ description: 'true para reactivar cuenta, false para aplicar baja lógica' })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departamento?: string;
}

export class ForzarTransicionFsmAdminDTO {
  @ApiProperty({ enum: EstadoTitulacion, description: 'Estado destino autorizado por Jefatura' })
  @IsString()
  @IsNotEmpty()
  estadoDestino: EstadoTitulacion;

  @ApiProperty({ description: 'Motivo jurídico o administrativo obligatorio para la Caja Negra' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  justificacionLegal: string;

  @ApiPropertyOptional({ description: 'Folio de oficio de Comité Académico o Fe de Erratas' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  folioOficioAutorizacion?: string;

  @ApiPropertyOptional({ description: 'Metadatos adicionales a fusionar en pagosConciliados (Libro, Foja, Sínodo, Dispensa SLA)' })
  @IsOptional()
  metadatosOverride?: Record<string, any>;
}

export class AsignarCustodiaNoRepudioAdminDTO {
  @ApiProperty({ description: 'Número de control del expediente a extraer de bóveda' })
  @IsString()
  @IsNotEmpty()
  numControl: string;

  @ApiProperty({ description: 'UUID del operador de Ventanilla o Titulación que recibirá la custodia' })
  @IsString()
  @IsNotEmpty()
  idUsuarioOperadorDestino: string;

  @ApiPropertyOptional({ description: 'ID numérico del motivo de préstamo (Default: 5 = Auditoría de Jefatura)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  idMotivo?: number;

  @ApiPropertyOptional({ description: 'Instrucción oficial de Jefatura para el operador' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacionesJefatura?: string;
}

export class RelevoCustodiaForzosaAdminDTO {
  @ApiProperty({ description: 'ACCIÓN: DEVOLVER_BOVEDA o TRANSFERIR_OPERADOR' })
  @IsString()
  @IsIn(['DEVOLVER_BOVEDA', 'TRANSFERIR_OPERADOR'])
  tipoAccion: 'DEVOLVER_BOVEDA' | 'TRANSFERIR_OPERADOR';

  @ApiProperty({ description: 'Motivo forense del relevo forzoso (ej. Ausencia del operador, Destrabe de Titulación)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  motivoForense: string;

  @ApiPropertyOptional({ description: 'Estado físico de retorno (1=BUENO, 2=REGULAR, 3=DETERIORADO, 4=INCOMPLETO)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  idEstadoConservacionRetorno?: number;

  @ApiPropertyOptional({ description: 'UUID del nuevo operador si tipoAccion === TRANSFERIR_OPERADOR' })
  @IsOptional()
  @IsString()
  idNuevoUsuarioCustodio?: string;
}

export class CrearConvenioB2BAdminDTO {
  @ApiProperty({ description: 'Nombre de la institución o dependencia externa (ej. DGP-SEP, TecNM Central)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombreEmpresa: string;

  @ApiProperty({ description: 'Folio del convenio u oficio jurídico' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  folioOficioLegal: string;

  @ApiProperty({ description: 'Cuota diaria de consultas permitidas' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50000)
  limiteDiarioPeticiones: number;

  @ApiProperty({ description: 'Fecha de vencimiento del convenio en formato ISO (YYYY-MM-DD)' })
  @IsString()
  @IsNotEmpty()
  fechaVencimiento: string;

  @ApiPropertyOptional({
    description: 'Correo del enlace técnico externo para enviar automáticamente el Kit de Integración B2B',
    example: 'integraciones@dependencia.gob.mx',
  })
  @IsOptional()
  @IsEmail({}, { message: 'El correo del enlace técnico B2B no tiene un formato válido.' })
  emailEnlaceTecnico?: string;

  @ApiPropertyOptional({
    description: 'Nombre del responsable técnico que recibirá el Kit B2B',
    example: 'Ing. Roberto Salazar',
  })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  nombreContactoTecnico?: string;
}

export class ActualizarSinodalAdminDTO {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gradoAcademico?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nombreCompleto?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departamento?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  claveEmpleado?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  activo?: boolean;


}

export class SaneamientoIdentidadAdminDTO {
  @ApiProperty({ description: 'Número de control del expediente cuya identidad se va a sanear' })
  @IsString()
  @IsNotEmpty()
  numControl: string;

  @ApiProperty({ description: 'CURP oficial de 18 caracteres' })
  @IsString()
  @IsNotEmpty()
  curpOficial: string;

  @ApiProperty({ description: 'Nombre(s) oficial(es)' })
  @IsString()
  @IsNotEmpty()
  nombre: string;

  @ApiProperty({ description: 'Primer apellido oficial' })
  @IsString()
  @IsNotEmpty()
  primerApellido: string;

  @ApiPropertyOptional({ description: 'Segundo apellido oficial' })
  @IsOptional()
  @IsString()
  segundoApellido?: string;

  @ApiProperty({ description: 'Justificación jurídica de la rectificación registral' })
  @IsString()
  @IsNotEmpty()
  motivoRectificacion: string;
}

export class RotarApiKeyConvenioB2BDTO {
  @ApiProperty({
    description: 'Fundamento normativo u operativo para revocar la llave actual y emitir una nueva',
    example: 'Rotación preventiva semestral solicitada por enlace técnico.',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(10, {
    message: 'El motivo de rotación debe contener al menos 10 caracteres.',
  })
  @MaxLength(400)
  motivoRotacion: string;

  @ApiPropertyOptional({
    description: 'Correo oficial del enlace técnico para despachar la nueva x-api-key y ejemplo cURL',
    example: 'integraciones@dependencia.gob.mx',
  })
  @IsOptional()
  @IsEmail({}, { message: 'El correo destino no tiene un formato válido.' })
  emailDestino?: string;

  @ApiPropertyOptional({
    description: 'Nombre del contacto técnico receptor',
  })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  nombreContacto?: string;
}

export class EmitirComunicadoAdminDTO {
  @ApiProperty({
    description:
      "Destino del comunicado: 'TODOS', 'ROL:VENTANILLA', 'ROL:TITULACION' o el UUID de un usuario específico",
    example: 'TODOS',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  destinatario: string;

  @ApiProperty({ enum: ['ALTA', 'NORMAL'], example: 'ALTA' })
  @IsString()
  @IsIn(['ALTA', 'NORMAL'])
  prioridad: 'ALTA' | 'NORMAL';

  @ApiProperty({ example: 'Cierre de corte diario de bóveda física a las 15:00 hrs' })
  @IsString()
  @IsNotEmpty()
  @MinLength(4)
  @MaxLength(160)
  titulo: string;

  @ApiProperty({
    example: 'Favor de devolver los expedientes físicos en préstamo antes del corte.',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(600)
  mensaje: string;
}

export class RegistrarRecargaBolsaRenapoDTO {
  @ApiProperty({ example: 100, description: 'Cantidad de tokens adicionales adquiridos' })
  @IsInt()
  @Min(1)
  @Max(10000)
  tokensAdicionales: number;

  @ApiProperty({ example: 'Ampliación de cuota Verificamex autorizada por Dirección (Oficio D-2026-44).' })
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(400)
  referenciaOficio: string;
}