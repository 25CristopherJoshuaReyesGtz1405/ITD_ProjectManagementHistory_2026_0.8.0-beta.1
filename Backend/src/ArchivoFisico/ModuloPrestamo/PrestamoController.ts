import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';

import { PrestamoService } from './PrestamoService.js';
import { UsuarioEntity } from '../../IdentidadActiva/Entities/UsuarioEntity.js';
import { SolicitarPrestamoDTO } from '../DTOs/SolicitarPrestamoDTO.js';
import { EntregarExpedienteDTO } from '../DTOs/EntregarExpedienteDTO.js';
import { RegenerarOtpDTO } from '../DTOs/RegenerarOtpDTO.js';
import { DevolverExpedienteDTO } from '../DTOs/DevolverExpedienteDTO.js';
import { CesionUrgenteTitulacionDTO } from '../DTOs/CesionUrgenteTitulacionDTO.js';

@ApiTags('Gestión de Archivo Físico')
@ApiBearerAuth()
@Controller('api/v3/archivo-fisico/prestamos')
export class PrestamoController {
  constructor(
    private readonly prestamoService: PrestamoService,
    @InjectRepository(UsuarioEntity)
    private readonly usuarioRepo: Repository<UsuarioEntity>,
  ) {}

  private async resolverUsuarioSesion(req: any): Promise<UsuarioEntity> {
    const idUsuario = req.user?.idUsuario;
    const email = req.user?.email;

    if (!idUsuario && !email) {
      throw new UnauthorizedException(
        'Token inválido: no se detectó la firma criptográfica del operador.',
      );
    }

    const usuario = await this.usuarioRepo.findOne({
      where: idUsuario
        ? { idUsuario, fechaBaja: IsNull() }
        : { email, fechaBaja: IsNull() },
      relations: { rol: true },
    });

    if (!usuario) {
      throw new UnauthorizedException(
        'El operador autenticado no existe o fue dado de baja en el padrón institucional.',
      );
    }

    return usuario;
  }

  private extraerIpOrigen(req: any): string {
    const forwarded = req.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket?.remoteAddress || '127.0.0.1';
  }

  @Get('operadores-ventanilla')
  @ApiOperation({
    summary: 'Titulación/Admin: Listar operadores activos de Ventanilla para cesión urgente',
  })
  async listarOperadoresVentanilla(@Req() req: any) {
    const usuarioEmisor = await this.resolverUsuarioSesion(req);
    const data = await this.prestamoService.listarOperadoresVentanillaDestino(usuarioEmisor);
    return { status: 'success', total: data.length, data };
  }

  @Post('cesion-urgente-titulacion')
  @ApiOperation({
    summary:
      'Titulación/Admin: Ceder temporalmente a Ventanilla un expediente en trámite de Titulación con No Repudio OTP',
  })
  async cederExpedienteUrgente(
    @Body() dto: CesionUrgenteTitulacionDTO,
    @Req() req: any,
  ) {
    const usuarioEmisor = await this.resolverUsuarioSesion(req);
    const data = await this.prestamoService.cederExpedienteUrgenteAVentanilla(
      dto,
      usuarioEmisor,
      this.extraerIpOrigen(req),
    );
    return { status: 'success', data };
  }

  @Post('solicitar')
  @ApiOperation({ summary: 'Generar solicitud de préstamo con OTP Dinámico' })
  async solicitarPrestamo(@Body() dto: SolicitarPrestamoDTO, @Req() req: any) {
    const usuarioFirma = await this.resolverUsuarioSesion(req);
    const resultado = await this.prestamoService.solicitarPrestamo(
      dto,
      usuarioFirma.idUsuario,
      usuarioFirma.rol?.nombre,
    );
    return { status: 'success', data: resultado };
  }

  @Post('entregar')
  @ApiOperation({
    summary: 'Validar OTP y activar custodia física (Transición a EN CUSTODIA)',
  })
  async entregarExpediente(@Body() dto: EntregarExpedienteDTO, @Req() req: any) {
    const usuarioEjecutor = await this.resolverUsuarioSesion(req);
    const resultado = await this.prestamoService.entregarExpedienteFisico(
      dto,
      usuarioEjecutor,
    );
    return { status: 'success', data: resultado };
  }

  @Get('mis-activos')
  @ApiOperation({
    summary: 'Obtener los préstamos activos (Solicitados o En Custodia) del usuario actual',
  })
  async obtenerMisPrestamos(@Req() req: any) {
    const usuario = await this.resolverUsuarioSesion(req);
    const prestamos = await this.prestamoService.obtenerMisPrestamosActivos(
      usuario.idUsuario,
    );
    return {
      status: 'success',
      total: prestamos.length,
      data: prestamos,
    };
  }

  @Post('regenerar-otp')
  @ApiOperation({
    summary: 'Regenerar código de seguridad OTP para un préstamo o cesión pendiente',
  })
  async regenerarOtp(@Body() dto: RegenerarOtpDTO, @Req() req: any) {
    const usuario = await this.resolverUsuarioSesion(req);
    const resultado = await this.prestamoService.regenerarOtp(
      dto.folio,
      usuario.idUsuario,
    );
    return { status: 'success', data: resultado };
  }

  @Post('devolver')
  @ApiOperation({
    summary: 'Registrar check-in forense de devolución (Transición a DEVUELTO)',
  })
  async devolverExpediente(@Body() dto: DevolverExpedienteDTO, @Req() req: any) {
    const usuarioRecibe = await this.resolverUsuarioSesion(req);
    const resultado = await this.prestamoService.devolverExpedienteFisico(
      dto,
      usuarioRecibe,
      this.extraerIpOrigen(req),
    );
    return { status: 'success', data: resultado };
  }
}