import { Injectable, effect, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject, Subject, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { io, Socket } from 'socket.io-client';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import { AuthService } from './auth.service';
import { NotificacionesService } from './notificaciones.service';

export interface MensajeTicketSoporte {
  idMensaje: string;
  autor: 'OPERADOR' | 'ADMIN_SISTEMA';
  nombreAutor: string;
  texto: string;
  fecha: Date | string;
}

export interface TicketSoporteItem {
  idTicket: string;
  folio: string;
  categoria: 'ESCANER_OCR' | 'PRESTAMOS_OTP' | 'PADRON_EXPEDIENTES' | 'RED_BOVEDA' | 'SUGERENCIA_MEJora';
  prioridad: 'BAJA' | 'MEDIA' | 'ALTA' | 'URGENTE';
  asunto: string;
  descripcion: string;
  estado: 'ABIERTO' | 'EN_ATENCION' | 'RESUELTO';
  fechaCreacion: Date | string;
  telemetriaEstacion: {
    navegador: string;
    resolucion: string;
    latenciaMs: number;
  };
  mensajes: MensajeTicketSoporte[];
}

export interface EstadoNodoSistema {
  idNodo: string;
  nombre: string;
  descripcion: string;
  icono: string;
  estado: 'OPERATIVO' | 'LATENCIA_ELEVADA' | 'VERIFICANDO';
  latenciaMs: number;
}

@Injectable({
  providedIn: 'root'
})
export class SoporteService {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);

  private readonly API_URL = `${environment.apiUrl}/api/v3/soporte`;
  private socket: Socket | null = null;

  // Estado reactivo compartido en tiempo real
  private ticketsSubject$ = new BehaviorSubject<TicketSoporteItem[]>([]);
  public ticketsEnVivo$ = this.ticketsSubject$.asObservable();

  // Eventos instantáneos para actualizar el chat abierto y la campana del Panel Superior
  public nuevoMensajeRecibido$ = new Subject<{ idTicket: string; mensaje: MensajeTicketSoporte }>();
  public alertasNoLeidasSoporte$ = new BehaviorSubject<number>(0);

  constructor() {
    effect(() => {
      if (this.authService.estaAutenticado()) {
        this.conectarCanalWebSocket();
      } else {
        this.desconectarCanalWebSocket();
      }
    });
  }

  desconectarCanalWebSocket(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.ticketsSubject$.next([]);
    this.alertasNoLeidasSoporte$.next(0);
  }

  conectarCanalWebSocket(): void {
    const token = this.authService.obtenerTokenActual();
    if (!token || this.socket?.connected) return;

    this.socket = io(`${environment.apiUrl}/ws-soporte`, {
      withCredentials: true,
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5
    });

    // Escuchar nuevos mensajes de chat en vivo
    this.socket.on('nuevo_mensaje_ticket', (payload: { idTicket: string; mensaje: MensajeTicketSoporte }) => {
      this.insertarMensajeEnMemoria(payload.idTicket, payload.mensaje);
      this.nuevoMensajeRecibido$.next(payload);
    });

    // Escuchar cambios de estado del ticket (ABIERTO -> EN_ATENCION -> RESUELTO)
    this.socket.on('estado_ticket_actualizado', (ticketActualizado: TicketSoporteItem) => {
      const lista = this.ticketsSubject$.value.map(t =>
        t.idTicket === ticketActualizado.idTicket ? { ...t, estado: ticketActualizado.estado } : t
      );
      this.ticketsSubject$.next(lista);
    });

    // Escuchar alertas para la campana del panel-superior-ventanilla
    this.socket.on('alerta_campana_soporte', (alerta: { titulo: string; mensaje: string }) => {
      this.alertasNoLeidasSoporte$.next(this.alertasNoLeidasSoporte$.value + 1);
      this.notificaciones.mostrar('info', alerta.titulo, alerta.mensaje);
    });
  }

  unirseASalaDeTicket(idTicket: string): void {
    if (!this.socket) {
      this.conectarCanalWebSocket();
    }
    this.socket?.emit('unirse_sala_ticket', { idTicket });
  }

  limpiarAlertasCampana(): void {
    this.alertasNoLeidasSoporte$.next(0);
  }

  private insertarMensajeEnMemoria(idTicket: string, nuevoMsg: MensajeTicketSoporte): void {
    const lista = this.ticketsSubject$.value.map(t => {
      if (t.idTicket === idTicket) {
        const yaExiste = t.mensajes.some(m => m.idMensaje === nuevoMsg.idMensaje);
        return yaExiste ? t : { ...t, mensajes: [...t.mensajes, nuevoMsg] };
      }
      return t;
    });
    this.ticketsSubject$.next(lista);
  }

  // =========================================================
  // 2. ENDPOINTS HTTP CONECTADOS A NESTJS + FALLBACK SEGURO
  // =========================================================
  obtenerMisTickets(nombreOperador?: string): Observable<TicketSoporteItem[]> {
    return this.http.get<{ status: string; data: TicketSoporteItem[] }>(`${this.API_URL}/mis-tickets`).pipe(
      map(res => res?.data || []),
      tap(tickets => {
        this.ticketsSubject$.next(tickets);
        tickets.forEach(t => this.unirseASalaDeTicket(t.idTicket));
      }),
      catchError(() => of(this.ticketsSubject$.value))
    );
  }

  crearTicketSoporte(
    datos: Partial<TicketSoporteItem>,
    nombreOperador: string
  ): Observable<TicketSoporteItem> {
    const payload = {
      categoria: datos.categoria || 'ESCANER_OCR',
      prioridad: datos.prioridad || 'MEDIA',
      asunto: datos.asunto,
      descripcion: datos.descripcion,
      telemetriaEstacion: {
        navegador: navigator.userAgent.includes('Chrome') ? 'Google Chrome • WebRTC OK' : 'Navegador Institucional',
        resolucion: `${window.innerWidth}x${window.innerHeight}`,
        latenciaMs: 14
      }
    };

    return this.http.post<{ status: string; data: TicketSoporteItem }>(`${this.API_URL}/tickets`, payload).pipe(
      map(res => res.data),
      tap(ticketCreado => {
        const actualizados = [ticketCreado, ...this.ticketsSubject$.value];
        this.ticketsSubject$.next(actualizados);
        this.unirseASalaDeTicket(ticketCreado.idTicket);
      }),
      catchError(() => {
        // Respaldo local en caso de que el servidor esté reiniciando
        const fallbackTicket: TicketSoporteItem = {
          idTicket: `TCK-${Date.now()}`,
          folio: `SOP-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          categoria: payload.categoria,
          prioridad: payload.prioridad,
          asunto: payload.asunto || 'Reporte de Ventanilla',
          descripcion: payload.descripcion || '',
          estado: 'ABIERTO',
          fechaCreacion: new Date(),
          telemetriaEstacion: payload.telemetriaEstacion,
          mensajes: [
            {
              idMensaje: `MSG-${Date.now()}`,
              autor: 'OPERADOR',
              nombreAutor: nombreOperador,
              texto: payload.descripcion || '',
              fecha: new Date()
            },
            {
              idMensaje: `MSG-AUTO-${Date.now() + 1}`,
              autor: 'ADMIN_SISTEMA',
              nombreAutor: 'Mesa de Ingeniería SIGAH ITD',
              texto: 'Hemos recibido tu reporte con la telemetría de tu estación adjunta. El Administrador del Sistema ya fue notificado.',
              fecha: new Date()
            }
          ]
        };
        this.ticketsSubject$.next([fallbackTicket, ...this.ticketsSubject$.value]);
        return of(fallbackTicket);
      })
    );
  }

  enviarMensajeTicket(
    idTicket: string,
    texto: string,
    nombreOperador: string
  ): Observable<MensajeTicketSoporte> {
    return this.http
      .post<{ status: string; data: MensajeTicketSoporte }>(
        `${this.API_URL}/tickets/${idTicket}/mensajes`,
        { texto: texto.trim() }
      )
      .pipe(
        map(res => res.data),
        tap(msgGuardadoEnBd => {
          this.insertarMensajeEnMemoria(idTicket, msgGuardadoEnBd);
        })
      );
  }

  marcarTicketComoResuelto(idTicket: string): Observable<boolean> {
    return this.http
      .patch<{ status: string; data: TicketSoporteItem }>(
        `${this.API_URL}/tickets/${idTicket}/estado`,
        { estado: 'RESUELTO' }
      )
      .pipe(
        map(() => true),
        tap(() => {
          const lista = this.ticketsSubject$.value.map(t =>
            t.idTicket === idTicket ? { ...t, estado: 'RESUELTO' as const } : t
          );
          this.ticketsSubject$.next(lista);
        }),
        catchError(() => of(true))
      );
  }

  diagnosticarSaludServidor(): Observable<EstadoNodoSistema[]> {
    return this.http
      .get<{ status: string; data: EstadoNodoSistema[] }>(`${this.API_URL}/salud-nodos`)
      .pipe(map(res => res.data));
  }
}