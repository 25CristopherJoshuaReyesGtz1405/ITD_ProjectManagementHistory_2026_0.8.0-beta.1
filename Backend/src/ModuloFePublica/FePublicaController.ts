import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';

import { FePublicaService } from './FePublicaService.js';
import {
  FirmarDocumentoOficialDTO,
  RevocarDocumentoOficialDTO,
} from './DTOs/FePublicaDTOs.js';
import { JwtAuthGuard } from '../AutenticacionActiva/GuardisActivos/JwtAuth.guard.js';
import { RolesGuard } from '../AutenticacionActiva/GuardisActivos/Roles.guard.js';
import { Roles } from '../AutenticacionActiva/DecoradoresActivos/RolesDecorador.js';
import { Public } from '../AutenticacionActiva/DecoradoresActivos/PublicDecorador.js';

@ApiTags('Fe Pública Criptográfica y Verificación QR')
@Controller('api/v3')
export class FePublicaController {
  // Ventana deslizante en memoria: máx. 20 verificaciones públicas por minuto por IP
  private readonly VENTANA_MS = 60_000;
  private readonly MAX_PETICIONES_MIN = 20;
  private readonly historialIps = new Map<string, number[]>();

  constructor(private readonly fePublicaService: FePublicaService) {}

  private validarRateLimitPublico(ip: string): void {
    const ahora = Date.now();
    const recientes = (this.historialIps.get(ip) || []).filter(
      ts => ahora - ts < this.VENTANA_MS,
    );

    if (recientes.length >= this.MAX_PETICIONES_MIN) {
      throw new HttpException(
        {
          codigo: 'LIMITE_CONSULTAS_EXCEDIDO',
          mensaje:
            'Has excedido el límite de verificaciones por minuto. Intenta nuevamente en 60 segundos.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recientes.push(ahora);
    this.historialIps.set(ip, recientes);
  }

  @Post('documentos-emitidos/firmar')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMINISTRADOR', 'JEFATURA', 'TITULACION', 'VENTANILLA', 'SERVICIO_SOCIAL')
  @ApiOperation({
    summary: 'Firma un documento con HMAC-SHA256 en servidor y lo registra en PostgreSQL antes de emitir el PDF',
  })
  async firmarDocumento(
    @Body() dto: FirmarDocumentoOficialDTO,
    @Req() req: any,
  ) {
    const ip = req.ip || req.connection?.remoteAddress || '127.0.0.1';
    const data = await this.fePublicaService.firmarYRegistrarDocumento(
      dto,
      {
        idUsuario: req.user?.idUsuario || req.user?.uidFirebase || 'SISTEMA',
        nombreCompleto:
          req.user?.nombreCompleto || 'Autoridad de Servicios Escolares',
      },
      ip,
    );

    return {
      status: 'success',
      mensaje: 'Documento sellado criptográficamente en servidor.',
      data,
    };
  }

  @Get('documentos-emitidos')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary: 'Lista el registro oficial de documentos sellados por el sistema',
  })
  async listarDocumentos(@Query('limite') limite?: string) {
    const data = await this.fePublicaService.listarDocumentosEmitidos(
      limite ? Number(limite) : 50,
    );
    return { status: 'success', data };
  }

  @Patch('documentos-emitidos/:folio/revocar')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMINISTRADOR', 'JEFATURA')
  @ApiOperation({
    summary: 'Revoca un documento oficial emitido dejando constancia jurídica para futuras lecturas de su QR',
  })
  async revocarDocumento(
    @Param('folio') folio: string,
    @Body() dto: RevocarDocumentoOficialDTO,
    @Req() req: any,
  ) {
    const responsable =
      req.user?.nombreCompleto || 'Jefatura de Servicios Escolares';
    const data = await this.fePublicaService.revocarDocumento(
      folio,
      dto,
      responsable,
    );
    return {
      status: 'success',
      mensaje: `Documento ${data.folio} revocado oficialmente.`,
      data,
    };
  }

  @Public()
  @Get('publico/verificar/:folio/:hash')
  @ApiOperation({
    summary: 'Endpoint Público E2E: Verifica autenticidad e integridad HMAC-SHA256 de un código QR',
  })
  async verificarQrPublico(
    @Param('folio') folio: string,
    @Param('hash') hash: string,
    @Req() req: any,
  ) {
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    this.validarRateLimitPublico(ip);

    const data = await this.fePublicaService.verificarDocumentoPublico(
      folio,
      hash,
    );
    return { status: 'success', data };
  }
}