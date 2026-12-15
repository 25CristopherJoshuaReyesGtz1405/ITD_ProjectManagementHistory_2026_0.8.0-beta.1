import { Injectable, inject, OnDestroy, effect } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subscription, timer, forkJoin, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import { PrestamoService } from './prestamo.service';
import { AuthService } from './auth.service';

export interface AlertaCampanaItem {
  idNotificacion: string;
  titulo: string;
  mensaje: string;
  leida: boolean;
  fechaEmision: Date | string;
  esNoRepudioOtp: boolean;
  esSolicitudIncompleta?: boolean;
  folioExtraido?: string;
  matriculaExtraida?: string;
  otpExtraido?: string;
  prestamoRef?: any;
}

@Injectable({
  providedIn: 'root'
})
export class AlertasCampanaService implements OnDestroy {
  private http = inject(HttpClient);
  private prestamoService = inject(PrestamoService);
  private readonly API_URL = `${environment.apiUrl}/api/v3/identidad/notificaciones`;

  private alertasSubject$ = new BehaviorSubject<AlertaCampanaItem[]>([]);
  public alertasActivas$ = this.alertasSubject$.asObservable();

  // Memoria temporal de OTPs generados en la sesión actual para mostrarlos en la campana si el usuario cierra el modal
  private otpsSesionMap = new Map<string, string>();
  private pollingSub?: Subscription;

  private authService = inject(AuthService);

  constructor() {
    effect(() => {
      if (this.authService.estaAutenticado()) {
        this.iniciarMonitoreoContinuo();
      } else {
        this.detenerMonitoreo();
        this.otpsSesionMap.clear();
        this.alertasSubject$.next([]);
      }
    });
  }

  ngOnDestroy(): void {
    this.detenerMonitoreo();
  }

  /**
   * Registra inmediatamente en la campana una solicitud de auto-préstamo recién creada (Estatus 1: SOLICITADO)
   * para que si el usuario cierra el modal sin validar el OTP, le avise que el trámite está incompleto.
   */
  registrarSolicitudPrestamoIncompletaLocal(params: {
    folio: string;
    otp: string;
    numControl: string;
    nombreTitular: string;
  }): void {
    if (params.folio && params.otp) {
      this.otpsSesionMap.set(params.folio.toUpperCase(), params.otp);
    }
    this.refrescarAhora();
  }

  /**
   * Elimina el OTP temporal y refresca la campana en cuanto el usuario completa la validación de las 6 casillas.
   */
  notificarPrestamoCompletadoConOtp(folio: string): void {
    if (folio) {
      this.otpsSesionMap.delete(folio.toUpperCase());
    }
    const filtradas = this.alertasSubject$.value.filter(
      a => a.folioExtraido?.toUpperCase() !== folio?.toUpperCase()
    );
    this.alertasSubject$.next(filtradas);
    this.refrescarAhora();
  }

  iniciarMonitoreoContinuo(): void {
    if (this.pollingSub) return;

    this.pollingSub = timer(0, 12000)
      .pipe(switchMap(() => this.cargarAlertasYPrestamosIncompletos()))
      .subscribe(listaUnificada => {
        this.alertasSubject$.next(listaUnificada);
      });
  }

  detenerMonitoreo(): void {
    this.pollingSub?.unsubscribe();
    this.pollingSub = undefined;
  }

  refrescarAhora(): void {
    if (!this.authService.estaAutenticado()) {
      this.alertasSubject$.next([]);
      return;
    }
    this.cargarAlertasYPrestamosIncompletos().subscribe(listaUnificada => {
      this.alertasSubject$.next(listaUnificada);
    });
  }

