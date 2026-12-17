/**
 * Utilidades de compatibilidad para despliegue institucional sobre HTTP plano en LAN.
 * En navegadores Chromium fuera de localhost/HTTPS, `navigator.clipboard` y
 * `crypto.randomUUID()` quedan indefinidos; estos helpers garantizan continuidad operativa.
 */

function copiarConTextareaFallback(texto: string): boolean {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  const area = document.createElement('textarea');
  area.value = texto;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-9999px';
  area.style.left = '-9999px';
  area.style.opacity = '0';

  const elementoActivoPrevio = document.activeElement as HTMLElement | null;
  document.body.appendChild(area);
  area.focus({ preventScroll: true });
  area.select();
  area.setSelectionRange(0, area.value.length);

  let copiado = false;
  try {
    copiado = typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    copiado = false;
  } finally {
    document.body.removeChild(area);
    elementoActivoPrevio?.focus?.({ preventScroll: true });
  }

  return copiado;
}

export async function copiarTextoCompatibleHttp(texto: string | null | undefined): Promise<boolean> {
  const valor = String(texto ?? '');
  if (!valor) return false;

  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(valor);
      return true;
    } catch {
      // Cae al fallback clásico si el navegador restringe permisos o foco
    }
  }

  return copiarConTextareaFallback(valor);
}

export function generarUuidCompatibleHttp(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // Versión 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // Variante RFC 4122
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}