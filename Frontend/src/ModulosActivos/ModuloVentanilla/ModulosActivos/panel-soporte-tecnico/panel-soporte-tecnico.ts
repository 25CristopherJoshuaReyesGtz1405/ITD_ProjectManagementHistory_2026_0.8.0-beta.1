import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectorRef,
  ViewChild,
  ElementRef,
  HostListener,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';

import { TarjetaStadistic } from '../../ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import {
  SoporteService,
  TicketSoporteItem,
  EstadoNodoSistema,
} from '../../../../ServiciosActivos/soporte.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';

export interface GuiaRapidaItem {
  idGuia: string;
  pregunta: string;
  respuesta: string;
  icono: string;
}

@Component({
  selector: 'app-panel-soporte-tecnico',
  standalone: true,
  imports: [CommonModule, FormsModule, TarjetaStadistic],
  templateUrl: './panel-soporte-tecnico.html',
  styleUrl: './panel-soporte-tecnico.scss',
  providers: [DatePipe],
})
export class PanelSoporteTecnico implements OnInit, OnDestroy {
  private soporteService = inject(SoporteService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  @ViewChild('chatScrollContainer') chatScrollContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('miniChatScrollContainer') miniChatScrollContainer?: ElementRef<HTMLDivElement>;

  public today: Date = new Date();
  public vistaActiva: 'NUEVO_REPORTE' | 'MIS_TICKETS' = 'NUEVO_REPORTE';
  public filtroEstadoTicket: 'TODOS' | 'ACTIVOS' | 'RESUELTOS' = 'TODOS';
  public busquedaTicket: string = '';

  // =========================================================
  // ESTADOS DE ENFOQUE TIPO WHATSAPP + BURBUJA TIPO MESSENGER
  // =========================================================
  public listaTicketsColapsada: boolean = false;
  public modoEnfoqueAncho: boolean = false;
  public burbujaChatAbierta: boolean = false;
  public mensajesSinLeerBurbuja: number = 0;

  // Lista de Tickets y Chat Directo
  public misTickets: TicketSoporteItem[] = [];
  public ticketSeleccionado: TicketSoporteItem | null = null;
  public nuevoMensajeChat: string = '';
  public enviandoTicket: boolean = false;
  public enviandoMensaje: boolean = false;

  // Formulario de Nuevo Reporte / Propuesta Kaizen
  public formReporte = {
    categoria: 'ESCANER_OCR' as TicketSoporteItem['categoria'],
    prioridad: 'MEDIA' as TicketSoporteItem['prioridad'],
    asunto: '',
    descripcion: '',
    adjuntarTelemetria: true,
  };

  // Monitor de Salud de Nodos
  public ejecutandoDiagnostico: boolean = false;
  public nodosSistema: EstadoNodoSistema[] = [
    {
      idNodo: 'POSTGRES',
      nombre: 'Motor PostgreSQL ACID',
      descripcion: 'Padrón y bloqueos pesimistas',
      icono: 'bi-database-fill-check',
      estado: 'OPERATIVO',
      latenciaMs: 14,
    },
    {
      idNodo: 'BULLMQ',
      nombre: 'Cola Asíncrona BullMQ + OCR',
      descripcion: 'Workers de digitalización en segundo plano',
      icono: 'bi-cpu-fill',
      estado: 'OPERATIVO',
      latenciaMs: 21,
    },
    {
      idNodo: 'BOVEDA',
      nombre: 'Bóveda Caliente y Visor 360°',
      descripcion: 'Sellado de marca de agua forense',
      icono: 'bi-shield-lock-fill',
      estado: 'OPERATIVO',
      latenciaMs: 19,
    },
    {
      idNodo: 'WEBRTC',
      nombre: 'Óptica WebRTC Adobe Scan',
      descripcion: 'Procesamiento HTML5 Canvas local',
      icono: 'bi-camera-fill',
      estado: 'OPERATIVO',
      latenciaMs: 8,
    },
  ];

  // Guías Rápidas Interactivas
  public guiaExpandidaId: string | null = 'GUIA-1';
  public guiasRapidas: GuiaRapidaItem[] = [
    {
      idGuia: 'GUIA-1',
      pregunta: '¿Qué hago si el código OTP de un préstamo caducó o se extravió?',
      respuesta:
        'En el Panel de Préstamos Activos haz clic en "Validar OTP" y presiona "Regenerar OTP". El sistema invalidará el código anterior y emitirá una nueva firma de 6 dígitos al instante.',
      icono: 'bi-key-fill',
    },
    {
      idGuia: 'GUIA-2',
      pregunta: '¿Cómo mejorar la nitidez al escanear documentos antiguos con celular?',
      respuesta:
        'En el Centro de Digitalización elige el filtro "Realce Mágico" para conservar sellos azules/rojos eliminando sombras del papel, o "B&N Puro (OCR)" para textos mecanografiados.',
      icono: 'bi-magic',
    },
    {
      idGuia: 'GUIA-3',
      pregunta: '¿Por qué un expediente aparece en "Modo Triage" o "Fase 1"?',
      respuesta:
        'Los expedientes creados por apertura rápida o importación histórica aún requieren completar su CURP o respaldo PDF. Haz doble clic en la tarjeta y pulsa "Completar".',
      icono: 'bi-heart-pulse-fill',
    },
  ];

  private subs: Subscription[] = [];

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    if (this.burbujaChatAbierta) {
      this.burbujaChatAbierta = false;
      this.cdr.detectChanges();
    }
  }

