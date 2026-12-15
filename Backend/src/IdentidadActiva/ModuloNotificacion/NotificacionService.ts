import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { NotificacionEntity } from '../Entities/NotificacionEntity.js';
import { UsuarioEntity } from '../Entities/UsuarioEntity.js';
import { ConsultarNotificacionesQueryDTO } from './DTOs/NotificacionDTOs.js';

@Injectable()
export class NotificacionService {
  constructor(private readonly dataSource: DataSource) {}

  private ejecutarQuery(sql: string, params: any[], manager?: EntityManager) {
    return manager ? manager.query(sql, params) : this.dataSource.query(sql, params);
  }

  // =======================================================
  // 1. BANDEJA DE ENTRADA: OBTENER ALERTAS ACTIVAS
  // =======================================================
  async obtenerAlertasNoLeidas(
    uidFirebase: string,
    query?: ConsultarNotificacionesQueryDTO,
  ) {
    const usuario = await this.dataSource
      .getRepository(UsuarioEntity)
      .findOne({ where: { uidFirebase, fechaBaja: IsNull() } });

    if (!usuario) {
      throw new ForbiddenException('Credenciales revocadas o usuario inactivo.');
    }

    const limiteSeguro = Math.min(Math.max(Number(query?.limite || 30), 1), 100);
    const soloNoLeidas = query?.soloNoLeidas !== undefined ? query.soloNoLeidas : true;

    return await this.dataSource.getRepository(NotificacionEntity).find({
      where: soloNoLeidas
        ? { usuarioDestino: { idUsuario: usuario.idUsuario }, leida: false }
        : { usuarioDestino: { idUsuario: usuario.idUsuario } },
      order: { fechaEmision: 'DESC' },
      take: limiteSeguro,
    });
  }

  // =======================================================
  // 2. INTERACCIÓN: MARCAR COMO LEÍDA (DISMISS ZERO-TRUST)
  // =======================================================
  async marcarComoLeida(idNotificacion: string, identificadorUsuario: string) {
    const idLimpio = (identificadorUsuario || '').trim();
    if (!idLimpio) {
      throw new UnauthorizedException('Identificador de operador ausente.');
    }

    const esUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        idLimpio,
      );

    const usuario = await this.dataSource.getRepository(UsuarioEntity).findOne({
      where: esUuid
        ? { idUsuario: idLimpio, fechaBaja: IsNull() }
        : { uidFirebase: idLimpio, fechaBaja: IsNull() },
    });

    if (!usuario) {
      throw new UnauthorizedException('Operador inactivo o no encontrado en el padrón.');
    }

    const notificacion = await this.dataSource.getRepository(NotificacionEntity).findOne({
      where: {
        idNotificacion,
        usuarioDestino: { idUsuario: usuario.idUsuario },
      },
    });

    if (!notificacion) {
      throw new NotFoundException('La notificación no existe o no pertenece a tu estación.');
    }

