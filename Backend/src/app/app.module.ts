import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../AutenticacionActiva/auth.module.js';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './../AutenticacionActiva/GuardisActivos/JwtAuth.guard.js';
import { IdentidadModule } from '../IdentidadActiva/IdentidadModule.js';
import { ConfiguracionModule } from '../ConfiguracionActiva/ConfiguracionModule.js';
import { AcademicoModule } from '../Academico/AcademicoModule.js';
import { ArchivoFisicoModule } from '../ArchivoFisico/ArchivoFisicoModule.js';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bullmq';
import { SoporteModule } from '../ModuloSoporte/SoporteModule.js';
import { AdminGobernanzaModule } from '../IdentidadActiva/ModuloAdminGobernanza/AdminGobernanzaModule.js';
import { FePublicaModule } from '../ModuloFePublica/FePublicaModule.js';
import { CorreoTransaccionalModule } from '../NucleoActivo/CorreoTransaccional/CorreoTransaccionalModule.js';
import { ObservabilidadModule } from '../NucleoActivo/Observabilidad/ObservabilidadModule.js'

@Module({
  imports: [
    // 1. Inicializar el módulo de configuración global
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    AuthModule,
    IdentidadModule,
    AcademicoModule,
    ArchivoFisicoModule,
    ConfiguracionModule,
    SoporteModule,
    AdminGobernanzaModule,
    FePublicaModule,
    CorreoTransaccionalModule,
    ObservabilidadModule,

    // 2. Configurar TypeORM de forma asíncrona usando las variables del .env
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const esProduccion = configService.get<string>('NODE_ENV') === 'production';
        const synchronize =
          configService.get<string>('DB_SYNCHRONIZE', 'true').toLowerCase() === 'true';
        const logging =
          configService
            .get<string>('DB_LOGGING', esProduccion ? 'false' : 'true')
            .toLowerCase() === 'true';

        return {
          type: 'postgres',
          host: configService.get<string>('DB_HOST'),
          port: configService.get<number>('DB_PORT'),
          username: configService.get<string>('DB_USER'),
          password: configService.get<string>('DB_PASSWORD'),
          database: configService.get<string>('DB_NAME'),
          autoLoadEntities: true,
          synchronize,
          logging,
          extra: {
            max: 15,
            idleTimeoutMillis: 20000,
            connectionTimeoutMillis: 5000,
            keepAlive: true,
            keepAliveInitialDelayMillis: 10000,
          },
        };
      },
    }),

    // 3. Rate Limiting calibrado por estación LAN (120 req/min por defecto, configurable vía .env)
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          ttl: Number(configService.get<string>('THROTTLE_TTL_MS', '60000')),
          limit: Number(configService.get<string>('THROTTLE_LIMIT', '120')),
        },
      ],
    }),

    // 4. Configurar la conexión Global a Redis mediante Variables de Entorno
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get<string>('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
        },
      }),
    }),
  ],
  controllers: [],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard, // <-- 3. Añadir el Guard del Rate Limiter a nivel global
    },
  ],
})
export class AppModule {}