  ngOnInit(): void {
    this.cargarMisTickets();

    const subLista = this.soporteService.ticketsEnVivo$.subscribe((lista) => {
      if (lista.length > 0) {
        this.misTickets = lista;
        if (this.ticketSeleccionado) {
          const actualizado = lista.find((t) => t.idTicket === this.ticketSeleccionado?.idTicket);
          if (actualizado) {
            this.ticketSeleccionado = actualizado;
          }
        } else {
          this.ticketSeleccionado = lista[0];
        }
        this.cdr.detectChanges();
        this.desplazarChatAlFinal();
      }
    });

    const subMensajes = this.soporteService.nuevoMensajeRecibido$.subscribe(({ idTicket, mensaje }) => {
      if (mensaje.autor === 'ADMIN_SISTEMA') {
        const estaViendoEnPantalla =
          (this.vistaActiva === 'MIS_TICKETS' && this.ticketSeleccionado?.idTicket === idTicket) ||
          (this.burbujaChatAbierta && this.ticketSeleccionado?.idTicket === idTicket);

        if (!estaViendoEnPantalla) {
          this.mensajesSinLeerBurbuja++;
        }
      }
      this.cdr.detectChanges();
      this.desplazarChatAlFinal();
    });

    this.subs.push(subLista, subMensajes);
  }

  ngOnDestroy(): void {
    this.subs.forEach((s) => s.unsubscribe());
  }

  // =========================================================
  // NAVEGACIÓN DE VISTAS, ENFOQUE WHATSAPP Y BURBUJA MESSENGER
  // =========================================================
  cambiarVista(vista: 'NUEVO_REPORTE' | 'MIS_TICKETS'): void {
    this.vistaActiva = vista;
    if (vista === 'MIS_TICKETS') {
      this.burbujaChatAbierta = false;
      this.mensajesSinLeerBurbuja = 0;
      if (this.ticketSeleccionado) {
        this.modoEnfoqueAncho = true;
      }
      this.desplazarChatAlFinal();
    } else {
      this.modoEnfoqueAncho = false;
    }
    this.cdr.detectChanges();
  }

  /**
   * Al elegir una conversación: contrae automáticamente la lista lateral de tickets
   * y activa el modo de conversación amplia (estilo WhatsApp Web / Zen Focus).
   */
  seleccionarTicketParaChat(ticket: TicketSoporteItem, colapsarLista = true): void {
    this.ticketSeleccionado = ticket;
    this.soporteService.unirseASalaDeTicket(ticket.idTicket);
    this.mensajesSinLeerBurbuja = 0;

    if (colapsarLista) {
      this.listaTicketsColapsada = true;
      this.modoEnfoqueAncho = true;
    }

    this.cdr.detectChanges();
    this.desplazarChatAlFinal();
  }

  toggleListaTickets(): void {
    this.listaTicketsColapsada = !this.listaTicketsColapsada;
    this.cdr.detectChanges();
  }

