import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app/app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import helmet from 'helmet';
import { validarOrigenCors } from './NucleoActivo/Seguridad/CorsPolitica.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Respeta X-Forwarded-For del Reverse Proxy (Nginx) para rate-limiting y auditoría por estación LAN
  app.set('trust proxy', 1);

  const usaHttps = process.env.HTTPS_ENABLED === 'true';

  app.use(
    helmet({
      // Permite renderizar PDFs/imágenes servidas por el API dentro de Angular (Visor 360°)
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // CSP/HSTS estrictos solo con TLS real; en HTTP plano LAN evita upgrade-insecure-requests
      contentSecurityPolicy: usaHttps ? undefined : false,
      hsts: usaHttps ? { maxAge: 31536000, includeSubDomains: true } : false,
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

  // 1. Escudo de Validación Global (Purga Inmunológica)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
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