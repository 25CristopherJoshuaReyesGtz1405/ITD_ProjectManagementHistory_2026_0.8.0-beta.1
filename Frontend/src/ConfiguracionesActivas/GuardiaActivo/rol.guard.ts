import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../ServiciosActivos/auth.service';

export const rolGuard: CanActivateFn = (route) => 
{
  const authService = inject(AuthService);
  const router = inject(Router);

  const rolRequerido = route.data['rolRequerido'] as string | string[];
  const usuario = authService.usuarioActual();
  const token = authService.obtenerTokenActual();  

  // Si hay token e identidad en caché/signal, validamos rol
  if (usuario && token) {
    const rolesPermitidos = Array.isArray(rolRequerido) ? rolRequerido : [rolRequerido];
    if (!rolRequerido || rolesPermitidos.includes(usuario.rol)) {
      return true;
    }
    authService.redirigirPorRol(usuario.rol);
    return false;
  }

  return router.createUrlTree(['/login']);
};