import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { Subject, Subscription, interval, of } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';

import { environment } from './../ConfiguracionesActivas/AmbienteTrabajo/enviroments';

export const OMITIR_RESILIENCIA = new HttpContextToken<boolean>(() => false);
export const IDEMPOTENCY_KEY = new HttpContextToken<string | null>(() => null);

export type EstadoConectividadSigah = 'EN_LINEA' | 'DEGRADADO' | 'SIN_RED';

export interface IncidenteDiagnosticoUi {
  correlationId: string;
  statusCode: number;
  metodo: string;
  ruta: string;
  mensaje: string;
  timestamp: string;
}

interface RespuestaHealthPublica {
  saludable: boolean;
  status: 'UP' | 'DOWN';
  uptimeSegundos: number;
  componentes?: {
    baseDeDatos: string;
    latenciaDbMs: number;
  };
}

@Injectable({ providedIn: 'root' })
export class ConectividadService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly HEALTH_URL = `${environment.apiUrl.replace(/\/$/, '')}/api/v3/health`;

  private readonly navegadorOnline = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  private readonly servidorResponde = signal<boolean>(true);

  public readonly latenciaDbMs = signal<number | null>(null);
  public readonly ultimoChequeo = signal<Date | null>(null);
  public readonly verificando = signal<boolean>(false);
  public readonly ultimoIncidente = signal<IncidenteDiagnosticoUi | null>(null);

  // Estados UX para Modo Trabajo Local y confirmación automática de reconexión
  public readonly modoTrabajoLocal = signal<boolean>(false);
  public readonly reconexionExitosa = signal<boolean>(false);

  private readonly reconexionSubject$ = new Subject<void>();
  public readonly reconexion$ = this.reconexionSubject$.asObservable();

  public readonly estado = computed<EstadoConectividadSigah>(() => {
    if (!this.navegadorOnline()) return 'SIN_RED';
    if (!this.servidorResponde()) return 'DEGRADADO';
    return 'EN_LINEA';
  });

  public readonly puedeOperar = computed<boolean>(() => this.estado() === 'EN_LINEA');

  private pollingSub?: Subscription;
  private timerReconexion?: ReturnType<typeof setTimeout>;
  private ticksPoller = 0;

  private readonly onOnlineBound = () => this.alRecuperarRed();
  private readonly onOfflineBound = () => {
    this.navegadorOnline.set(false);
    this.servidorResponde.set(false);
    this.reconexionExitosa.set(false);
  };
  private readonly onVisibilityBound = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      this.verificarSaludServidor();
    }
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.onOnlineBound);
      window.addEventListener('offline', this.onOfflineBound);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityBound);
    }

    this.verificarSaludServidor();

    // Pulso base cada 15s: si está degradado verifica en cada tick; si está en línea, cada 3 ticks (45s)
    this.pollingSub = interval(15_000).subscribe(() => {
      this.ticksPoller += 1;
      const pestanaVisible =
        typeof document === 'undefined' || document.visibilityState === 'visible';

      if (!this.navegadorOnline() || !pestanaVisible) return;

      const requiereChequeoRapido = !this.servidorResponde() || this.modoTrabajoLocal();
      if (requiereChequeoRapido || this.ticksPoller % 3 === 0) {
        this.verificarSaludServidor();
      }
    });
  }

  ngOnDestroy(): void {
    this.pollingSub?.unsubscribe();
    if (this.timerReconexion) clearTimeout(this.timerReconexion);

    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnlineBound);
      window.removeEventListener('offline', this.onOfflineBound);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityBound);
    }
  }

  activarModoTrabajoLocal(): void {
    this.modoTrabajoLocal.set(true);
  }

  salirModoTrabajoLocal(): void {
    this.modoTrabajoLocal.set(false);
  }

  private notificarReconexionAutomatica(): void {
    this.modoTrabajoLocal.set(false);
    this.reconexionExitosa.set(true);
    this.reconexionSubject$.next();

    if (this.timerReconexion) clearTimeout(this.timerReconexion);
    this.timerReconexion = setTimeout(() => {
      this.reconexionExitosa.set(false);
    }, 4_200);
  }

  private alRecuperarRed(): void {
    this.navegadorOnline.set(true);
    this.verificarSaludServidor();
  }

  verificarSaludServidor(): void {
    if (!this.navegadorOnline() || this.verificando()) return;

    const estabaDesconectado = !this.servidorResponde() || this.modoTrabajoLocal();
    this.verificando.set(true);
    const context = new HttpContext().set(OMITIR_RESILIENCIA, true);

    this.http
      .get<RespuestaHealthPublica>(this.HEALTH_URL, { context })
      .pipe(
        timeout(4_500),
        catchError(() => of(null))
      )
      .subscribe(res => {
        this.verificando.set(false);
        this.ultimoChequeo.set(new Date());

        if (res && res.saludable) {
          this.servidorResponde.set(true);
          this.latenciaDbMs.set(res.componentes?.latenciaDbMs ?? null);
          if (estabaDesconectado) {
            this.notificarReconexionAutomatica();
          }
        } else {
          this.servidorResponde.set(false);
          this.latenciaDbMs.set(null);
        }
      });
  }

  registrarFalloConectividad(): void {
    this.servidorResponde.set(false);
    this.reconexionExitosa.set(false);
    this.verificarSaludServidor();
  }

  registrarRespuestaExitosa(): void {
    if (!this.servidorResponde() || this.modoTrabajoLocal()) {
      this.servidorResponde.set(true);
      this.notificarReconexionAutomatica();
    }
  }

  registrarIncidenteServidor(incidente: IncidenteDiagnosticoUi): void {
    this.ultimoIncidente.set(incidente);
  }

  descartarIncidente(): void {
    this.ultimoIncidente.set(null);
  }
}