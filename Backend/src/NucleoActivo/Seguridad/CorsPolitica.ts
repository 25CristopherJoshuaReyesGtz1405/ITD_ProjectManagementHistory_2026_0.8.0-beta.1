/**
 * Construye la lista blanca de orígenes permitidos desde variables de entorno.
 * Nunca utiliza comodín '*' cuando `credentials: true` está activo.
 */

import { ForbiddenException } from '@nestjs/common';

/**
 * Construye la lista blanca de orígenes permitidos desde variables de entorno.
 * Nunca utiliza comodín '*' cuando `credentials: true` está activo.
 */
export function obtenerOrigenesPermitidos(): string[] {
  const puerto = process.env.PORT || '3000';

  const origenesBase = [
    process.env.FRONTEND_PUBLIC_URL,
    process.env.BACKEND_PUBLIC_URL,
    ...(process.env.CORS_ORIGINS || '').split(','),
  ];

  // Habilita Swagger UI del propio servidor en entornos locales o si Swagger está habilitado
  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.SWAGGER_ENABLED === 'true'
  ) {
    origenesBase.push(`http://localhost:${puerto}`, `http://127.0.0.1:${puerto}`);
  }

  const limpios = origenesBase
    .map(o => (o || '').trim().replace(/\/$/, ''))
    .filter(Boolean);

  if (limpios.length === 0) {
    return [
      'http://localhost:4200',
      'http://localhost',
      'http://127.0.0.1:4200',
      'http://127.0.0.1',
      `http://localhost:${puerto}`,
      `http://127.0.0.1:${puerto}`,
    ];
  }

  return Array.from(new Set(limpios));
}

/**
 * Callback compatible con `app.enableCors` (Express) y `@WebSocketGateway` (Socket.IO).
 */
export function validarOrigenCors(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
): void {
  if (!origin) {
    callback(null, true);
    return;
  }

  const normalizado = origin.trim().replace(/\/$/, '');
  const listaBlanca = obtenerOrigenesPermitidos();

  if (listaBlanca.includes(normalizado)) {
    callback(null, true);
    return;
  }

  callback(
    new ForbiddenException(
      `Origen bloqueado por política CORS Zero-Trust SIGAH: ${normalizado}`,
    ),
    false,
  );
}