  private cargarAlertasYPrestamosIncompletos(): Observable<AlertaCampanaItem[]> {
    if (!this.authService.estaAutenticado()) {
      return of([]);
    }

    return forkJoin({
      alertasBd: this.http.get<any>(`${this.API_URL}/mis-alertas`).pipe(catchError(() => of([]))),
      misPrestamos: this.prestamoService.obtenerMisPrestamosActivos().pipe(catchError(() => of([])))
    }).pipe(
      // ...conserva intacto el resto del switchMap
      switchMap(({ alertasBd, misPrestamos }) => {
        const crudasBd = Array.isArray(alertasBd) ? alertasBd : alertasBd?.data || [];
        const alertasProcesadas: AlertaCampanaItem[] = crudasBd.map((item: any) =>
          this.enriquecerAlertaConNoRepudio(item)
        );

        const listaPrestamos = Array.isArray(misPrestamos)
          ? misPrestamos
          : (misPrestamos as any)?.data || (misPrestamos as any)?.prestamos || [];

        // Filtramos los préstamos del propio usuario que siguen en idEstatusPrestamo === 1 (SOLICITADO / INCOMPLETO)
        const prestamosSinCompletarOtp = listaPrestamos.filter((p: any) => {
          const idEst = Number(p.estatusPrestamo?.idEstatusPrestamo ?? p.idEstatusPrestamo ?? 0);
          const nombreEst = String(
            p.estatusPrestamo?.nombre || p.estatus?.nombre || p.estatus || ''
          ).toUpperCase();
          return (
            idEst === 1 ||
            nombreEst.includes('SOLICITAD') ||
            nombreEst.includes('PENDIENTE') ||
            (!p.fechaSalida && idEst !== 4 && idEst !== 5)
          );
        });

        // Por cada préstamo en estatus 1 (SOLICITADO), aseguramos que exista su alerta en la campana
        for (const prestamo of prestamosSinCompletarOtp) {
          const folio = String(prestamo.folio || '').toUpperCase();
          const numControl = prestamo.expediente?.numControl || prestamo.numControl || 'S/N';
          const persona = prestamo.expediente?.persona || prestamo.persona || {};
          const nombreAlumno = [persona.nombre, persona.primerApellido]
            .filter((v: string) => v && v.toUpperCase() !== 'N/A')
            .join(' ') || 'Expediente Físico';

          const otpGuardadoEnSesion = this.otpsSesionMap.get(folio);

          const indiceExistente = alertasProcesadas.findIndex(
            a => a.folioExtraido?.toUpperCase() === folio
          );

          if (indiceExistente > -1) {
            alertasProcesadas[indiceExistente].esNoRepudioOtp = true;
            alertasProcesadas[indiceExistente].esSolicitudIncompleta = true;
            alertasProcesadas[indiceExistente].prestamoRef = prestamo;
            if (otpGuardadoEnSesion && !alertasProcesadas[indiceExistente].otpExtraido) {
              alertasProcesadas[indiceExistente].otpExtraido = otpGuardadoEnSesion;
            }
          } else {
            alertasProcesadas.unshift({
              idNotificacion: `PENDING-OTP-${folio || numControl}`,
              titulo: `Solicitud de Préstamo Incompleta • ${folio}`,
              mensaje: `Tu auto-préstamo del expediente ${numControl} (${nombreAlumno}) aún no ha sido completado. Valida tu código OTP de 6 dígitos para activar la custodia física.`,
              leida: false,
              fechaEmision: prestamo.fechaSolicitud || prestamo.otpExpiracion || new Date(),
              esNoRepudioOtp: true,
              esSolicitudIncompleta: true,
              folioExtraido: folio,
              matriculaExtraida: numControl,
              otpExtraido: otpGuardadoEnSesion,
              prestamoRef: prestamo
            });
          }
        }

        return of(alertasProcesadas);
      })
    );
  }

  private readonly UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  marcarAlertaComoLeida(idNotificacion: string): Observable<any> {
    const idLimpio = (idNotificacion || '').trim();
    if (!idLimpio) {
      return of(null);
    }

    // 1. Snapshot para rollback atómico en caso de error de red o servidor
    const estadoPrevio = this.alertasSubject$.value;
    const filtradas = estadoPrevio.filter(a => a.idNotificacion !== idLimpio);
    this.alertasSubject$.next(filtradas);

    // 2. Alertas efímeras/locales (no existen en PostgreSQL)
    if (
      idLimpio.startsWith('PENDING-OTP-') ||
      idLimpio.startsWith('LOCAL-') ||
      !this.UUID_V4_REGEX.test(idLimpio)
    ) {
      return of(null);
    }

    // 3. Persistencia real en PostgreSQL con rollback si falla
    return this.http
      .patch(`${this.API_URL}/${encodeURIComponent(idLimpio)}/marcar-leida`, {})
      .pipe(
        catchError(() => {
          // Restaura la alerta en la campana para mantener 100% de verdad con la BD
          this.alertasSubject$.next(estadoPrevio);
          return of(null);
        })
      );
  }

  private enriquecerAlertaConNoRepudio(raw: any): AlertaCampanaItem {
    const titulo = String(raw.titulo || raw.asunto || 'Alerta Institucional SIGAH');
    const mensaje = String(raw.mensaje || raw.descripcion || '');
    const metadata = raw.metadataEnlace || raw.metadata_enlace || {};
    const textoCompleto = `${titulo} ${mensaje}`;

    const matchFolio = textoCompleto.match(/PR-\d{4}-\d{3,6}/i);
    const matchOtp =
      textoCompleto.match(/OTP[:\s]*\[?(\d{6})\]?/i) ||
      textoCompleto.match(/clave[:\s]*\[?(\d{6})\]?/i);
    const matchMatricula = textoCompleto.match(/\b([A-Z]?\d{8})\b/i);

    const folioExtraido = (metadata.folio || (matchFolio ? matchFolio[0] : '')).toUpperCase();
    const otpExtraido =
      metadata.otp || (matchOtp ? matchOtp[1] : undefined) || this.otpsSesionMap.get(folioExtraido);

    const esNoRepudioOtp = Boolean(
      metadata.esNoRepudioOtp ||
      raw.tipoAlerta === 'PRESTAMO_OTP_PENDIENTE' ||
      raw.tipo_alerta === 'PRESTAMO_OTP_PENDIENTE' ||
      raw.tipo_alerta === 'NO_REPUDIO_OTP' ||
      folioExtraido ||
      textoCompleto.toUpperCase().includes('OTP')
    );

    return {
      idNotificacion: raw.idNotificacion || raw.id_notificacion || `NOTIF-${Date.now()}`,
      titulo,
      mensaje,
      leida: Boolean(raw.leida),
      fechaEmision: raw.fechaEmision || raw.fecha_emision || new Date(),
      esNoRepudioOtp,
      esSolicitudIncompleta: Boolean(metadata.solicitudIncompleta || esNoRepudioOtp),
      folioExtraido: folioExtraido || undefined,
      otpExtraido,
      matriculaExtraida: metadata.numControl || (matchMatricula ? matchMatricula[1].toUpperCase() : undefined)
    };
  }
}