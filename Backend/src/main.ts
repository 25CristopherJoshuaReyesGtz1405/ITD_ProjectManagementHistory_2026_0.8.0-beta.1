import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import helmet from 'helmet';
import { validarOrigenCors } from './NucleoActivo/Seguridad/CorsPolitica.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(
    helmet({
      // Permite renderizar PDFs/imágenes servidas por el API dentro de Angular (Visor 360°)
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // Evita conflictos con Swagger UI en desarrollo; en producción puede endurecerse con CSP estricta
      contentSecurityPolicy:
        process.env.NODE_ENV === 'production' ? undefined : false,
      hsts:
        process.env.NODE_ENV === 'production'
          ? { maxAge: 31536000, includeSubDomains: true }
          : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  app.enableCors({
    origin: validarOrigenCors,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-api-key',
      'X-Correlation-ID',
      'X-Idempotency-Key',
    ],
    exposedHeaders: ['Content-Disposition', 'X-Correlation-ID'],
  });

  const origenesPermitidos = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim())
    : ['http://localhost:4200'];

  // 1. Escudo de Validación Global (Purga Inmunológica)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Descarta silenciosamente propiedades no declaradas en el DTO
      forbidNonWhitelisted: true,
      transform: true, // Activa @Transform y @Type() en Query, Param y Body
      transformOptions: {
        enableImplicitConversion: false, // Evita conversiones implícitas inseguras (ej. "false" -> true)
      },
      // Nota de despliegue progresivo: activa forbidNonWhitelisted: true en Fase 3
      // una vez verificado que ningún componente antiguo de Angular envía campos sobrantes.
    }),
  );

  // 2. Configuración Enterprise de Swagger
  const config = new DocumentBuilder()
    .setTitle('SIGAH API v3.0')
    .setDescription(
      'Motor Transaccional del Sistema Integral de Gestión de Archivos Históricos',
    )
    .setVersion('3.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  app.enableShutdownHooks();

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port, '0.0.0.0');

  console.log(`🚀 Servidor SIGAH operando en: http://localhost:${port}`);
  console.log(`📚 Documentación Swagger en: http://localhost:${port}/api/docs`);
}
bootstrap();