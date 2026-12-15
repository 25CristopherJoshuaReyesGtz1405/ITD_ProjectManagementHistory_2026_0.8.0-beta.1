import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DocumentoEmitidoEntity } from './Entities/DocumentoEmitidoEntity.js';
import { FePublicaService } from './FePublicaService.js';
import { FePublicaController } from './FePublicaController.js';
import { RolesGuard } from '../AutenticacionActiva/GuardisActivos/Roles.guard.js';

@Module({
  imports: [TypeOrmModule.forFeature([DocumentoEmitidoEntity])],
  controllers: [FePublicaController],
  providers: [FePublicaService, RolesGuard],
  exports: [FePublicaService],
})
export class FePublicaModule {}