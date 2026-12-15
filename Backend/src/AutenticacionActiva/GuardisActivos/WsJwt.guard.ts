import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { DataSource, IsNull } from 'typeorm';
import { getAuth } from 'firebase-admin/auth';
import { Socket } from 'socket.io';

import { UsuarioEntity } from '../../IdentidadActiva/Entities/UsuarioEntity.js';

export interface SocketAutenticado extends Socket {
  data: {
    usuario?: UsuarioEntity;
  };
}

@Injectable()
export class WsJwtGuard implements CanActivate {
  private readonly logger = new Logger(WsJwtGuard.name);

  constructor(private readonly dataSource: DataSource) {}

  /**
   * Extrae el token exclusivamente de `handshake.auth.token` o cabecera `Authorization: Bearer ...`.
   * Ignora de forma deliberada `query.rol` y `query.email` para impedir spoofing.
   */
  extraerToken(client: Socket): string | null {
    const authToken = client.handshake?.auth?.token;
    if (typeof authToken === 'string' && authToken.trim().length > 20) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const authHeader = client.handshake?.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
      const limpio = authHeader.slice(7).trim();
      return limpio.length > 20 ? limpio : null;
    }

    return null;
  }

  /**
   * Método aislado para facilitar pruebas unitarias en Vitest sin conexión a Firebase.
   */
  protected async verificarTokenFirebase(
    token: string,
  ): Promise<{ uid: string; email?: string }> {
    const decoded = await getAuth().verifyIdToken(token, true);
    return { uid: decoded.uid, email: decoded.email };
  }

  /**
   * Valida la firma JWT en Firebase y consulta el usuario activo y su rol real en PostgreSQL.
   */
  async autenticarSocket(client: SocketAutenticado): Promise<UsuarioEntity> {
    const token = this.extraerToken(client);
    if (!token) {
      throw new WsException('TOKEN_AUSENTE: Se requiere JWT Bearer válido para conectar a Soporte.');
    }

    let decoded: { uid: string; email?: string };
    try {
      decoded = await this.verificarTokenFirebase(token);
    } catch (err: any) {
      this.logger.warn(
        `[WS_AUTH_FAIL] Token rechazado para socket ${client.id}: ${err?.message || 'Firma inválida'}`,
      );
      throw new WsException('TOKEN_INVALIDO: Sesión expirada o firma criptográfica rechazada.');
    }

    const usuarioRepo = this.dataSource.getRepository(UsuarioEntity);
    const usuario = await usuarioRepo.findOne({
      where: {
        uidFirebase: decoded.uid,
        fechaBaja: IsNull(),
      },
      relations: { rol: true },
    });

    if (!usuario) {
      this.logger.warn(
        `[WS_AUTH_FAIL] UID ${decoded.uid} no existe o está dado de baja en identidad.usuario.`,
      );
      throw new WsException('OPERADOR_NO_AUTORIZADO: Cuenta inactiva o no registrada en SIGAH.');
    }

    client.data.usuario = usuario;
    return usuario;
  }

  /**
   * Ejecutado por NestJS en cada `@SubscribeMessage(...)` decorado con `@UseGuards(WsJwtGuard)`.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const client = context.switchToWs().getClient<SocketAutenticado>();
    if (client.data?.usuario?.idUsuario) {
      return true;
    }

    await this.autenticarSocket(client);
    return true;
  }
}