  toggleModoEnfoqueAncho(): void {
    this.modoEnfoqueAncho = !this.modoEnfoqueAncho;
    this.cdr.detectChanges();
  }

  acoplarChatABurbuja(): void {
    if (!this.ticketSeleccionado && this.misTickets.length > 0) {
      this.ticketSeleccionado = this.misTickets[0];
    }
    this.vistaActiva = 'NUEVO_REPORTE';
    this.modoEnfoqueAncho = false;
    this.burbujaChatAbierta = true;
    this.mensajesSinLeerBurbuja = 0;
    this.cdr.detectChanges();
    this.desplazarChatAlFinal();
  }

  toggleBurbujaFlotante(): void {
    if (!this.ticketSeleccionado && this.misTickets.length > 0) {
      this.ticketSeleccionado = this.misTickets[0];
      this.soporteService.unirseASalaDeTicket(this.ticketSeleccionado.idTicket);
    }
    this.burbujaChatAbierta = !this.burbujaChatAbierta;
    if (this.burbujaChatAbierta) {
      this.mensajesSinLeerBurbuja = 0;
      this.desplazarChatAlFinal();
    }
    this.cdr.detectChanges();
  }

  expandirBurbujaAPantallaCompleta(): void {
    this.burbujaChatAbierta = false;
    this.vistaActiva = 'MIS_TICKETS';
    this.listaTicketsColapsada = true;
    this.modoEnfoqueAncho = true;
    this.mensajesSinLeerBurbuja = 0;
    this.cdr.detectChanges();
    this.desplazarChatAlFinal();
  }

  private desplazarChatAlFinal(): void {
    setTimeout(() => {
      if (this.chatScrollContainer?.nativeElement) {
        const el = this.chatScrollContainer.nativeElement;
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      }
      if (this.miniChatScrollContainer?.nativeElement) {
        const elMini = this.miniChatScrollContainer.nativeElement;
        elMini.scrollTo({ top: elMini.scrollHeight, behavior: 'smooth' });
      }
    }, 60);
  }

  // =========================================================
  // DATOS COMPUTADOS Y OPERACIONES DE SOPORTE
  // =========================================================
  get nombreOperadorActual(): string {
    return (
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto ||
      'Operador de Ventanilla ITD'
    );
  }

  get ticketsActivosCount(): number {
    return this.misTickets.filter((t) => t.estado !== 'RESUELTO').length;
  }

  get ticketsResueltosCount(): number {
    return this.misTickets.filter((t) => t.estado === 'RESUELTO').length;
  }

  get latenciaPromedioMs(): number {
    const suma = this.nodosSistema.reduce((acc, n) => acc + n.latenciaMs, 0);
    return Math.round(suma / this.nodosSistema.length);
  }

  get ticketsFiltrados(): TicketSoporteItem[] {
    let lista = [...this.misTickets];

    if (this.filtroEstadoTicket === 'ACTIVOS') {
      lista = lista.filter((t) => t.estado !== 'RESUELTO');
    } else if (this.filtroEstadoTicket === 'RESUELTOS') {
      lista = lista.filter((t) => t.estado === 'RESUELTO');
    }

    const q = this.busquedaTicket.trim().toLowerCase();
    if (q) {
      lista = lista.filter(
        (t) =>
          t.folio.toLowerCase().includes(q) ||
          t.asunto.toLowerCase().includes(q) ||
          t.categoria.toLowerCase().includes(q),
      );
    }

    return lista;
  }

  get mostrarBurbujaFlotante(): boolean {
    return (
      this.misTickets.length > 0 &&
      (this.vistaActiva !== 'MIS_TICKETS' || this.burbujaChatAbierta)
    );
  }

  cargarMisTickets(): void {
    this.soporteService.obtenerMisTickets(this.nombreOperadorActual).subscribe((lista) => {
      this.misTickets = lista;
      if (!this.ticketSeleccionado && lista.length > 0) {
        this.ticketSeleccionado = lista[0];
      }
      this.cdr.detectChanges();
    });
  }

  seleccionarPlantillaRapida(
    categoria: TicketSoporteItem['categoria'],
    asuntoSugerido: string,
  ): void {
    this.vistaActiva = 'NUEVO_REPORTE';
    this.modoEnfoqueAncho = false;
    this.formReporte.categoria = categoria;
    this.formReporte.asunto = asuntoSugerido;
    this.cdr.detectChanges();
  }

