import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import request from 'supertest';
import * as bcrypt from 'bcrypt';

import { PrestamoController } from '../ModuloPrestamo/PrestamoController.js';
import { PrestamoService } from '../ModuloPrestamo/PrestamoService.js';
import { PrestamoEntity } from '../Entities/PrestamoEntity.js';
import { ExpedienteEntity } from '../../Academico/Entities/ExpedienteEntity.js';
import { TramiteTitulacionEntity } from '../../Academico/Entities/TramiteTitulacionEntity.js';
import { ExpedienteAuditoriaEntity } from '../../Academico/Entities/ExpedienteAuditoriaEntity.js';
import { UsuarioEntity } from '../../IdentidadActiva/Entities/UsuarioEntity.js';
import { NotificacionService } from '../../IdentidadActiva/ModuloNotificacion/NotificacionService.js';

describe('Cesión Urgente Titulación -> Ventanilla y No Repudio OTP (E2E)', () => {
  let app: INestApplication;

  // UUIDs v4 válidos para pruebas estrictas de DTO
  const UUID_TITULACION = '11111111-1111-4111-8111-111111111111';
  const UUID_VENTANILLA_1 = '22222222-2222-4222-8222-222222222222';
  const UUID_VENTANILLA_2 = '33333333-3333-4333-8333-333333333333';
  const UUID_VENTANILLA_BAJA = '44444444-4444-4444-8444-444444444444';
  const UUID_ADMIN = '55555555-5555-4555-8555-555555555555';
  const UUID_EXPEDIENTE = '66666666-6666-4666-8666-666666666666';

  const usuariosCatalogo: any[] = [
    {
      idUsuario: UUID_TITULACION,
      uidFirebase: 'uid-tit-01',
      email: 'xochilt.titulacion@itdurango.edu.mx',
      nombreCompleto: 'Xóchitl Titulación ITD',
      departamento: 'Coordinación de Titulación',
      rol: { idRol: 3, nombre: 'TITULACION' },
      fechaBaja: null,
    },
    {
      idUsuario: UUID_VENTANILLA_1,
      uidFirebase: 'uid-vent-01',
      email: 'francisco.ventanilla@itdurango.edu.mx',
      nombreCompleto: 'Francisco Ramiro Reyes Ibarra',
      departamento: 'Ventanilla de Servicios Escolares',
      rol: { idRol: 4, nombre: 'VENTANILLA' },
      fechaBaja: null,
    },
    {
      idUsuario: UUID_VENTANILLA_2,
      uidFirebase: 'uid-vent-02',
      email: 'auxiliar.ventanilla@itdurango.edu.mx',
      nombreCompleto: 'Auxiliar de Ventanilla',
      departamento: 'Ventanilla de Servicios Escolares',
      rol: { idRol: 5, nombre: 'SERVICIO_SOCIAL' },
      fechaBaja: null,
    },
    {
      idUsuario: UUID_VENTANILLA_BAJA,
      uidFirebase: 'uid-vent-baja',
      email: 'exoperador@itdurango.edu.mx',
      nombreCompleto: 'Operador Dado de Baja',
      departamento: 'Ventanilla',
      rol: { idRol: 4, nombre: 'VENTANILLA' },
      fechaBaja: new Date('2026-01-10T00:00:00Z'),
    },
    {
      idUsuario: UUID_ADMIN,
      uidFirebase: 'uid-admin-01',
      email: 'jefatura@itdurango.edu.mx',
      nombreCompleto: 'Dra. Niltza Iracema González García',
      departamento: 'Jefatura de Servicios Escolares',
      rol: { idRol: 1, nombre: 'ADMIN' },
      fechaBaja: null,
    },
  ];

  // Sesión dinámica inyectada en req.user por cada prueba
  let sesionActual: any = {
    idUsuario: UUID_TITULACION,
    uid: 'uid-tit-01',
    email: 'xochilt.titulacion@itdurango.edu.mx',
    rol: 'TITULACION',
  };

  class MockJwtAuthGuard implements CanActivate {
    canActivate(ctx: ExecutionContext): boolean {
      const req = ctx.switchToHttp().getRequest();
      req.user = sesionActual;
      return true;
    }
  }

  // =========================================================================
  // ALMACENAMIENTO TRANSACCIONAL EN MEMORIA (EMULA POSTGRESQL + GUARDIA 0A000)
  // =========================================================================
  let expedientesMem: any[] = [];
  let tramitesMem: any[] = [];
  let prestamosMem: any[] = [];
  let auditoriaMem: any[] = [];
  let notificacionesMem: any[] = [];

  let commitsCount = 0;
  let rollbacksCount = 0;

  const hidratarPrestamo = (p: any) => ({
    ...p,
    expediente: expedientesMem.find((e) => e.idExpediente === p.expediente?.idExpediente) || p.expediente,
    usuarioSolicitante:
      usuariosCatalogo.find((u) => u.idUsuario === p.usuarioSolicitante?.idUsuario) ||
      p.usuarioSolicitante,
    usuarioAutoriza: p.usuarioAutoriza?.idUsuario
      ? usuariosCatalogo.find((u) => u.idUsuario === p.usuarioAutoriza.idUsuario) || p.usuarioAutoriza
      : null,
  });

  const crearQueryBuilderMock = (entity: any) => {
    let usesLeftJoin = false;
    let usesLock = false;
    const params: Record<string, any> = {};
    const whereClauses: string[] = [];

    const validarReglaPostgres = () => {
      if (usesLeftJoin && usesLock) {
        throw new Error(
          'ERROR 0A000: FOR UPDATE cannot be applied to the nullable side of an outer join',
        );
      }
    };

    const qb: any = {
      select: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      innerJoinAndSelect: vi.fn().mockReturnThis(),
      leftJoin: vi.fn(() => {
        usesLeftJoin = true;
        return qb;
      }),
      leftJoinAndSelect: vi.fn(() => {
        usesLeftJoin = true;
        return qb;
      }),
      where: vi.fn((clause: string, p?: any) => {
        whereClauses.push(clause);
        if (p) Object.assign(params, p);
        return qb;
      }),
      andWhere: vi.fn((clause: string, p?: any) => {
        whereClauses.push(clause);
        if (p) Object.assign(params, p);
        return qb;
      }),
      orderBy: vi.fn().mockReturnThis(),
      setLock: vi.fn(() => {
        usesLock = true;
        return qb;
      }),
      getOne: vi.fn(async () => {
        validarReglaPostgres();
        if (entity === PrestamoEntity) {
          const found = prestamosMem.find((p) => p.folio === params.folio && !p.fechaBaja);
          return found ? hidratarPrestamo(found) : null;
        }
        if (entity === TramiteTitulacionEntity) {
          const finalizados: string[] = params.finalizados || [];
          return (
            tramitesMem.find(
              (t) =>
                t.expediente.idExpediente === params.idExpediente &&
                !finalizados.includes(t.estatusActual),
            ) || null
          );
        }
        return null;
      }),
      getMany: vi.fn(async () => {
        validarReglaPostgres();
        if (entity === UsuarioEntity) {
          return usuariosCatalogo.filter((u) => {
            if (u.fechaBaja) return false;
            if (params.idEmisor && u.idUsuario === params.idEmisor) return false;
            const rol = String(u.rol?.nombre || '').toUpperCase();
            return rol.includes('VENTANILLA') || rol.includes('SERVICIO_SOCIAL');
          });
        }
        if (entity === PrestamoEntity) {
          return prestamosMem
            .filter((p) => {
              if (p.fechaBaja) return false;
              if (params.idExpediente && p.expediente?.idExpediente !== params.idExpediente) {
                return false;
              }
              if (
                whereClauses.some((c) => c.includes('idEstatusPrestamo = 1')) &&
                p.estatusPrestamo?.idEstatusPrestamo !== 1
              ) {
                return false;
              }
              if (params.idUsuario && p.usuarioSolicitante?.idUsuario !== params.idUsuario) {
                return false;
              }
              if (
                Array.isArray(params.estados) &&
                !params.estados.includes(p.estatusPrestamo?.idEstatusPrestamo)
              ) {
                return false;
              }
              return true;
            })
            .map(hidratarPrestamo);
        }
        return [];
      }),
    };
    return qb;
  };

  const ejecutarSqlNotificaciones = async (sql: string, params: any[]) => {
    if (sql.includes('INSERT INTO "identidad"."notificacion_usuario"')) {
      const nueva = {
        idNotificacion: `notif-${notificacionesMem.length + 1}`,
        titulo: params[0],
        mensaje: params[1],
        tipoAlerta: params[2],
        metadataEnlace: JSON.parse(params[3]),
        leida: false,
        fechaEmision: new Date(),
        idUsuarioDestino: params[4],
      };
      notificacionesMem.push(nueva);
      return [nueva];
    }
    if (sql.includes('UPDATE "identidad"."notificacion_usuario"')) {
      const [idDestino, _ilike, folio] = params;
      notificacionesMem.forEach((n) => {
        if (
          n.idUsuarioDestino === idDestino &&
          !n.leida &&
          (n.titulo.includes(folio) ||
            n.mensaje.includes(folio) ||
            n.metadataEnlace?.folio === folio)
        ) {
          n.leida = true;
          if (n.metadataEnlace) {
            delete n.metadataEnlace.otp;
          }
        }
      });
      return [];
    }
    if (sql.includes('FROM identidad.usuario u') && sql.includes('ADMIN')) {
      const idExcluir = params[0];
      return usuariosCatalogo
        .filter(
          (u) =>
            !u.fechaBaja &&
            u.idUsuario !== idExcluir &&
            (u.rol.nombre.includes('ADMIN') || u.rol.nombre.includes('JEFATURA')),
        )
        .map((u) => ({ idUsuario: u.idUsuario }));
    }
    return [];
  };

  const crearManagerMock = () => ({
    findOne: vi.fn(async (entity: any, opts: any) => {
      const where = opts?.where;
      if (entity === ExpedienteEntity) {
        return (
          expedientesMem.find(
            (e) =>
              (where.numControl && e.numControl === where.numControl) ||
              (where.idExpediente && e.idExpediente === where.idExpediente),
          ) || null
        );
      }
      if (entity === TramiteTitulacionEntity) {
        return (
          tramitesMem.find(
            (t) =>
              t.folio === where.folio &&
              t.expediente.idExpediente === where.expediente?.idExpediente,
          ) || null
        );
      }
      if (entity === UsuarioEntity) {
        return (
          usuariosCatalogo.find(
            (u) =>
              u.idUsuario === where.idUsuario &&
              (where.fechaBaja ? u.fechaBaja === null : true),
          ) || null
        );
      }
      if (entity === PrestamoEntity) {
        if (Array.isArray(where)) {
          const found = prestamosMem.find((p) =>
            where.some(
              (cond: any) =>
                p.expediente?.idExpediente === cond.expediente?.idExpediente &&
                p.estatusPrestamo?.idEstatusPrestamo === cond.estatusPrestamo?.idEstatusPrestamo &&
                !p.fechaBaja,
            ),
          );
          return found ? hidratarPrestamo(found) : null;
        }
        const found = prestamosMem.find(
          (p) => p.idPrestamo === where.idPrestamo || p.folio === where.folio,
        );
        return found ? hidratarPrestamo(found) : null;
      }
      return null;
    }),
    create: vi.fn((_entity: any, data: any) => ({
      idPrestamo: data.idPrestamo || `uuid-pr-${prestamosMem.length + 1}`,
      fechaCreacion: new Date(),
      fechaBaja: null,
      ...data,
    })),
    save: vi.fn(async (entityOrData: any, maybeData?: any) => {
      const isAuditoria = entityOrData === ExpedienteAuditoriaEntity;
      const obj = maybeData || entityOrData;
      if (isAuditoria) {
        auditoriaMem.push(obj);
        return obj;
      }
      const idx = prestamosMem.findIndex((p) => p.folio === obj.folio);
      if (idx >= 0) {
        prestamosMem[idx] = { ...prestamosMem[idx], ...obj };
        return prestamosMem[idx];
      }
      prestamosMem.push(obj);
      return obj;
    }),
    createQueryBuilder: vi.fn((entity: any) => crearQueryBuilderMock(entity)),
    query: vi.fn(ejecutarSqlNotificaciones),
  });

  const mockDataSource: any = {
    createQueryRunner: vi.fn(() => {
      const manager = crearManagerMock();
      return {
        connect: vi.fn(),
        startTransaction: vi.fn(),
        commitTransaction: vi.fn(async () => {
          commitsCount++;
        }),
        rollbackTransaction: vi.fn(async () => {
          rollbacksCount++;
        }),
        release: vi.fn(),
        manager,
      };
    }),
    getRepository: vi.fn((entity: any) => ({
      createQueryBuilder: vi.fn(() => crearQueryBuilderMock(entity)),
    })),
    query: vi.fn(ejecutarSqlNotificaciones),
  };

  const mockUsuarioRepo = {
    findOne: vi.fn(async ({ where }: any) => {
      return (
        usuariosCatalogo.find(
          (u) =>
            !u.fechaBaja &&
            ((where.idUsuario && u.idUsuario === where.idUsuario) ||
              (where.email && u.email === where.email)),
        ) || null
      );
    }),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [PrestamoController],
      providers: [
        PrestamoService,
        NotificacionService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: getRepositoryToken(UsuarioEntity), useValue: mockUsuarioRepo },
        { provide: APP_GUARD, useClass: MockJwtAuthGuard },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    commitsCount = 0;
    rollbacksCount = 0;
    prestamosMem = [];
    auditoriaMem = [];
    notificacionesMem = [];

    expedientesMem = [
      {
        idExpediente: UUID_EXPEDIENTE,
        numControl: '22040000',
        persona: {
          nombre: 'Cristopher Joshua',
          primerApellido: 'Reyes',
          segundoApellido: 'Gutiérrez',
        },
      },
    ];

    tramitesMem = [
      {
        idTramite: 'uuid-tramite-01',
        folio: 'TI_2026_0001',
        estatusActual: '2_REVISION_CURP_RENAPO',
        expediente: { idExpediente: UUID_EXPEDIENTE },
      },
    ];

    sesionActual = {
      idUsuario: UUID_TITULACION,
      uid: 'uid-tit-01',
      email: 'xochilt.titulacion@itdurango.edu.mx',
      rol: 'TITULACION',
    };
  });

  afterAll(async () => {
    await app.close();
  });

  // =========================================================================
  // PRUEBAS E2E DE SEGURIDAD, RBAC, POKA-YOKE Y CICLO DE VIDA COMPLETO
  // =========================================================================

  it('1. GET /operadores-ventanilla bloquea a Ventanilla (403) y lista solo activos para Titulación (200)', async () => {
    // Intento no autorizado desde Ventanilla
    sesionActual = { idUsuario: UUID_VENTANILLA_1, email: 'francisco.ventanilla@itdurango.edu.mx' };
    const resDeny = await request(app.getHttpServer()).get(
      '/api/v3/archivo-fisico/prestamos/operadores-ventanilla',
    );
    expect(resDeny.status).toBe(403);

    // Consulta autorizada desde Titulación
    sesionActual = { idUsuario: UUID_TITULACION, email: 'xochilt.titulacion@itdurango.edu.mx' };
    const resOk = await request(app.getHttpServer()).get(
      '/api/v3/archivo-fisico/prestamos/operadores-ventanilla',
    );
    expect(resOk.status).toBe(200);
    expect(resOk.body.data).toHaveLength(2);
    expect(resOk.body.data.map((o: any) => o.idUsuario)).toEqual(
      expect.arrayContaining([UUID_VENTANILLA_1, UUID_VENTANILLA_2]),
    );
    // Operador dado de baja NO debe aparecer
    expect(resOk.body.data.some((o: any) => o.idUsuario === UUID_VENTANILLA_BAJA)).toBe(false);
  });

  it('2. POST /cesion-urgente-titulacion rechaza payloads inválidos con 400 (ValidationPipe)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion')
      .send({
        numControl: '22040000',
        folioTramiteTitulacion: 'TI_2026_0001',
        idUsuarioVentanillaDestino: 'no-es-un-uuid-valido',
        motivoUrgencia: '',
      });

    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('3. Bloquea auto-cesión y destinatario que no pertenece a Ventanilla (400)', async () => {
    const resAuto = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion')
      .send({
        numControl: '22040000',
        folioTramiteTitulacion: 'TI_2026_0001',
        idUsuarioVentanillaDestino: UUID_TITULACION,
        motivoUrgencia: 'Cotejo Presencial Urgente',
      });
    expect(resAuto.status).toBe(400);

    const resAdminDest = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion')
      .send({
        numControl: '22040000',
        folioTramiteTitulacion: 'TI_2026_0001',
        idUsuarioVentanillaDestino: UUID_ADMIN,
        motivoUrgencia: 'Cotejo Presencial Urgente',
      });
    expect(resAdminDest.status).toBe(400);
  });

  it('4. Bloquea cesión si el trámite de Titulación ya está FINALIZADO_ENTREGADO (409)', async () => {
    tramitesMem[0].estatusActual = 'FINALIZADO_ENTREGADO';

    const res = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion')
      .send({
        numControl: '22040000',
        folioTramiteTitulacion: 'TI_2026_0001',
        idUsuarioVentanillaDestino: UUID_VENTANILLA_1,
        motivoUrgencia: 'Cotejo Presencial Urgente',
      });

    expect(res.status).toBe(409);
    expect(rollbacksCount).toBe(1);
  });

  it('5. Candado inverso: Ventanilla NO puede auto-prestarse un expediente con protocolo TI_ activo (409)', async () => {
    sesionActual = { idUsuario: UUID_VENTANILLA_1, email: 'francisco.ventanilla@itdurango.edu.mx' };

    const res = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/solicitar')
      .send({
        idExpediente: UUID_EXPEDIENTE,
        idMotivo: 1,
        observacionesSalida: 'Intento directo sin cesión',
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('TI_2026_0001');
  });

  it('6. Ciclo completo E2E: Cesión (OTP) -> Bloqueo doble cesión -> No Repudio -> Retorno con deterioro', async () => {
    // PASO A: Titulación emite la cesión urgente hacia Francisco (Ventanilla)
    const resCesion = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion')
      .send({
        numControl: '22040000',
        folioTramiteTitulacion: 'TI_2026_0001',
        idUsuarioVentanillaDestino: UUID_VENTANILLA_1,
        motivoUrgencia: 'Escaneo / Digitalización Faltante',
        observaciones: 'Falta escanear acta de nacimiento',
      });

    expect(resCesion.status).toBe(201);
    const { folioPrestamoTemporal, otpGenerado } = resCesion.body.data;
    expect(folioPrestamoTemporal).toMatch(/^PR-\d{4}-\d{4,6}$/);
    expect(otpGenerado).toMatch(/^\d{6}$/);
    expect(commitsCount).toBe(1);

    // Verifica notificación atómica en campana de Ventanilla + auditoría forense
    expect(notificacionesMem).toHaveLength(1);
    expect(notificacionesMem[0].idUsuarioDestino).toBe(UUID_VENTANILLA_1);
    expect(notificacionesMem[0].metadataEnlace.otp).toBe(otpGenerado);
    expect(notificacionesMem[0].metadataEnlace.esCesionTitulacion).toBe(true);
    expect(auditoriaMem[0].tipoAccion).toBe('CESION_URGENTE_TITULACION_VENTANILLA');

    // PASO B: Segunda cesión simultánea sobre la misma carpeta debe fallar (409)
    const resDoble = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion')
      .send({
        numControl: '22040000',
        folioTramiteTitulacion: 'TI_2026_0001',
        idUsuarioVentanillaDestino: UUID_VENTANILLA_2,
        motivoUrgencia: 'Cotejo Presencial Urgente',
      });
    expect(resDoble.status).toBe(409);

    // PASO C: Un tercer operador NO designado intenta firmar el OTP -> 403 Forbidden (No Repudio)
    sesionActual = { idUsuario: UUID_VENTANILLA_2, email: 'auxiliar.ventanilla@itdurango.edu.mx' };
    const resTercero = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/entregar')
      .send({ folio: folioPrestamoTemporal, otp: otpGenerado });
    expect(resTercero.status).toBe(403);

    // PASO D: El destinatario designado ingresa OTP incorrecto -> 401 Unauthorized
    sesionActual = { idUsuario: UUID_VENTANILLA_1, email: 'francisco.ventanilla@itdurango.edu.mx' };
    const resOtpMalo = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/entregar')
      .send({ folio: folioPrestamoTemporal, otp: '000000' });
    expect(resOtpMalo.status).toBe(401);

    // PASO E: El destinatario ingresa el OTP real -> 201 EN CUSTODIA + purga de OTP en campana
    const resEntrega = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/entregar')
      .send({ folio: folioPrestamoTemporal, otp: otpGenerado });
    expect(resEntrega.status).toBe(201);
    expect(resEntrega.body.data.estadoActual).toBe('EN CUSTODIA');
    expect(prestamosMem[0].otpHashed).toBeNull();
    expect(notificacionesMem[0].leida).toBe(true);
    expect(notificacionesMem[0].metadataEnlace.otp).toBeUndefined();

    // PASO F: Retorno con deterioro físico (3 = DETERIORADO) -> notifica a Titulación Y escala a Jefatura/Admin
    const resDevolver = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/devolver')
      .send({
        folio: folioPrestamoTemporal,
        idEstadoConservacionRetorno: 3,
        observacionesRetorno: 'Carpeta con grapa suelta al escanear',
      });

    expect(resDevolver.status).toBe(201);
    expect(resDevolver.body.data.estadoActual).toBe('DEVUELTO');
    expect(resDevolver.body.data.mensaje).toContain('TI_2026_0001');

    const alertasDeterioro = notificacionesMem.filter(
      (n) => n.tipoAlerta === 'ALERTA_DETERIORO_FISICO',
    );
    expect(alertasDeterioro).toHaveLength(2);
    expect(alertasDeterioro.map((a) => a.idUsuarioDestino)).toEqual(
      expect.arrayContaining([UUID_TITULACION, UUID_ADMIN]),
    );
  });

  it('7. Bloqueo Poka-Yoke: POST /devolver jamás permite devolver un folio TI_ o TIT_ (409)', async () => {
    sesionActual = { idUsuario: UUID_TITULACION, email: 'xochilt.titulacion@itdurango.edu.mx' };

    const resTi = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/devolver')
      .send({ folio: 'TI_2026_0001', idEstadoConservacionRetorno: 1 });
    expect(resTi.status).toBe(409);

    const resTit = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/devolver')
      .send({ folio: 'TIT_2026_0099', idEstadoConservacionRetorno: 1 });
    expect(resTit.status).toBe(409);
  });

  it('8. Auto-expiración ACID: si existía un OTP vencido (>24h), permite emitir nueva cesión', async () => {
    const hashViejo = await bcrypt.hash('123456', 4);
    prestamosMem.push({
      idPrestamo: 'uuid-viejo',
      folio: 'PR-2026-9999',
      expediente: { idExpediente: UUID_EXPEDIENTE },
      usuarioSolicitante: { idUsuario: UUID_VENTANILLA_1 },
      estatusPrestamo: { idEstatusPrestamo: 1, nombre: 'SOLICITADO' },
      otpHashed: hashViejo,
      otpExpiracion: new Date(Date.now() - 3600_000), // Vencido hace 1 hora
      fechaBaja: null,
    });

    const resNueva = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion')
      .send({
        numControl: '22040000',
        folioTramiteTitulacion: 'TI_2026_0001',
        idUsuarioVentanillaDestino: UUID_VENTANILLA_1,
        motivoUrgencia: 'Cotejo Presencial Urgente',
      });

    expect(resNueva.status).toBe(201);
    expect(prestamosMem[0].estatusPrestamo.idEstatusPrestamo).toBe(3); // Pasó automáticamente a VENCIDO
  });

  it('9. POST /regenerar-otp cierra la alerta obsoleta y emite nuevo código válido', async () => {
    const resCesion = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion')
      .send({
        numControl: '22040000',
        folioTramiteTitulacion: 'TI_2026_0001',
        idUsuarioVentanillaDestino: UUID_VENTANILLA_1,
        motivoUrgencia: 'Verificación de Historial',
      });
    const folio = resCesion.body.data.folioPrestamoTemporal;

    // Titulación (emisor) regenera el OTP sin error 0A000 de PostgreSQL
    const resRegen = await request(app.getHttpServer())
      .post('/api/v3/archivo-fisico/prestamos/regenerar-otp')
      .send({ folio });

    expect(resRegen.status).toBe(201);
    expect(resRegen.body.data.nuevoOtp).toMatch(/^\d{6}$/);
    expect(notificacionesMem[0].leida).toBe(true);
    expect(notificacionesMem[0].metadataEnlace.otp).toBeUndefined();
    expect(notificacionesMem[1].leida).toBe(false);
    expect(notificacionesMem[1].metadataEnlace.otp).toBe(resRegen.body.data.nuevoOtp);
  });
});