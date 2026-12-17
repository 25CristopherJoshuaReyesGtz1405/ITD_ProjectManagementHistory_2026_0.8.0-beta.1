import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  copiarTextoCompatibleHttp,
  generarUuidCompatibleHttp,
} from './compatibilidad-http.util';

describe('compatibilidad-http.util (Portapapeles y UUID en HTTP Plano LAN)', () => {
  const clipboardOriginal = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const execCommandOriginal = Object.getOwnPropertyDescriptor(document, 'execCommand');
  const randomUuidOriginal = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');

  afterEach(() => {
    if (clipboardOriginal) {
      Object.defineProperty(navigator, 'clipboard', clipboardOriginal);
    } else {
      delete (navigator as any).clipboard;
    }

    if (execCommandOriginal) {
      Object.defineProperty(document, 'execCommand', execCommandOriginal);
    } else {
      delete (document as any).execCommand;
    }

    if (randomUuidOriginal) {
      Object.defineProperty(crypto, 'randomUUID', randomUuidOriginal);
    }
    vi.restoreAllMocks();
  });

  it('utiliza navigator.clipboard.writeText cuando está disponible (HTTPS o localhost)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const ok = await copiarTextoCompatibleHttp('847291');
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('847291');
  });

  it('usa fallback textarea + execCommand("copy") sin lanzar TypeError en HTTP plano (navigator.clipboard undefined)', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    const execMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      value: execMock,
      configurable: true,
    });

    const ok = await copiarTextoCompatibleHttp('PR-2026-0080');
    expect(ok).toBe(true);
    expect(execMock).toHaveBeenCalledWith('copy');
    expect(document.querySelectorAll('textarea').length).toBe(0);
  });

  it('cae al fallback clásico si navigator.clipboard.writeText rechaza por permisos y devuelve false ante texto vacío', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) },
      configurable: true,
    });
    const execMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      value: execMock,
      configurable: true,
    });

    expect(await copiarTextoCompatibleHttp('')).toBe(false);
    expect(await copiarTextoCompatibleHttp('HASH-SHA256')).toBe(true);
    expect(execMock).toHaveBeenCalledWith('copy');
  });

  it('genera un UUID v4 válido incluso cuando crypto.randomUUID no existe (HTTP plano LAN)', () => {
    Object.defineProperty(crypto, 'randomUUID', {
      value: undefined,
      configurable: true,
    });

    const uuid1 = generarUuidCompatibleHttp();
    const uuid2 = generarUuidCompatibleHttp();
    const regexUuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    expect(uuid1).toMatch(regexUuidV4);
    expect(uuid2).toMatch(regexUuidV4);
    expect(uuid1).not.toBe(uuid2);
  });
});