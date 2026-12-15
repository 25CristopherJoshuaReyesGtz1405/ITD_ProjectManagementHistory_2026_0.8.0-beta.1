import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, RolInstitucional } from '../DecoradoresActivos/RolesDecorador.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const rolesRequeridos = this.reflector.getAllAndOverride<RolInstitucional[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Si la ruta no especifica @Roles(...), se permite continuar tras pasar JwtAuthGuard
    if (!rolesRequeridos || rolesRequeridos.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const usuario = request.user;

    if (!usuario) {
      throw new ForbiddenException(
        'Identidad no verificada en el contexto de seguridad Zero-Trust.',
      );
    }

    const rolActualRaw =
      typeof usuario.rol === 'string'
        ? usuario.rol
        : usuario.rol?.nombre || usuario.rolNombre || '';

    const rolActual = String(rolActualRaw).trim().toUpperCase();
    const permitido = rolesRequeridos.some(
      rolReq => rolReq.toUpperCase() === rolActual,
    );

    if (!permitido) {
      throw new ForbiddenException(
        `Acceso denegado: tu rol (${rolActual || 'SIN_ROL'}) no cuenta con privilegios para esta operación.`,
      );
    }

    return true;
  }
}