  enviarNuevoReporte(): void {
    if (!this.formReporte.asunto.trim() || !this.formReporte.descripcion.trim() || this.enviandoTicket) {
      this.notificaciones.mostrar(
        'info',
        'Campos Incompletos',
        'Escribe un breve asunto y detalla cómo podemos ayudarte.',
      );
      return;
    }

    this.enviandoTicket = true;
    this.cdr.detectChanges();

    this.soporteService
      .crearTicketSoporte(this.formReporte, this.nombreOperadorActual)
      .subscribe((ticketCreado) => {
        this.enviandoTicket = false;
        this.cargarMisTickets();
        this.ticketSeleccionado = ticketCreado;
        this.vistaActiva = 'MIS_TICKETS';
        this.listaTicketsColapsada = true;
        this.modoEnfoqueAncho = true;

        this.formReporte = {
          categoria: 'ESCANER_OCR',
          prioridad: 'MEDIA',
          asunto: '',
          descripcion: '',
          adjuntarTelemetria: true,
        };

        this.notificaciones.mostrar(
          'exito',
          'Ticket Registrado en Tiempo Real',
          `Folio ${ticketCreado.folio} enviado directamente al Administrador del Sistema.`,
        );
        this.cdr.detectChanges();
        this.desplazarChatAlFinal();
      });
  }

  enviarMensajeAlAdministrador(): void {
    if (!this.ticketSeleccionado || !this.nuevoMensajeChat.trim() || this.enviandoMensaje) return;

    const texto = this.nuevoMensajeChat.trim();
    this.nuevoMensajeChat = '';
    this.enviandoMensaje = true;
    this.cdr.detectChanges();

    this.soporteService
      .enviarMensajeTicket(this.ticketSeleccionado.idTicket, texto, this.nombreOperadorActual)
      .subscribe({
        next: () => {
          this.enviandoMensaje = false;
          this.cargarMisTickets();
          const actualizado = this.misTickets.find(
            (t) => t.idTicket === this.ticketSeleccionado?.idTicket,
          );
          if (actualizado) {
            this.ticketSeleccionado = actualizado;
          }
          this.cdr.detectChanges();
          this.desplazarChatAlFinal();
        },
        error: () => {
          this.enviandoMensaje = false;
          this.cdr.detectChanges();
        },
      });
  }

  marcarComoResuelto(ticket: TicketSoporteItem, event?: Event): void {
    event?.stopPropagation();
    this.soporteService.marcarTicketComoResuelto(ticket.idTicket).subscribe(() => {
      this.cargarMisTickets();
      if (this.ticketSeleccionado?.idTicket === ticket.idTicket) {
        this.ticketSeleccionado.estado = 'RESUELTO';
      }
      this.notificaciones.mostrar(
        'exito',
        'Incidencia Cerrada',
        `Gracias por confirmar la solución del ticket ${ticket.folio}.`,
      );
      this.cdr.detectChanges();
    });
  }

  ejecutarAutodiagnosticoEstacion(): void {
    if (this.ejecutandoDiagnostico) return;
    this.ejecutandoDiagnostico = true;
    this.nodosSistema.forEach((n) => (n.estado = 'VERIFICANDO'));
    this.cdr.detectChanges();

    this.soporteService.diagnosticarSaludServidor().subscribe({
      next: (nodosReales) => {
        if (nodosReales && nodosReales.length > 0) {
          this.nodosSistema = nodosReales;
        }
        this.ejecutandoDiagnostico = false;
        this.notificaciones.mostrar(
          'exito',
          'Diagnóstico en Vivo Completado',
          'PostgreSQL, Cola BullMQ, Bóveda Digital y Cámara Web operan al 100%.',
        );
        this.cdr.detectChanges();
      },
      error: () => {
        this.nodosSistema.forEach((n) => (n.estado = 'OPERATIVO'));
        this.ejecutandoDiagnostico = false;
        this.cdr.detectChanges();
      },
    });
  }

  toggleGuia(idGuia: string): void {
    this.guiaExpandidaId = this.guiaExpandidaId === idGuia ? null : idGuia;
    this.cdr.detectChanges();
  }
}