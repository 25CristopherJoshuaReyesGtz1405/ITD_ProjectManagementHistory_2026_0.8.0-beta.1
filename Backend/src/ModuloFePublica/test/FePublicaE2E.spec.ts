import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';
import request from 'supertest';
import { ConfigModule } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';

import { FePublicaController } from '../FePublicaController.js';
import { FePublicaService } from '../FePublicaService.js';
import { DocumentoEmitidoEntity } from '../Entities/DocumentoEmitidoEntity.js';
import { JwtAuthGuard } from '../../AutenticacionActiva/GuardisActivos/JwtAuth.guard.js';
import { RolesGuard } from '../../AutenticacionActiva/GuardisActivos/Roles.guard.js';

describe('FePublica y Verificación QR (E2E)', () => {
  let app: INestApplication;

  let usuarioSimulado: any = {
    idUsuario: 'admin-e2e-01',
    uidFirebase: 'uid-admin-e2e-01',
    nombreCompleto: 'Dra. Niltza Iracema González García',
    rol: { nombre: 'ADMINISTRADOR' },
    rolNombre: 'ADMINISTRADOR',
  };

  class MockJwtAuthGuard implements CanActivate {
    canActivate(ctx: ExecutionContext): boolean {
      const req = ctx.switchToHttp().getRequest();
      req.user = usuarioSimulado;
      return true;
    }
  }

  const almacenamientoMemoria: DocumentoEmitidoEntity[] = [];
  const mockDocRepo = {
    findOne: vi.fn(async ({ where }: any) => {
      return almacenamientoMemoria.find(d => d.folio === where.folio) || null;
    }),
    create: vi.fn((data: any) => ({
      idDocumentoEmitido: `uuid-${Date.now()}`,
      fechaEmision: new Date(),
      ...data,
    })),
    save: vi.fn(async (entity: DocumentoEmitidoEntity) => {
      const idx = almacenamientoMemoria.findIndex(d => d.folio === entity.folio);
      if (idx >= 0) {
        almacenamientoMemoria[idx] = entity;
      } else {
        almacenamientoMemoria.push(entity);
      }
      return entity;
    }),
    find: vi.fn(async () => [...almacenamientoMemoria]),
  };

  beforeAll(async () => {
    const mockJwt = new MockJwtAuthGuard();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [
            () => ({
              PDF_SIGNING_SECRET:
                'CLAVE_SECRETA_E2E_SIGAH_ITD_SUPER_SEGURA_2026_64CHARS',
              FRONTEND_PUBLIC_URL: 'http://localhost:4200',
            }),
          ],
        }),
      ],
      controllers: [FePublicaController],
      providers: [
        FePublicaService,
        RolesGuard,
        {
          provide: getRepositoryToken(DocumentoEmitidoEntity),
          useValue: mockDocRepo,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(mockJwt)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  let hashEmitido = '';
  const folioPrueba = 'ACTA-E2E-2026-0001';

  it('1. Firma y registra un documento oficial en servidor (201 Created)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v3/documentos-emitidos/firmar')
      .set('Authorization', 'Bearer token-e2e-simulado')
      .send({
        folio: folioPrueba,
        codigoFormatoIso: 'ITD-SE-GOB-001',
        tituloDocumento: 'ACTA DE GOBERNANZA OPERATIVA',
        referenciaExpediente: 'GLOBAL',
        resumenPublico: { totalOperadores: 12 },
      });

    expect(res.status, `Respuesta inesperada: ${JSON.stringify(res.body)}`).toBe(201);
    expect(res.body.data.hashFirmaHmac).toMatch(/^[A-F0-9]{64}$/);
    expect(res.body.data.urlVerificacionQr).toContain(`/verificar/${folioPrueba}/`);
    hashEmitido = res.body.data.hashFirmaHmac;
  });

  it('2. Verifica el QR público válido devolviendo 200 OK', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v3/publico/verificar/${folioPrueba}/${hashEmitido}`);

    expect(res.status, `Respuesta inesperada: ${JSON.stringify(res.body)}`).toBe(200);
    expect(res.body.data.valido).toBe(true);
    expect(res.body.data.estatus).toBe('VIGENTE');
    expect(res.body.data.documento.folio).toBe(folioPrueba);
  });

  it('3. Rechaza con 404 si se altera 1 solo carácter del hash', async () => {
    const ultimoChar = hashEmitido.endsWith('A') ? 'B' : 'A';
    const hashAlterado = hashEmitido.slice(0, 63) + ultimoChar;

    const res = await request(app.getHttpServer())
      .get(`/api/v3/publico/verificar/${folioPrueba}/${hashAlterado}`);

    expect(res.status, `Respuesta inesperada: ${JSON.stringify(res.body)}`).toBe(404);
    expect(res.body.codigo).toBe('SELLO_CRIPTOGRAFICO_ALTERADO');
  });

  it('4. Bloquea con 403 Forbidden si un usuario VENTANILLA intenta revocar un acta (RolesGuard)', async () => {
    usuarioSimulado = {
      idUsuario: 'vent-01',
      uidFirebase: 'uid-vent-01',
      nombreCompleto: 'Operador Ventanilla',
      rol: { nombre: 'VENTANILLA' },
      rolNombre: 'VENTANILLA',
    };

    const res = await request(app.getHttpServer())
      .patch(`/api/v3/documentos-emitidos/${folioPrueba}/revocar`)
      .set('Authorization', 'Bearer token-e2e-simulado')
      .send({ motivoRevocacion: 'Intento no autorizado desde rol operativo.' });

    expect(res.status, `Respuesta inesperada: ${JSON.stringify(res.body)}`).toBe(403);
  });

  it('5. Permite revocar con rol ADMIN y la siguiente lectura del QR devuelve 409 REVOCADO', async () => {
    usuarioSimulado = {
      idUsuario: 'admin-e2e-01',
      uidFirebase: 'uid-admin-e2e-01',
      nombreCompleto: 'Dra. Niltza Iracema González García',
      rol: { nombre: 'ADMINISTRADOR' },
      rolNombre: 'ADMINISTRADOR',
    };

    const resRev = await request(app.getHttpServer())
      .patch(`/api/v3/documentos-emitidos/${folioPrueba}/revocar`)
      .set('Authorization', 'Bearer token-e2e-simulado')
      .send({
        motivoRevocacion: 'Sustituido por corrección de cifras en el corte mensual.',
      });

    expect(resRev.status, `Respuesta inesperada: ${JSON.stringify(resRev.body)}`).toBe(200);

    const resQr = await request(app.getHttpServer())
      .get(`/api/v3/publico/verificar/${folioPrueba}/${hashEmitido}`);

    expect(resQr.status, `Respuesta inesperada: ${JSON.stringify(resQr.body)}`).toBe(409);
    expect(resQr.body.codigo).toBe('DOCUMENTO_REVOCADO');
    expect(resQr.body.motivoRevocacion).toContain('corrección de cifras');
  });
});