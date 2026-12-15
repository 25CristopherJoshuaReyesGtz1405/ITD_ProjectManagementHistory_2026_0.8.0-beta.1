import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

export type CanalExternoSigah = 'VERIFICAMEX_RENAPO' | 'SMTP_CORREO';
export type EstadoCircuito = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface ConfigCircuito {
  umbralFallos: number;
  cooldownMs: number;
  timeoutMs: number;
}

export interface SnapshotCircuito {
  canal: CanalExternoSigah;
  estado: EstadoCircuito;
  fallosConsecutivos: number;
  umbralFallos: number;
  exitosAcumulados: number;
  fallosAcumulados: number;
  rechazosCircuitoAbierto: number;
  ultimoError: string | null;
  abiertoHasta: string | null;
  ultimaTransicion: string;
}

interface EstadoInternoCircuito {
  estado: EstadoCircuito;
  fallosConsecutivos: number;
  exitosAcumulados: number;
  fallosAcumulados: number;
  rechazosCircuitoAbierto: number;
  ultimoError: string | null;
  abiertoHastaMs: number | null;
  ultimaTransicion: string;
  config: ConfigCircuito;
}

@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);
  private readonly circuitos = new Map<CanalExternoSigah, EstadoInternoCircuito>();

  constructor() {
    this.registrarCanal('VERIFICAMEX_RENAPO', {
      umbralFallos: Number(process.env.CB_RENAPO_MAX_FAILS || 3),
      cooldownMs: Number(process.env.CB_RENAPO_COOLDOWN_MS || 60_000),
      timeoutMs: Number(process.env.CB_RENAPO_TIMEOUT_MS || 12_000),
    });

    this.registrarCanal('SMTP_CORREO', {
      umbralFallos: Number(process.env.CB_SMTP_MAX_FAILS || 3),
      cooldownMs: Number(process.env.CB_SMTP_COOLDOWN_MS || 90_000),
      timeoutMs: Number(process.env.CB_SMTP_TIMEOUT_MS || 15_000),
    });
  }

  private registrarCanal(canal: CanalExternoSigah, config: ConfigCircuito): void {
    this.circuitos.set(canal, {
      estado: 'CLOSED',
      fallosConsecutivos: 0,
      exitosAcumulados: 0,
      fallosAcumulados: 0,
      rechazosCircuitoAbierto: 0,
      ultimoError: null,
      abiertoHastaMs: null,
      ultimaTransicion: new Date().toISOString(),
      config,
    });
  }

  private obtenerOCrear(canal: CanalExternoSigah): EstadoInternoCircuito {
    let c = this.circuitos.get(canal);
    if (!c) {
      this.registrarCanal(canal, { umbralFallos: 3, cooldownMs: 60_000, timeoutMs: 12_000 });
      c = this.circuitos.get(canal)!;
    }
    return c;
  }

  async ejecutar<T>(
    canal: CanalExternoSigah,
    operacion: () => Promise<T>,
    timeoutOverrideMs?: number,
  ): Promise<T> {
    const c = this.obtenerOCrear(canal);
    const ahora = Date.now();

    // 1. Verificar si el circuito está OPEN y si ya cumplió su tiempo de enfriamiento
    if (c.estado === 'OPEN') {
      if (c.abiertoHastaMs && ahora < c.abiertoHastaMs) {
        c.rechazosCircuitoAbierto += 1;
        const segundosRestantes = Math.ceil((c.abiertoHastaMs - ahora) / 1000);
        throw new ServiceUnavailableException({
          codigo: 'CIRCUIT_BREAKER_ABIERTO',
          canal,
          reintentarEnSegundos: segundosRestantes,
          message: `El servicio externo ${canal} se encuentra temporalmente aislado por protección (Circuit Breaker). Reintenta en ${segundosRestantes}s.`,
        });
      }
      c.estado = 'HALF_OPEN';
      c.ultimaTransicion = new Date().toISOString();
      this.logger.warn(`[CIRCUIT_BREAKER] ${canal} -> HALF_OPEN (sondeando recuperación).`);
    }

    const limiteMs = timeoutOverrideMs ?? c.config.timeoutMs;
    let timer: NodeJS.Timeout | undefined;

    try {
      const resultado = await Promise.race([
        operacion(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Timeout externo (${limiteMs}ms) en ${canal}`)),
            limiteMs,
          );
        }),
      ]);

      // Éxito: cierra el circuito y restablece el contador de fallos consecutivos
      const veniaDegradado = c.estado !== 'CLOSED';
      c.estado = 'CLOSED';
      c.fallosConsecutivos = 0;
      c.abiertoHastaMs = null;
      c.exitosAcumulados += 1;
      if (veniaDegradado) {
        c.ultimaTransicion = new Date().toISOString();
        this.logger.log(`[CIRCUIT_BREAKER] ${canal} recuperado -> CLOSED.`);
      }

      return resultado;
    } catch (err: any) {
      c.fallosAcumulados += 1;
      c.fallosConsecutivos += 1;
      c.ultimoError = err?.message || String(err);

      if (c.estado === 'HALF_OPEN' || c.fallosConsecutivos >= c.config.umbralFallos) {
        c.estado = 'OPEN';
        c.abiertoHastaMs = Date.now() + c.config.cooldownMs;
        c.ultimaTransicion = new Date().toISOString();
        this.logger.error(
          `[CIRCUIT_BREAKER] ${canal} -> OPEN (${c.fallosConsecutivos} fallos consecutivos). Enfriamiento: ${c.config.cooldownMs}ms.`,
        );
      }

      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  obtenerEstadoCircuitos(): SnapshotCircuito[] {
    const ahora = Date.now();
    return Array.from(this.circuitos.entries()).map(([canal, c]) => {
      const estadoEfectivo: EstadoCircuito =
        c.estado === 'OPEN' && c.abiertoHastaMs && ahora >= c.abiertoHastaMs
          ? 'HALF_OPEN'
          : c.estado;

      return {
        canal,
        estado: estadoEfectivo,
        fallosConsecutivos: c.fallosConsecutivos,
        umbralFallos: c.config.umbralFallos,
        exitosAcumulados: c.exitosAcumulados,
        fallosAcumulados: c.fallosAcumulados,
        rechazosCircuitoAbierto: c.rechazosCircuitoAbierto,
        ultimoError: c.ultimoError,
        abiertoHasta:
          estadoEfectivo === 'OPEN' && c.abiertoHastaMs
            ? new Date(c.abiertoHastaMs).toISOString()
            : null,
        ultimaTransicion: c.ultimaTransicion,
      };
    });
  }

  reiniciarCircuito(canal: CanalExternoSigah): SnapshotCircuito {
    const c = this.obtenerOCrear(canal);
    c.estado = 'CLOSED';
    c.fallosConsecutivos = 0;
    c.abiertoHastaMs = null;
    c.ultimoError = null;
    c.ultimaTransicion = new Date().toISOString();
    this.logger.log(`[CIRCUIT_BREAKER] Reinicio manual por Jefatura: ${canal} -> CLOSED.`);
    return this.obtenerEstadoCircuitos().find((x) => x.canal === canal)!;
  }
}