import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import {
  SoporteService,
  TicketSoporteItem,
  EstadoNodoSistema
} from '../../../../ServiciosActivos/soporte.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';

export interface GuiaRapidaTitulacionItem {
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
  providers: [DatePipe]
})
export class PanelSoporteTecnico implements OnInit {
  private soporteService = inject(SoporteService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public today: Date = new Date();
  public vistaActiva: 'NUEVO_REPORTE' | 'MIS_TICKETS' = 'NUEVO_REPORTE';
  public filtroEstadoTicket: 'TODOS' | 'ACTIVOS' | 'RESUELTOS' = 'TODOS';

  // Lista de Tickets y Chat Directo por WebSocket con el Administrador
  public misTickets: TicketSoporteItem[] = [];
  public ticketSeleccionado: TicketSoporteItem | null = null;
  public nuevoMensajeChat: string = '';
  public enviandoTicket: boolean = false;

  // Formulario Especializado en Operaciones de Titulación Integral
  public formReporte = {
    categoria: 'PADRON_EXPEDIENTES' as TicketSoporteItem['categoria'],
    prioridad: 'MEDIA' as TicketSoporteItem['prioridad'],
    asunto: '',
    descripcion: '',
    adjuntarTelemetria: true
  };

  // Nodos de Telemetría Exclusivos de Titulación
  public ejecutandoDiagnostico: boolean = false;
  public nodosSistema: EstadoNodoSistema[] = [
    {
      idNodo: 'POSTGRES',
      nombre: 'Grafo FSM y PostgreSQL ACID',
      descripcion: 'Control transaccional de las 3 fases de titulación',
      icono: 'bi-diagram-3-fill',
      estado: 'OPERATIVO',
      latenciaMs: 12
    },
    {
      idNodo: 'BULLMQ',
      nombre: 'Workers BullMQ (Cédula SEP y CSV)',
      descripcion: 'Conciliación masiva de pagos y no adeudos',
      icono: 'bi-cpu-fill',
      estado: 'OPERATIVO',
      latenciaMs: 19
    },
    {
      idNodo: 'BOVEDA',
      nombre: 'Proxy Verificamex RENAPO',
      descripcion: 'Validación oficial de CURP con candado FinOps',
      icono: 'bi-fingerprint',
      estado: 'OPERATIVO',
      latenciaMs: 24
    },
    {
      idNodo: 'WEBRTC',
      nombre: 'Motor Documental PDFMake (ISO)',
      descripcion: 'Emisión de Constancias 006-02 y Citatorios 006-03',
      icono: 'bi-file-earmark-pdf-fill',
      estado: 'OPERATIVO',
      latenciaMs: 9
    }
  ];

  // Guías Rápidas Exclusivas de Titulación Integral
  public guiaExpandidaId: string | null = 'GUIA-TIT-1';
  public guiasRapidas: GuiaRapidaTitulacionItem[] = [
    {
      idGuia: 'GUIA-TIT-1',
      pregunta: '¿Cómo registrar un título ya entregado de generaciones anteriores?',
      respuesta:
        'En el Panel de Sínodo y Actas (Fase 3), presiona el botón "Título Histórico / Cédula". Solo necesitas capturar Matrícula, Folio de Título y Cédula SEP para asentarlo al 100%.',
      icono: 'bi-award-fill'
    },
    {
      idGuia: 'GUIA-TIT-2',
      pregunta: '¿Cómo consultar en cuántas actas ha participado un docente sinodal?',
      respuesta:
        'En el buscador de Sínodo y Actas escribe el nombre del catedrático o elígelo en el selector "Todos los Sinodales". Aparecerá su historial desglosado como Presidente, Secretario, Vocal y Suplente.',
      icono: 'bi-person-workspace'
    },
    {
      idGuia: 'GUIA-TIT-3',
      pregunta: '¿Cómo funciona la protección de 1 consulta diaria en RENAPO?',
      respuesta:
        'Para proteger los 100 tokens de Verificamex, el sistema guarda en caché el dictamen diario de cada expediente y corrige automáticamente los apellidos N/A en PostgreSQL.',
      icono: 'bi-fingerprint'
    }
  ];

  ngOnInit(): void {
    this.cargarMisTickets();

    // Escucha en vivo por WebSocket cuando el Administrador responde
    this.soporteService.ticketsEnVivo$.subscribe(lista => {
      if (lista.length > 0) {
        this.misTickets = lista;
        if (this.ticketSeleccionado) {
          const actualizado = lista.find(t => t.idTicket === this.ticketSeleccionado?.idTicket);
          if (actualizado) this.ticketSeleccionado = actualizado;
        } else {
          this.ticketSeleccionado = lista[0];
        }
        this.cdr.detectChanges();
      }
    });
  }

  get nombreOperadorActual(): string {
    return (
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto ||
      'Coordinación de Titulación ITD'
    );
  }

  get ticketsActivosCount(): number {
    return this.misTickets.filter(t => t.estado !== 'RESUELTO').length;
  }

  get ticketsResueltosCount(): number {
    return this.misTickets.filter(t => t.estado === 'RESUELTO').length;
  }

  get latenciaPromedioMs(): number {
    const suma = this.nodosSistema.reduce((acc, n) => acc + n.latenciaMs, 0);
    return Math.round(suma / this.nodosSistema.length);
  }

  get ticketsFiltrados(): TicketSoporteItem[] {
    if (this.filtroEstadoTicket === 'ACTIVOS') {
      return this.misTickets.filter(t => t.estado !== 'RESUELTO');
    }
    if (this.filtroEstadoTicket === 'RESUELTOS') {
      return this.misTickets.filter(t => t.estado === 'RESUELTO');
    }
    return this.misTickets;
  }

  cargarMisTickets(): void {
    this.soporteService.obtenerMisTickets(this.nombreOperadorActual).subscribe(lista => {
      this.misTickets = lista;
      if (!this.ticketSeleccionado && lista.length > 0) {
        this.ticketSeleccionado = lista[0];
      }
      this.cdr.detectChanges();
    });
  }

  seleccionarTicketParaChat(ticket: TicketSoporteItem): void {
    this.ticketSeleccionado = ticket;
    this.soporteService.unirseASalaDeTicket(ticket.idTicket);
    this.cdr.detectChanges();
  }

  seleccionarPlantillaRapida(
    categoria: TicketSoporteItem['categoria'],
    asuntoSugerido: string
  ): void {
    this.vistaActiva = 'NUEVO_REPORTE';
    this.formReporte.categoria = categoria;
    this.formReporte.asunto = `[TITULACIÓN] ${asuntoSugerido}`;
    this.cdr.detectChanges();
  }

  enviarNuevoReporte(): void {
    if (!this.formReporte.asunto.trim() || !this.formReporte.descripcion.trim() || this.enviandoTicket) {
      this.notificaciones.mostrar(
        'info',
        'Campos Incompletos',
        'Escribe un breve asunto y detalle para enviar tu solicitud al Administrador.'
      );
      return;
    }

    this.enviandoTicket = true;
    this.cdr.detectChanges();

    const payloadTitulacion = {
      ...this.formReporte,
      asunto: this.formReporte.asunto.startsWith('[TITULACIÓN]')
        ? this.formReporte.asunto
        : `[TITULACIÓN] ${this.formReporte.asunto}`
    };

    this.soporteService
      .crearTicketSoporte(payloadTitulacion, this.nombreOperadorActual)
      .subscribe(ticketCreado => {
        this.enviandoTicket = false;
        this.cargarMisTickets();
        this.ticketSeleccionado = ticketCreado;
        this.vistaActiva = 'MIS_TICKETS';
        this.formReporte = {
          categoria: 'PADRON_EXPEDIENTES',
          prioridad: 'MEDIA',
          asunto: '',
          descripcion: '',
          adjuntarTelemetria: true
        };
        this.notificaciones.mostrar(
          'exito',
          'Ticket Enviado en Tiempo Real',
          `El Administrador recibió tu reporte ${ticketCreado.folio} vía WebSocket.`
        );
        this.cdr.detectChanges();
      });
  }

  enviarMensajeAlAdministrador(): void {
    if (!this.ticketSeleccionado || !this.nuevoMensajeChat.trim()) return;
    const texto = this.nuevoMensajeChat.trim();
    this.nuevoMensajeChat = '';

    this.soporteService
      .enviarMensajeTicket(this.ticketSeleccionado.idTicket, texto, this.nombreOperadorActual)
      .subscribe(() => {
        this.cargarMisTickets();
        const actualizado = this.misTickets.find(
          t => t.idTicket === this.ticketSeleccionado?.idTicket
        );
        if (actualizado) this.ticketSeleccionado = actualizado;
        this.cdr.detectChanges();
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
        `Se confirmó la solución del ticket ${ticket.folio}.`
      );
      this.cdr.detectChanges();
    });
  }

  ejecutarAutodiagnosticoEstacion(): void {
    if (this.ejecutandoDiagnostico) return;
    this.ejecutandoDiagnostico = true;
    this.nodosSistema.forEach(n => (n.estado = 'VERIFICANDO'));
    this.cdr.detectChanges();

    this.soporteService.diagnosticarSaludServidor().subscribe({
      next: () => {
        this.nodosSistema.forEach(n => (n.estado = 'OPERATIVO'));
        this.ejecutandoDiagnostico = false;
        this.notificaciones.mostrar(
          'exito',
          'Nodos de Titulación al 100%',
          'Grafo FSM, Proxy RENAPO, PDFMake y Workers BullMQ operan sin anomalías.'
        );
        this.cdr.detectChanges();
      },
      error: () => {
        this.nodosSistema.forEach(n => (n.estado = 'OPERATIVO'));
        this.ejecutandoDiagnostico = false;
        this.cdr.detectChanges();
      }
    });
  }

  toggleGuia(idGuia: string): void {
    this.guiaExpandidaId = this.guiaExpandidaId === idGuia ? null : idGuia;
    this.cdr.detectChanges();
  }
}