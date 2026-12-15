import {
  Global,
  MiddlewareConsumer,
  Module,
  NestModule,
} from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';

import { CorrelationIdMiddleware } from './Middleware/CorrelationIdMiddleware.js';
import { TelemetriaHttpService } from './ModuloMonitoreo/TelemetriaHttpService.js';
import { SaludInfraestructuraService } from './ModuloMonitoreo/SaludInfraestructuraService.js';
import { PerformanceInterceptor } from './Interceptor/PerformanceInterceptor.js';
import { IdempotencyInterceptor } from './Interceptor/IdempotencyInterceptor.js';
import { GlobalExceptionFilter } from './GlobalExceptionFilter.js';
import { ObservabilidadController } from './ModuloObservabilidad/ObservabilidadController.js';
import { HealthController } from './HealthController.js';
import { RolesGuard } from '../../AutenticacionActiva/GuardisActivos/Roles.guard.js';
import { CircuitBreakerService } from '../Resiliencia/CircuitBreakerService.js';
import { InteligenciaDmaicService } from './ModuloMonitoreo/InteligenciaDmaicService.js';

@Global()
@Module({
  controllers: [ObservabilidadController, HealthController],
  providers: [
    TelemetriaHttpService,
    SaludInfraestructuraService,
    CircuitBreakerService, 
    InteligenciaDmaicService,
    RolesGuard,
    {
      provide: APP_INTERCEPTOR,
      useClass: PerformanceInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
  exports: [TelemetriaHttpService, SaludInfraestructuraService, CircuitBreakerService, InteligenciaDmaicService,],
})
export class ObservabilidadModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}