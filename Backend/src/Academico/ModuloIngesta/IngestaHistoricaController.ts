import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';

import { JwtAuthGuard } from '../../AutenticacionActiva/GuardisActivos/JwtAuth.guard.js';
import { RolesGuard } from '../../AutenticacionActiva/GuardisActivos/Roles.guard.js';
import { Roles } from '../../AutenticacionActiva/DecoradoresActivos/RolesDecorador.js';
import { IngestaHistoricaService } from './IngestaHistoricaService.js';

@ApiTags('Ingesta Masiva Histórica (Excel / CSV)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v3/academico/ingesta')
export class IngestaHistoricaController {
  constructor(private readonly ingestaService: IngestaHistoricaService) {}

  @Post('dry-run')
  @Roles('ADMINISTRADOR', 'JEFATURA', 'VENTANILLA')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Simula la importación multi-hoja (A, B, C...) sin escribir en PostgreSQL' })
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 15 * 1024 * 1024 } }))
  async simularDryRun(
    @UploadedFile() archivo: Express.Multer.File,
    @Body('idCarreraFallback') idCarreraFallback?: string,
  ) {
    if (!archivo) {
      throw new BadRequestException('Adjunta un archivo Excel (.xlsx / .xls) o CSV.');
    }
    const ext = archivo.originalname.toLowerCase();
    if (!ext.endsWith('.xlsx') && !ext.endsWith('.xls') && !ext.endsWith('.csv')) {
      throw new BadRequestException('Formato no soportado. Usa .xlsx, .xls o .csv.');
    }

    const data = await this.ingestaService.ejecutarDryRun(
      archivo.buffer,
      archivo.originalname,
      Number(idCarreraFallback) || 1,
    );
    return { status: 'success', data };
  }

  @Post('confirmar')
  @HttpCode(HttpStatus.ACCEPTED)
  @Roles('ADMINISTRADOR', 'JEFATURA', 'VENTANILLA')
  @ApiOperation({ summary: 'Encola en BullMQ la carga definitiva de un Dry-Run validado' })
  async confirmarIngesta(@Body('tokenDryRun') tokenDryRun: string, @Req() req: any) {
    const idUsuario = req.user?.idUsuario || req.user?.uid || 'sistema';
    const data = await this.ingestaService.confirmarIngestaEnBullMq(tokenDryRun, idUsuario);
    return { status: 'procesando', data };
  }

  @Get('estado/:jobId')
  @Roles('ADMINISTRADOR', 'JEFATURA', 'VENTANILLA')
  @ApiOperation({ summary: 'Consulta el progreso por lotes del Worker de ingesta histórica' })
  async consultarEstado(@Param('jobId') jobId: string) {
    const data = await this.ingestaService.consultarEstadoJob(jobId);
    return { status: 'success', data };
  }
}