    notificacion.leida = true;
    return await this.dataSource.getRepository(NotificacionEntity).save(notificacion);
  }

  // =======================================================
  // 3. ALERTA DE NO REPUDIO POR ASIGNACIÓN DE JEFATURA/ADMIN
  // =======================================================
  async emitirAlertaNoRepudioCustodia(
    params: {
      idUsuarioVentanillaDestino: string;
      nombreAdminAutoriza: string;
      numControl: string;
      nombreAlumno: string;
      folioPrestamo: string;
      codigoOtp: string;
    },
    manager?: EntityManager,
  ) {
    const titulo = `Firma de No Repudio Requerida • ${params.folioPrestamo}`;
    const mensaje =
      `El Administrador (${params.nombreAdminAutoriza}) asignó el expediente [${params.numControl}] (${params.nombreAlumno}) bajo tu custodia. ` +
      `Folio: [${params.folioPrestamo}] | Código OTP: [${params.codigoOtp}].`;

    const metadataEnlace = {
      esNoRepudioOtp: true,
      folio: params.folioPrestamo,
      numControl: params.numControl,
      otp: params.codigoOtp,
      autorizadoPor: params.nombreAdminAutoriza,
    };

    const resultado = await this.ejecutarQuery(
      `INSERT INTO "identidad"."notificacion_usuario"
        ("titulo", "mensaje", "tipo_alerta", "metadata_enlace", "leida", "fecha_emision", "id_usuario_destino")
       VALUES ($1, $2, $3, $4, false, NOW(), $5)
       RETURNING *`,
      [
        titulo,
        mensaje,
        'NO_REPUDIO_OTP',
        JSON.stringify(metadataEnlace),
        params.idUsuarioVentanillaDestino,
      ],
      manager,
    );

    return resultado[0];
  }

  // =======================================================
  // 4. ALERTA DE CESIÓN URGENTE (TITULACIÓN -> VENTANILLA)
  // =======================================================
  async emitirAlertaCesionUrgenteTitulacion(
    params: {
      idUsuarioVentanillaDestino: string;
      nombreTitulacionEmisor: string;
      folioTramiteTitulacion: string;
      numControl: string;
      nombreAlumno: string;
      folioPrestamo: string;
      codigoOtp: string;
      motivoUrgencia: string;
    },
    manager?: EntityManager,
  ) {
    const titulo = `Cesión Urgente de Titulación • ${params.folioPrestamo}`;
    const mensaje =
      `Titulación (${params.nombreTitulacionEmisor}) te cedió temporalmente el expediente [${params.numControl}] (${params.nombreAlumno}) ` +
      `del trámite ${params.folioTramiteTitulacion} por "${params.motivoUrgencia}". ` +
      `Folio: [${params.folioPrestamo}] | Código OTP: [${params.codigoOtp}].`;

    const metadataEnlace = {
      esNoRepudioOtp: true,
      esCesionTitulacion: true,
      folioTramiteTitulacion: params.folioTramiteTitulacion,
      folio: params.folioPrestamo,
      numControl: params.numControl,
      otp: params.codigoOtp,
      autorizadoPor: params.nombreTitulacionEmisor,
      motivoUrgencia: params.motivoUrgencia,
    };

    const resultado = await this.ejecutarQuery(
      `INSERT INTO "identidad"."notificacion_usuario"
        ("titulo", "mensaje", "tipo_alerta", "metadata_enlace", "leida", "fecha_emision", "id_usuario_destino")
       VALUES ($1, $2, $3, $4, false, NOW(), $5)
       RETURNING *`,
      [
        titulo,
        mensaje,
        'NO_REPUDIO_OTP',
        JSON.stringify(metadataEnlace),
        params.idUsuarioVentanillaDestino,
      ],
      manager,
    );

    return resultado[0];
  }

  // =======================================================
  // 5. ALERTA DE RETORNO DE CESIÓN (Y ESCALADO POR DETERIORO)
  // =======================================================
  async emitirAlertaRetornoCesionTitulacion(
    params: {
      idUsuarioTitulacionDestino: string;
      folioTramiteTitulacion: string;
      folioPrestamo: string;
      numControl: string;
      nombreAlumno: string;
      nombreOperadorDevuelve: string;
      idEstadoConservacionRetorno: number;
      observacionesRetorno?: string;
    },
    manager?: EntityManager,
  ) {
    const hayDeterioro = params.idEstadoConservacionRetorno > 1;
    const nombresEstado: Record<number, string> = {
      1: 'BUENO (Íntegro)',
      2: 'REGULAR (Desgaste natural)',
      3: 'DETERIORADO (Requiere restauración)',
      4: 'INCOMPLETO (Faltan fojas/anexos)',
    };
    const etiquetaEstado = nombresEstado[params.idEstadoConservacionRetorno] || 'EVALUADO';

    const titulo = hayDeterioro
      ? `Alerta de Deterioro en Retorno • ${params.numControl}`
      : `Expediente Retornado a Titulación • ${params.numControl}`;

    const mensaje =
      `${params.nombreOperadorDevuelve} registró el retorno de la cesión [${params.folioPrestamo}] ` +
      `para el expediente [${params.numControl}] (${params.nombreAlumno}, trámite ${params.folioTramiteTitulacion}). ` +
      `Dictamen físico: ${etiquetaEstado}.` +
      (params.observacionesRetorno ? ` Observaciones: ${params.observacionesRetorno}` : '');

    const metadataEnlace = {
      esNoRepudioOtp: false,
      esRetornoCesionTitulacion: true,
      folioTramiteTitulacion: params.folioTramiteTitulacion,
      folio: params.folioPrestamo,
      numControl: params.numControl,
      idEstadoConservacionRetorno: params.idEstadoConservacionRetorno,
    };

    const tipoAlerta = hayDeterioro ? 'ALERTA_DETERIORO_FISICO' : 'RETORNO_CESION_TITULACION';

    // 1. Notificar siempre al emisor de Titulación
    await this.ejecutarQuery(
      `INSERT INTO "identidad"."notificacion_usuario"
        ("titulo", "mensaje", "tipo_alerta", "metadata_enlace", "leida", "fecha_emision", "id_usuario_destino")
       VALUES ($1, $2, $3, $4, false, NOW(), $5)`,
      [
        titulo,
        mensaje,
        tipoAlerta,
        JSON.stringify(metadataEnlace),
        params.idUsuarioTitulacionDestino,
      ],
      manager,
    );

    // 2. Si regresó con daño o incompleto, escalar también a Jefatura/Admin activos
    if (hayDeterioro) {
      const admins = await this.ejecutarQuery(
        `SELECT u.id_usuario AS "idUsuario"
         FROM identidad.usuario u
         INNER JOIN configuracion.catalogo_rol_usuario r ON u.id_rol = r.id_rol
         WHERE u.fecha_baja IS NULL
           AND (UPPER(r.nombre) LIKE '%ADMIN%' OR UPPER(r.nombre) LIKE '%JEFATURA%')
           AND u.id_usuario <> $1`,
        [params.idUsuarioTitulacionDestino],
        manager,
      );

      for (const admin of admins || []) {
        await this.ejecutarQuery(
          `INSERT INTO "identidad"."notificacion_usuario"
            ("titulo", "mensaje", "tipo_alerta", "metadata_enlace", "leida", "fecha_emision", "id_usuario_destino")
           VALUES ($1, $2, $3, $4, false, NOW(), $5)`,
          [titulo, mensaje, tipoAlerta, JSON.stringify(metadataEnlace), admin.idUsuario],
          manager,
        );
      }
    }
  }

  // =======================================================
  // 6. ALERTA DE AUTO-PRÉSTAMO INCOMPLETO Y CIERRE + PURGA OTP
  // =======================================================
  async emitirAlertaSolicitudPrestamoIncompleta(
    params: {
      idUsuarioSolicita: string;
      numControl: string;
      nombreAlumno: string;
      folioPrestamo: string;
      codigoOtp?: string;
    },
    manager?: EntityManager,
  ) {
    const titulo = `Solicitud de Préstamo Incompleta • ${params.folioPrestamo}`;
    const mensaje =
      `Iniciaste el auto-préstamo del expediente [${params.numControl}] (${params.nombreAlumno}), ` +
      `pero aún no has confirmado la recepción física con tu código OTP de 6 dígitos. Folio: [${params.folioPrestamo}].`;

    const metadataEnlace = {
      esNoRepudioOtp: true,
      solicitudIncompleta: true,
      folio: params.folioPrestamo,
      numControl: params.numControl,
      otp: params.codigoOtp || null,
    };

    await this.ejecutarQuery(
      `INSERT INTO "identidad"."notificacion_usuario"
        ("titulo", "mensaje", "tipo_alerta", "metadata_enlace", "leida", "fecha_emision", "id_usuario_destino")
       VALUES ($1, $2, $3, $4, false, NOW(), $5)`,
      [
        titulo,
        mensaje,
        'PRESTAMO_OTP_PENDIENTE',
        JSON.stringify(metadataEnlace),
        params.idUsuarioSolicita,
      ],
      manager,
    );
  }

  async cerrarAlertaPrestamoCompletado(
    folioPrestamo: string,
    idUsuario: string,
    manager?: EntityManager,
  ) {
    // Marca leída y purga el campo 'otp' en texto plano del JSONB por higiene Zero-Trust
    await this.ejecutarQuery(
      `UPDATE "identidad"."notificacion_usuario"
       SET "leida" = true,
           "metadata_enlace" = CASE
             WHEN "metadata_enlace" IS NOT NULL THEN "metadata_enlace" - 'otp'
             ELSE NULL
           END
       WHERE "id_usuario_destino" = $1
         AND "leida" = false
         AND (
           "titulo" ILIKE $2
           OR "mensaje" ILIKE $2
           OR "metadata_enlace"->>'folio' = $3
         )`,
      [idUsuario, `%${folioPrestamo}%`, folioPrestamo],
      manager,
    );
  }
}