import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { COLA_CORREO_TRANSACCIONAL } from './DTOs/CorreoTransaccionalDTOs.js';
import { CorreoTransaccionalService } from './CorreoTransaccionalService.js';
import { CorreoTransaccionalWorker } from './CorreoTransaccionalWorker.js';

@Module({
  imports: [
    BullModule.registerQueue({
      name: COLA_CORREO_TRANSACCIONAL,
    }),
  ],
  providers: [CorreoTransaccionalService, CorreoTransaccionalWorker],
  exports: [CorreoTransaccionalService],
})
export class CorreoTransaccionalModule {}