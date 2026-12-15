import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  Req,
  UseGuards,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'; // <-- 1. IMPORTACIONES NUEVAS
import { ActualizarPersonaDTO } from '../DTOs/ActualizarPersonaDTO.js';
import { CrearPersonaDTO } from '../DTOs/CrearPersonaDTO.js';
import { IdentidadService } from './IdentidadService.js';
import { JwtAuthGuard } from '../../AutenticacionActiva/GuardisActivos/JwtAuth.guard.js';
import { LruCacheService } from '../../NucleoActivo/CacheActivo/LruCache.service.js';

@ApiTags('Identidad Biométrica')
@ApiBearerAuth()
@Controller('api/identidad')
export class IdentidadController {
  constructor
  (
    private readonly identidadService: IdentidadService, 
    private readonly cacheService: LruCacheService, // <-- Inyectamos la caché LRU en RAM
  ) {}

  @Post('personas')
  async crearPersona(@Body() datos: CrearPersonaDTO) {
    const resultado = await this.identidadService.crearPersona(datos);
    return { status: 'success', data: resultado };
  }

  @Get('personas')
  async obtenerTodas() {
    const resultado = await this.identidadService.obtenerTodas();
    return { status: 'success', data: resultado };
  }

  @Get('usuarios/perfil')
  async obtenerMiPerfil(@Req() req: any) {
    const resultado = await this.identidadService.obtenerUsuarioPorUid(
      req.user?.uid,
    );
    return { status: 'success', data: resultado };
  }

  @UseGuards(JwtAuthGuard) // Protegemos la ruta para que exija el token de Firebase
  @Get('usuarios/:uid')
  async obtenerPerfilUsuario(@Param('uid') uid: string) {
    return await this.identidadService.obtenerPerfilPorUid(uid);
  }

  @Get('personas/:curp')
  async obtenerPorCurp(@Param('curp') curp: string) {
    const resultado = await this.identidadService.obtenerPorCurp(curp);
    return { status: 'success', data: resultado };
  }

  @Patch('personas/:curp')
  async actualizarPersona(
    @Param('curp') curp: string,
    @Body() cambios: ActualizarPersonaDTO,
  ) {
    const resultado = await this.identidadService.actualizarPersona(
      curp,
      cambios,
    );
    return {
      status: 'success',
      message: 'Identidad recalibrada correctamente.',
      data: resultado,
    };
  }

  @Delete('personas/:curp')
  async bajaLogica(@Param('curp') curp: string) {
    await this.identidadService.bajaLogica(curp);
    return {
      status: 'success',
      message: 'Baja lógica ejecutada bajo protocolo Zero-Trust.',
    };
  }

  @UseGuards(JwtAuthGuard)
  @Post('usuarios/cerrar-sesion')
  async cerrarSesionSegura(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    const uid = req.user?.uid;
    if (uid) {
      // 1. Borramos la sesión del operador de la memoria RAM del backend
      this.cacheService.delete(`user_identity_${uid}`);
    }

    // 2. Cabecera W3C Zero-Trust: ordena al navegador purgar su caché de red y almacenamiento
    res.setHeader('Clear-Site-Data', '"cache", "storage"');

    return {
      status: 'success',
      mensaje: 'Sesión purgada de la memoria RAM del servidor.',
    };
  }
}
