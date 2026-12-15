import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'sigah_roles_permitidos';

export type RolInstitucional =
  | 'ADMINISTRADOR'
  | 'JEFATURA'
  | 'TITULACION'
  | 'VENTANILLA'
  | 'SERVICIO_SOCIAL';

export const Roles = (...roles: RolInstitucional[]) =>
  SetMetadata(ROLES_KEY, roles);