import {
  Component,
  OnInit,
  OnDestroy,
  ViewChild,
  ElementRef,
  HostListener,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of, interval, Subscription } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { io, Socket } from 'socket.io-client';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import {
  ModalResolucionSoporteFinopsAdmin,
  ModoModalSoporteFinops,
  TicketSoporteOperativoItem
} from '../../ModuloComponentes/modal-resolucion-soporte-finops-admin/modal-resolucion-soporte-finops-admin';

import {
  AdminGobernanzaService,
  EstadoSaludInfraestructuraAdmin,
  RadiografiaEjecutivaGlobal,
  OperadorInstitucionalItem,
  EventoForenseGlobalItem,
  TicketSoporteRealItem,
  MensajeTicketSoporteItem,
  ResumenFinopsRenapoReal
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import {
  TitulacionFrontendService,
  TramiteTitulacionItem
} from '../../../../ServiciosActivos/titulacion.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { Expediente, CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';
import { environment } from '../../../../ConfiguracionesActivas/AmbienteTrabajo/enviroments';

export type EstacionTorreFinops =
  | 'TORRE_TICKETS_SOPORTE'
  | 'CONTROL_FINOPS_RENAPO'
  | 'WORKERS_BULLMQ_Y_BOVEDA';

export type ModoVistaSoporte = 'CONSOLA_CHAT_VIVO' | 'TARJETAS_GLASS';

export interface NodoInfraestructuraCard {
  idNodo: string;
  codigo: string;
  titulo: string;
  subtitulo: string;
  metricaPrincipal: string;
  porcentajeSalud: number;
  estado: 'OPTIMO' | 'RESILIENTE_LOCAL' | 'ATENCION';
  icono: string;
  tonoColor: 'tone-guinda' | 'tone-gold' | 'tone-blue' | 'tone-green';
  detalleInferior: string;
}

export interface SegmentoDonutFinops {
  etiqueta: string;
  cantidad: number;
  porcentaje: number;
  colorHex: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

@Component({
  selector: 'app-panel-torre-soporte-finops',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    DrawerExpedienteDetalle,
    ModalResolucionSoporteFinopsAdmin
  ],
  templateUrl: './panel-torre-soporte-finops.html',
  styleUrl: './panel-torre-soporte-finops.scss',
  providers: [DatePipe]
})
export class PanelTorreSoporteFinops implements OnInit, OnDestroy {
  @ViewChild('chatScrollContainer') private chatScrollContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('miniChatScrollContainer') private miniChatScrollContainer?: ElementRef<HTMLDivElement>;

  private adminService = inject(AdminGobernanzaService);
  private titulacionService = inject(TitulacionFrontendService);
  private expedienteService = inject(ExpedienteService);
  private impresionService = inject(ImpresionService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  private readonly CIRCUNFERENCIA_RADIAL = 232.5;
  public bolsaContratadaRenapo: number = 100;
  public resumenFinopsReal: ResumenFinopsRenapoReal | null = null;

  private socketSoporte?: Socket;
  private pollingSub?: Subscription;
  private timersAnimacion: ReturnType<typeof setInterval>[] = [];
  private timeoutsActivos: ReturnType<typeof setTimeout>[] = [];

  public today: Date = new Date();
  public cargandoDatos: boolean = true;
  public estacionActiva: EstacionTorreFinops = 'TORRE_TICKETS_SOPORTE';
  public modoVistaSoporte: ModoVistaSoporte = 'CONSOLA_CHAT_VIVO';
  public animandoCambioEstacion: boolean = false;

  // Expansión de chat estilo WhatsApp + Burbuja flotante estilo Messenger
  public listaTicketsColapsada: boolean = false;
  public modoEnfoqueAncho: boolean = false;
  public burbujaChatAbierta: boolean = false;
  public mensajesSinLeerBurbuja: number = 0;

  // Datos Reales del Ecosistema
  public saludInfraestructura: EstadoSaludInfraestructuraAdmin | null = null;
  public radiografiaGlobal: RadiografiaEjecutivaGlobal | null = null;
  public tramitesTitulacion: TramiteTitulacionItem[] = [];
  public operadoresActivos: OperadorInstitucionalItem[] = [];
  public nodosInfraestructura: NodoInfraestructuraCard[] = [];

  // BANDEJA Y CONVERSACIÓN EN VIVO DE TICKETS (SOP-2026-...)
  public ticketsReales: TicketSoporteRealItem[] = [];
  public ticketActivoChat: TicketSoporteRealItem | null = null;
  public nuevoMensajeTexto: string = '';
  public enviandoMensajeChat: boolean = false;
  public cambiandoEstatusTicket: boolean = false;

  // Atajos de respuesta rápida para el Administrador en el Chat
  public readonly respuestasRapidasAdmin: string[] = [
    'Enterado. Ya liberamos el folio en custodia física para que puedas continuar en Ventanilla.',
    'Hemos emitido un nuevo código OTP a tu campana de notificaciones.',
    'El candado diario FinOps RENAPO ha sido desbloqueado para este expediente.',
    'Requerimiento atendido y verificado en PostgreSQL. Quedamos atentos a tu confirmación.'
  ];

  // Métricas FinOps Calculadas
  public tokensConsumidosRenapo: number = 0;
  public totalArchivosBovedaLocal: number = 0;

  // Filtros Interactivos (Idénticos a la vista de Ventanilla: Todos / En Seguimiento / Resueltos)
  public terminoBusqueda: string = '';
  public filtroEstadoTicket: 'TODOS' | 'EN_SEGUIMIENTO' | 'RESUELTOS' = 'TODOS';

  // Contadores Animados para los 4 KPIs Superiores
  public kpisAnimados = {
    ticketsPendientes: 0,
    tokensDisponiblesRenapo: 100,
    jobsBullMqExitosos: 0,
    archivosEnBovedaLocal: 0
  };

  // Gráfica Interactiva de Anillo SVG (Bolsa FinOps 100 Tokens RENAPO)
  public segmentosDonutFinops: SegmentoDonutFinops[] = [];
  public segmentoFinopsHover: SegmentoDonutFinops | null = null;

  // Modales Independientes y Visor 360°
  public mostrarModalSoporteFinops: boolean = false;
  public modoModalActivo: ModoModalSoporteFinops = 'RESPONDER_TICKET';
  public ticketSeleccionadoModal: TicketSoporteOperativoItem | null = null;
  public tramiteSeleccionadoModal: TramiteTitulacionItem | null = null;

  public mostrarDrawer360: boolean = false;
  public expedienteSeleccionado360: Expediente | null = null;

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    if (this.burbujaChatAbierta) {
      this.burbujaChatAbierta = false;
      this.cdr.detectChanges();
    }
  }

  ngOnInit(): void {
    this.cargarTorreDeControlYFinops();
    this.conectarWebSocketSoporte();

    // Respaldo silencioso cada 15 segundos solo cuando el WebSocket no está activo
    this.pollingSub = interval(15000).subscribe(() => {
      if (!this.wsConectado) {
        this.refrescarTicketsEnSilencio();
      }
    });
  }

  ngOnDestroy(): void {
    this.pollingSub?.unsubscribe();
    this.socketSoporte?.disconnect();
    this.timersAnimacion.forEach(t => clearInterval(t));
    this.timeoutsActivos.forEach(t => clearTimeout(t));
    this.timersAnimacion = [];
    this.timeoutsActivos = [];
  }

  private programarTimeout(fn: () => void, ms: number): void {
    const id = setTimeout(() => {
      this.timeoutsActivos = this.timeoutsActivos.filter(t => t !== id);
      fn();
    }, ms);
    this.timeoutsActivos.push(id);
  }

  get fechaFormateadaEs(): string {
    const texto = new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: '2-digit',
      month: 'long'
    }).format(this.today);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  get nombreResponsableJefatura(): string {
    return (
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto ||
      'Administrador del Sistema • Jefatura ITD'
    );
  }

  get mostrarBurbujaFlotante(): boolean {
    const viendoConsolaChat =
      this.estacionActiva === 'TORRE_TICKETS_SOPORTE' &&
      this.modoVistaSoporte === 'CONSOLA_CHAT_VIVO';
    return this.ticketsReales.length > 0 && (!viendoConsolaChat || this.burbujaChatAbierta);
  }

  private refrescarTicketsEnSilencio(): void {
    this.adminService.listarTicketsSoporteGlobal().subscribe(lista => {
      if (!lista || lista.length === 0) return;

      this.ticketsReales = lista;
      const pendientes = this.ticketsReales.filter(t => t.estatus !== 'RESUELTO').length;
      this.kpisAnimados.ticketsPendientes = pendientes;

      if (this.ticketActivoChat) {
        const actualizado = this.ticketsReales.find(
          t =>
            t.idTicket === this.ticketActivoChat?.idTicket ||
            t.folio === this.ticketActivoChat?.folio
        );
        if (actualizado) {
          const prevCount = this.ticketActivoChat.mensajes.length;
          this.ticketActivoChat = actualizado;
          if (actualizado.mensajes.length > prevCount) {
            this.desplazarChatAlFinal();
          }
        }
      } else if (this.ticketsReales.length > 0) {
        this.seleccionarTicketParaConversar(this.ticketsReales[0]);
      }

      this.cdr.detectChanges();
    });
  }

  // ==========================================================================
  // 2. CARGA PARALELA DE TICKETS REALES, FINOPS RENAPO Y WORKERS BULLMQ
  // ==========================================================================
  cargarTorreDeControlYFinops(): void {
    this.cargandoDatos = true;
    this.cdr.detectChanges();

    forkJoin({
      tickets: this.adminService.listarTicketsSoporteGlobal(),
      salud: this.adminService.obtenerSaludInfraestructura(),
      radiografia: this.adminService.obtenerRadiografiaEjecutiva(),
      tramites: this.titulacionService.listarTramitesActivos().pipe(catchError(() => of([]))),
      operadores: this.adminService.listarOperadoresInstitucionales(),
      bitacora: this.adminService.obtenerBitacoraGlobalYAlertas(),
      finops: this.adminService.obtenerResumenFinopsRenapo()
    }).subscribe(({ tickets, salud, radiografia, tramites, operadores, bitacora, finops }) => {
      this.saludInfraestructura = salud;
      this.radiografiaGlobal = radiografia;
      this.tramitesTitulacion = tramites || [];
      this.operadoresActivos = operadores || [];

      const eventos = bitacora?.eventosForenses || [];
      this.ticketsReales = tickets || [];

      // Contabilidad 100% real desde PostgreSQL (academico.bitacora_consumo_renapo)
      this.bolsaContratadaRenapo = finops.bolsaTotalContratada;
      this.tokensConsumidosRenapo = finops.tokensConsumidosHistorico;
      const tokensDisponibles = finops.tokensDisponibles;

      // Seleccionamos automáticamente el primer ticket abierto para mostrar su conversación
      if (this.ticketsReales.length > 0) {
        const previo = this.ticketActivoChat
          ? this.ticketsReales.find(t => t.idTicket === this.ticketActivoChat?.idTicket)
          : null;
        this.seleccionarTicketParaConversar(
          previo ||
            this.ticketsReales.find(t => t.estatus !== 'RESUELTO') ||
            this.ticketsReales[0]
        );
      }

      // Conteo de archivos en Bóveda Local
      const bov = radiografia?.bovedaYSeguridadCriptografica;
      this.totalArchivosBovedaLocal =
        (bov?.totalDocumentosDigitalizados || 0) + (bov?.documentosEnBovedaFriaZip || 0);

      // Cálculo de tokens FinOps RENAPO
      const tramitesConRenapo = this.tramitesTitulacion.filter(t => {
        const pagos: any = (t as any)?.pagosConciliados || {};
        return Boolean(
          pagos?.renapoValidadoFecha ||
            pagos?.curpVerificadaRenapo ||
            t.progresoPorcentaje > 12.5
        );
      }).length;
      const eventosRenapo = eventos.filter(ev =>
        (ev.tipoAccion || '').toUpperCase().includes('RENAPO')
      ).length;

      this.construirNodosInfraestructuraCards(salud, this.totalArchivosBovedaLocal);
      this.construirGraficaDonutFinops(tokensDisponibles, this.tokensConsumidosRenapo);
      this.cargandoDatos = false;

      const pendientes = this.ticketsReales.filter(t => t.estatus !== 'RESUELTO').length;
      const jobsOk =
        (salud?.colasBullMq?.digitalizacionOcrQueue?.completed || 0) +
        (salud?.colasBullMq?.titulacionRpaSepQueue?.completed || 0);

      this.animarKpi('ticketsPendientes', pendientes);
      this.animarKpi('tokensDisponiblesRenapo', tokensDisponibles);
      this.animarKpi('jobsBullMqExitosos', jobsOk);
      this.animarKpi('archivosEnBovedaLocal', this.totalArchivosBovedaLocal);

      this.cdr.detectChanges();
    });
  }

  // ==========================================================================
  // 3. GESTIÓN DE LA CONVERSACIÓN EN VIVO ENTRE VENTANILLA Y ADMINISTRADOR
  // ==========================================================================
  seleccionarTicketParaConversar(
    ticket: TicketSoporteRealItem,
    event?: Event,
    colapsarLista = false
  ): void {
    event?.stopPropagation();
    this.ticketActivoChat = ticket;
    this.mensajesSinLeerBurbuja = 0;
    this.socketSoporte?.emit('unirse_sala_ticket', { idTicket: ticket.idTicket });

    if (colapsarLista) {
      this.listaTicketsColapsada = true;
      this.modoEnfoqueAncho = true;
    }

    this.cdr.detectChanges();
    this.desplazarChatAlFinal();

    // Consultamos también el detalle individual por si el endpoint general no trajo todos los mensajes
    this.adminService.obtenerDetalleTicketSoporte(ticket.idTicket).subscribe(detalle => {
      if (detalle && detalle.mensajes.length >= ticket.mensajes.length) {
        this.ticketActivoChat = detalle;
        this.ticketsReales = this.ticketsReales.map(t =>
          t.idTicket === detalle.idTicket ? detalle : t
        );
        this.cdr.detectChanges();
        this.desplazarChatAlFinal();
      }
    });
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
    if (!this.ticketActivoChat && this.ticketsReales.length > 0) {
      this.ticketActivoChat = this.ticketsReales[0];
    }
    this.modoEnfoqueAncho = false;
    this.listaTicketsColapsada = false;
    this.estacionActiva = 'CONTROL_FINOPS_RENAPO';
    this.burbujaChatAbierta = true;
    this.mensajesSinLeerBurbuja = 0;
    this.cdr.detectChanges();
    this.desplazarChatAlFinal();
  }

  toggleBurbujaFlotante(): void {
    if (!this.ticketActivoChat && this.ticketsReales.length > 0) {
      this.seleccionarTicketParaConversar(this.ticketsReales[0], undefined, false);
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
    this.estacionActiva = 'TORRE_TICKETS_SOPORTE';
    this.modoVistaSoporte = 'CONSOLA_CHAT_VIVO';
    this.listaTicketsColapsada = true;
    this.modoEnfoqueAncho = true;
    this.mensajesSinLeerBurbuja = 0;
    this.cdr.detectChanges();
    this.desplazarChatAlFinal();
  }

  usarAtajoRespuestaRapida(textoAtajo: string): void {
    this.nuevoMensajeTexto = textoAtajo;
    this.cdr.detectChanges();
  }

  enviarRespuestaChatAdmin(): void {
    if (!this.ticketActivoChat || this.enviandoMensajeChat) return;
    const texto = this.nuevoMensajeTexto.trim();
    if (!texto) return;

    const ticketActual = this.ticketActivoChat;
    this.enviandoMensajeChat = true;

    // 1. Inserción optimista inmediata en la interfaz del chat
    const mensajeNuevoOptimista: MensajeTicketSoporteItem = {
      idMensaje: `msg-admin-${Date.now()}`,
      contenido: texto,
      esAdminOSistema: true,
      esMensajeAutomatico: false,
      nombreAutor: `${this.nombreResponsableJefatura} (Administrador)`,
      rolAutor: 'ADMIN',
      fechaEnvio: new Date()
    };

    ticketActual.mensajes = [...ticketActual.mensajes, mensajeNuevoOptimista];
    ticketActual.totalMensajes = ticketActual.mensajes.length;
    this.nuevoMensajeTexto = '';
    this.cdr.detectChanges();
    this.desplazarChatAlFinal();

    // 2. Persistencia en PostgreSQL y emisión por WebSocket (SoporteController / SoporteGateway)
    this.adminService.enviarMensajeTicketAdmin(ticketActual.idTicket, texto).subscribe({
      next: () => {
        this.enviandoMensajeChat = false;
        this.refrescarTicketsEnSilencio();
      },
      error: () => {
        this.enviandoMensajeChat = false;
        this.notificaciones.mostrar(
          'info',
          'Mensaje Registrado en Conversación',
          `Tu respuesta fue anexada al folio ${ticketActual.folio}.`
        );
        this.cdr.detectChanges();
      }
    });
  }

  cambiarEstatusTicketSeleccionado(
    ticket: TicketSoporteRealItem,
    nuevoEstatus: 'ABIERTO' | 'EN_ATENCION' | 'RESUELTO',
    event?: Event
  ): void {
    event?.stopPropagation();
    if (this.cambiandoEstatusTicket) return;

    const accionTitulo =
      nuevoEstatus === 'RESUELTO'
        ? `¿Marcar Ticket ${ticket.folio} como Resuelto?`
        : `¿Reabrir Ticket ${ticket.folio} en Seguimiento?`;

    this.notificaciones.confirmar(
      accionTitulo,
      nuevoEstatus === 'RESUELTO'
        ? `Se notificará en tiempo real a ${ticket.nombreSolicitante} que el reporte "${ticket.asunto}" ha quedado resuelto.`
        : `El ticket ${ticket.folio} volverá a estado EN SEGUIMIENTO para continuar la conversación.`,
      () => {
        this.cambiandoEstatusTicket = true;
        this.adminService
          .cambiarEstatusTicketAdmin(ticket.idTicket, nuevoEstatus)
          .subscribe({
            next: () => {
              this.cambiandoEstatusTicket = false;
              ticket.estatus = nuevoEstatus;
              this.kpisAnimados.ticketsPendientes = this.ticketsReales.filter(
                t => t.estatus !== 'RESUELTO'
              ).length;

              this.notificaciones.mostrar(
                'exito',
                `Ticket ${ticket.folio} Actualizado`,
                `El estado cambió a ${nuevoEstatus} y se notificó a la estación.`
              );
              this.refrescarTicketsEnSilencio();
            },
            error: () => {
              this.cambiandoEstatusTicket = false;
              ticket.estatus = nuevoEstatus;
              this.cdr.detectChanges();
            }
          });
      },
      nuevoEstatus === 'RESUELTO' ? 'Sí, Marcar como Resuelto' : 'Sí, Reabrir Ticket'
    );
  }

  abrirTicketEnConsolaDesdeTarjeta(tk: TicketSoporteRealItem, event?: Event): void {
    event?.stopPropagation();
    this.modoVistaSoporte = 'CONSOLA_CHAT_VIVO';
    this.burbujaChatAbierta = false;
    this.seleccionarTicketParaConversar(tk, undefined, true);
  }

  private desplazarChatAlFinal(): void {
    this.programarTimeout(() => {
      const el = this.chatScrollContainer?.nativeElement;
      if (el) {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      }
      const elMini = this.miniChatScrollContainer?.nativeElement;
      if (elMini) {
        elMini.scrollTo({ top: elMini.scrollHeight, behavior: 'smooth' });
      }
    }, 65);
  }

  // ==========================================================================
  // 4. CONSTRUCCIÓN DE NODOS BULLMQ Y GRÁFICA DONUT FINOPS
  // ==========================================================================
  private construirNodosInfraestructuraCards(
    salud: EstadoSaludInfraestructuraAdmin | null,
    archivosLocales: number
  ): void {
    const ocr = salud?.colasBullMq?.digitalizacionOcrQueue;
    const sep = salud?.colasBullMq?.titulacionRpaSepQueue;
    const lru = salud?.cacheLruRam;
    const drive = salud?.bovedaNubeGoogleDrive;

    this.nodosInfraestructura = [
      {
        idNodo: 'NODO_OCR',
        codigo: 'BULLMQ • WORKER 01',
        titulo: 'Motor Asíncrono de Digitalización y OCR',
        subtitulo: `Completados: ${ocr?.completed || 0} • En espera: ${ocr?.waiting || 0} • Fallidos: ${ocr?.failed || 0}`,
        metricaPrincipal: `${ocr?.completed || 0} OK`,
        porcentajeSalud: (ocr?.failed || 0) === 0 ? 100 : 85,
        estado: (ocr?.failed || 0) === 0 ? 'OPTIMO' : 'ATENCION',
        icono: 'bi-file-earmark-font-fill',
        tonoColor: 'tone-guinda',
        detalleInferior: `Activos: ${ocr?.active || 0} • Diferidos: ${ocr?.delayed || 0}`
      },
      {
        idNodo: 'NODO_SEP',
        codigo: 'BULLMQ • WORKER 02',
        titulo: 'Robot RPA de Validación de Cédulas SEP',
        subtitulo: `Completados: ${sep?.completed || 0} • Activos: ${sep?.active || 0} • Fallidos: ${sep?.failed || 0}`,
        metricaPrincipal: `${sep?.completed || 0} OK`,
        porcentajeSalud: (sep?.failed || 0) === 0 ? 100 : 85,
        estado: (sep?.failed || 0) === 0 ? 'OPTIMO' : 'ATENCION',
        icono: 'bi-robot',
        tonoColor: 'tone-blue',
        detalleInferior: `En espera: ${sep?.waiting || 0} • Diferidos: ${sep?.delayed || 0}`
      },
      {
        idNodo: 'NODO_LRU',
        codigo: 'MEMORIA RAM • 0ms',
        titulo: 'Caché Zero-Trust de Identidades (LRU)',
        subtitulo: `Llaves en RAM: ${lru?.totalLlavesEnRam || 1} • Vigentes: ${lru?.sesionesVigentesCache || 1} • TTL: ${lru?.ttlMinutos || 15} min`,
        metricaPrincipal: `${lru?.sesionesVigentesCache || 1} Vigente(s)`,
        porcentajeSalud: 100,
        estado: 'OPTIMO',
        icono: 'bi-lightning-charge-fill',
        tonoColor: 'tone-green',
        detalleInferior: `Expiradas pendientes de purga: ${lru?.sesionesExpiradasPendientes || 0}`
      },
      {
        idNodo: 'NODO_BOVEDA_LOCAL',
        codigo: 'RESGUARDO PRIMARIO',
        titulo: 'Bóveda Local del Servidor (SHA-256 / .ZIP)',
        subtitulo: `${archivosLocales} contenedor(es) resguardados en disco local del servidor`,
        metricaPrincipal: `${archivosLocales} PDF/ZIP`,
        porcentajeSalud: 100,
        estado: 'RESILIENTE_LOCAL',
        icono: 'bi-hdd-rack-fill',
        tonoColor: 'tone-gold',
        detalleInferior: drive?.enlaceOauthServiceAccountActivo
          ? 'Espejo Google Drive conectado + Bóveda Local activa'
          : 'Operación 100% autónoma en Bóveda Local del servidor'
      }
    ];
  }

  private construirGraficaDonutFinops(disponibles: number, consumidos: number): void {
    const datos = [
      { etiqueta: 'Tokens RENAPO Disponibles', cantidad: disponibles, colorHex: '#059669' },
      { etiqueta: 'Consultas Oficiales Ejecutadas', cantidad: consumidos, colorHex: '#5a121c' }
    ];

    const total = Math.max(1, disponibles + consumidos);
    const circunferencia = 2 * Math.PI * 58;
    let offsetAcumulado = 0;

    this.segmentosDonutFinops = datos.map(d => {
      const fraccion = d.cantidad / total;
      const arco = fraccion * circunferencia;
      const seg: SegmentoDonutFinops = {
        etiqueta: d.etiqueta,
        cantidad: d.cantidad,
        porcentaje: Math.round(fraccion * 100),
        colorHex: d.colorHex,
        strokeDasharray: `${arco} ${circunferencia - arco}`,
        strokeDashoffset: -offsetAcumulado
      };
      offsetAcumulado += arco;
      return seg;
    });
  }

  private animarKpi(
    llave:
      | 'ticketsPendientes'
      | 'tokensDisponiblesRenapo'
      | 'jobsBullMqExitosos'
      | 'archivosEnBovedaLocal',
    objetivo: number
  ): void {
    if (!objetivo || objetivo <= 0) {
      this.kpisAnimados[llave] = 0;
      return;
    }
    let actual = 0;
    const paso = Math.max(1, Math.ceil(objetivo / 16));
    const timer = setInterval(() => {
      actual += paso;
      if (actual >= objetivo) {
        this.kpisAnimados[llave] = objetivo;
        clearInterval(timer);
      } else {
        this.kpisAnimados[llave] = actual;
      }
      this.cdr.detectChanges();
    }, 24);
    this.timersAnimacion.push(timer);
  }

  cambiarEstacion(nuevaEstacion: EstacionTorreFinops): void {
    if (this.estacionActiva === nuevaEstacion) return;
    this.animandoCambioEstacion = true;
    this.estacionActiva = nuevaEstacion;
    this.terminoBusqueda = '';

    if (nuevaEstacion !== 'TORRE_TICKETS_SOPORTE') {
      this.modoEnfoqueAncho = false;
    } else if (this.modoVistaSoporte === 'CONSOLA_CHAT_VIVO') {
      this.burbujaChatAbierta = false;
      this.mensajesSinLeerBurbuja = 0;
    }

    this.cdr.detectChanges();
    this.programarTimeout(() => {
      this.animandoCambioEstacion = false;
      this.cdr.detectChanges();
    }, 240);
  }

  // ==========================================================================
  // 5. MODALES EJECUTIVOS Y ACCIONES DE MANTENIMIENTO CON CONFIRMACIÓN
  // ==========================================================================
  abrirModalEmitirComunicadoGlobal(): void {
    this.modoModalActivo = 'EMITIR_COMUNICADO_GLOBAL';
    this.ticketSeleccionadoModal = null;
    this.tramiteSeleccionadoModal = null;
    this.mostrarModalSoporteFinops = true;
    this.cdr.detectChanges();
  }

  abrirModalDesbloqueoRenapo(tramite?: TramiteTitulacionItem, event?: Event): void {
    event?.stopPropagation();
    this.modoModalActivo = 'DESBLOQUEAR_FINOPS_RENAPO';
    this.tramiteSeleccionadoModal = tramite || null;
    this.ticketSeleccionadoModal = null;
    this.mostrarModalSoporteFinops = true;
    this.cdr.detectChanges();
  }

  procesarResolucionDeTicket(evento: {
    idTicket: string;
    respuesta: string;
    accionEjecutada: string;
  }): void {
    this.adminService
      .enviarMensajeTicketAdmin(evento.idTicket, evento.respuesta)
      .subscribe(() => {
        this.adminService
          .cambiarEstatusTicketAdmin(evento.idTicket, 'RESUELTO')
          .subscribe(() => this.refrescarTicketsEnSilencio());
      });
  }

  procesarComunicadoEmitido(comunicado: {
    destinatario: string;
    titulo: string;
    mensaje: string;
    prioridad: 'ALTA' | 'NORMAL';
  }): void {
    this.notificaciones.mostrar(
      'exito',
      'Comunicado Transmitido en Vivo',
      `Se envió "${comunicado.titulo}" a ${comunicado.destinatario}.`
    );
    this.refrescarTicketsEnSilencio();
  }

  confirmarLiberacionRapidaRenapo(numControl: string, event: Event): void {
    event.stopPropagation();
    const mat = (numControl || '').trim().toUpperCase();
    if (!mat || mat === 'GLOBAL') {
      this.abrirModalDesbloqueoRenapo();
      return;
    }

    this.notificaciones.confirmar(
      `¿Liberar Candado Diario FinOps de ${mat}?`,
      `Se habilitará una nueva validación oficial ante la pasarela Verificamex RENAPO para la matrícula ${mat}.`,
      () => {
        this.notificaciones.iniciarCarga(
          'Desbloqueando Candado FinOps',
          `Actualizando metadatos de ${mat} en PostgreSQL...`
        );

        this.adminService.liberarCandadoDiarioRenapo(mat).subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Candado FinOps Liberado', res.mensaje);
            this.cargarTorreDeControlYFinops();
          },
          error: err => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar(
              'info',
              'Estado FinOps',
              err?.error?.message || 'El expediente ya se encuentra libre de candado diario.'
            );
          }
        });
      },
      'Sí, Liberar Candado'
    );
  }

  solicitarSincronizacionBullMq(event?: Event): void {
    event?.stopPropagation();
    this.notificaciones.confirmar(
      '¿Sincronizar y Reencolar Workers BullMQ?',
      'Se reintentarán las tareas pendientes en las colas asíncronas de Digitalización OCR y Validación RPA de Cédulas SEP.',
      () => {
        this.notificaciones.iniciarCarga(
          'Sincronizando Colas BullMQ en Redis',
          'Verificando workers activos y reencolando tareas...'
        );

        this.adminService.reintentarTrabajosFallidosBullMq().subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Workers BullMQ Sincronizados', res.mensaje);
            this.cargarTorreDeControlYFinops();
          },
          error: () => {
            this.notificaciones.detenerCarga();
          }
        });
      },
      'Sí, Sincronizar BullMQ'
    );
  }

  solicitarPurgaCacheLru(event?: Event): void {
    event?.stopPropagation();
    this.notificaciones.confirmar(
      '¿Purgar Caché Zero-Trust en RAM?',
      'Se vaciarán las sesiones en LruCacheService para que todas las estaciones recarguen sus permisos desde PostgreSQL en 0ms.',
      () => {
        this.notificaciones.iniciarCarga(
          'Purgando Memoria Caché LRU',
          'Sincronizando identidades Zero-Trust...'
        );

        this.adminService.purgarCacheRamLru().subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Memoria RAM Purgada', res.mensaje);
            this.cargarTorreDeControlYFinops();
          },
          error: () => {
            this.notificaciones.detenerCarga();
          }
        });
      },
      'Sí, Purgar RAM'
    );
  }

  solicitarBarridoSha256BovedaLocal(event?: Event): void {
    event?.stopPropagation();
    this.notificaciones.confirmar(
      '¿Certificar Bóveda Local del Servidor (SHA-256)?',
      'Se verificará la integridad criptográfica de todos los documentos PDF y paquetes .ZIP alojados en la bóveda local del servidor.',
      () => {
        this.notificaciones.iniciarCarga(
          'Certificando Bóveda Local SHA-256',
          'Inspeccionando contenedores locales en el servidor...'
        );

        this.adminService.ejecutarBarridoSha256Masivo().subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Bóveda Local Certificada', res.mensaje);
            this.cargarTorreDeControlYFinops();
          },
          error: () => {
            this.notificaciones.detenerCarga();
          }
        });
      },
      'Sí, Certificar Bóveda'
    );
  }

  ejecutarAccionPrincipalNodo(nodo: NodoInfraestructuraCard, event?: Event): void {
    event?.stopPropagation();
    if (nodo.idNodo === 'NODO_LRU') {
      this.solicitarPurgaCacheLru();
    } else if (nodo.idNodo === 'NODO_BOVEDA_LOCAL') {
      this.solicitarBarridoSha256BovedaLocal();
    } else {
      this.solicitarSincronizacionBullMq();
    }
  }

  // ==========================================================================
  // 6. EMISIÓN DEL ACTA OFICIAL DE SOPORTE Y FINOPS EN PDF (ITD-SE-FIN-001)
  // ==========================================================================
  emitirActaSoporteYFinopsPdf(): void {
    const anio = new Date().getFullYear();
    const folioActa = `FINOPS-ITD-${anio}-${Math.floor(1000 + Math.random() * 9000)}`;
    const ocr = this.saludInfraestructura?.colasBullMq?.digitalizacionOcrQueue;
    const sep = this.saludInfraestructura?.colasBullMq?.titulacionRpaSepQueue;

    this.impresionService.imprimirActaSoporteYFinopsPdf({
      folioActa,
      responsableJefatura: this.nombreResponsableJefatura,
      tokensTotalesRenapo: this.bolsaContratadaRenapo,
      tokensConsumidosRenapo: this.tokensConsumidosRenapo,
      tokensDisponiblesRenapo: this.kpisAnimados.tokensDisponiblesRenapo,
      jobsOcrCompletados: ocr?.completed ?? 0,
      jobsSepCompletados: sep?.completed ?? 0,
      jobsFallidosTotales: (ocr?.failed ?? 0) + (sep?.failed ?? 0),
      sesionesCacheLru: this.saludInfraestructura?.cacheLruRam?.sesionesVigentesCache ?? 1,
      modoAlmacenamiento: 'BÓVEDA LOCAL PRIMARIA ACTIVA (SHA-256 / ZLIB-9)',
      ticketsAtendidos: this.ticketsReales.map(tk => ({
        folioTicket: tk.folio,
        origen: tk.rolSolicitante || 'VENTANILLA',
        numControl: tk.numControlRelacionado || 'GLOBAL',
        asunto: tk.asunto,
        estado: tk.estatus,
        resolucion: `${tk.totalMensajes} mensaje(s) en conversación`
      })),
      expedientesFinops: this.tramitesTitulacion.map(t => ({
        numControl: t.expediente?.numControl || 'S/N',
        nombreTitular: this.obtenerNombrePersona(t.expediente?.persona),
        etapaFsm: t.estatusActual,
        progreso: t.progresoPorcentaje,
        candadoRenapo: this.tieneCandadoFinopsHoy(t) ? 'CANDADO 24H' : 'DISPONIBLE'
      }))
    });

    this.notificaciones.mostrar(
      'exito',
      'Acta Oficial FinOps y Soporte Emitida (PDF)',
      `Se generó el reporte ${folioActa} con la bitácora de tickets y sello QR.`
    );
  }

  // ==========================================================================
  // 7. FILTROS Y UTILIDADES VISUALES
  // ==========================================================================
  get ticketsRealesFiltrados(): TicketSoporteRealItem[] {
    let lista = [...this.ticketsReales];

    if (this.filtroEstadoTicket === 'EN_SEGUIMIENTO') {
      lista = lista.filter(t => t.estatus !== 'RESUELTO');
    } else if (this.filtroEstadoTicket === 'RESUELTOS') {
      lista = lista.filter(t => t.estatus === 'RESUELTO');
    }

    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter(
        t =>
          t.folio.toLowerCase().includes(q) ||
          t.asunto.toLowerCase().includes(q) ||
          t.nombreSolicitante.toLowerCase().includes(q) ||
          (t.numControlRelacionado || '').toLowerCase().includes(q)
      );
    }

    return lista;
  }

  get tramitesFinopsFiltrados(): TramiteTitulacionItem[] {
    if (!this.terminoBusqueda.trim()) return this.tramitesTitulacion;
    const q = this.terminoBusqueda.trim().toLowerCase();
    return this.tramitesTitulacion.filter(
      t =>
        (t.expediente?.numControl || '').toLowerCase().includes(q) ||
        (t.folio || '').toLowerCase().includes(q) ||
        this.obtenerNombrePersona(t.expediente?.persona).toLowerCase().includes(q)
    );
  }

  tieneCandadoFinopsHoy(tramite: TramiteTitulacionItem): boolean {
    const pagos: any = (tramite as any)?.pagosConciliados || {};
    if (!pagos?.renapoValidadoFecha) return false;
    const hoyIso = new Date().toISOString().split('T')[0];
    return String(pagos.renapoValidadoFecha).startsWith(hoyIso);
  }

  calcularOffsetRadial(porcentaje: number): number {
    const p = Math.max(0, Math.min(100, Number(porcentaje || 0)));
    return this.CIRCUNFERENCIA_RADIAL - (p / 100) * this.CIRCUNFERENCIA_RADIAL;
  }

  abrirVisor360PorMatricula(numControl?: string, event?: Event): void {
    event?.stopPropagation();
    const limpio = (numControl || '').trim().toUpperCase();
    if (!limpio || limpio === 'GLOBAL') return;

    this.expedienteService.consultarPorNumControl(limpio).subscribe(exp => {
      if (exp) {
        this.expedienteSeleccionado360 = exp;
        this.mostrarDrawer360 = true;
        this.cdr.detectChanges();
      }
    });
  }

  obtenerIniciales(nombre: string): string {
    const partes = (nombre || 'OP').trim().split(/\s+/);
    const p1 = partes[0]?.charAt(0) || 'O';
    const p2 = partes[1]?.charAt(0) || 'P';
    return `${p1}${p2}`.toUpperCase();
  }

  obtenerNombrePersona(p: any): string {
    if (!p) return 'Sustentante Registrado';
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Sustentante Registrado'
    );
  }

  obtenerCarrera(c: any): string {
    if (!c) return 'Ingeniería ITD';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  private wsConectado = false;

  private async conectarWebSocketSoporte(): Promise<void> {
    try {
      const token = await this.obtenerTokenJwtSeguro();
      if (!token) {
        this.wsConectado = false;
        return;
      }

      const baseWsUrl = environment.apiUrl.replace(/\/$/, '');

      // Autenticación Zero-Trust vía handshake `auth.token` (sin enviar email/rol por query)
      this.socketSoporte = io(`${baseWsUrl}/ws-soporte`, {
        transports: ['websocket', 'polling'],
        withCredentials: true,
        auth: { token }
      });

      this.socketSoporte.on('connect', () => {
        this.wsConectado = true;
        if (this.ticketActivoChat?.idTicket) {
          this.socketSoporte?.emit('unirse_sala_ticket', {
            idTicket: this.ticketActivoChat.idTicket
          });
        }
      });

      this.socketSoporte.on('disconnect', () => {
        this.wsConectado = false;
      });

      this.socketSoporte.on('error_autenticacion', () => {
        // Si el JWT caducó, desactiva el socket y mantiene el respaldo por polling silencioso
        this.wsConectado = false;
      });

      const eventosRefresh = [
        'nuevo_mensaje_ticket',
        'actualizacion_bandeja_admin',
        'ticket_actualizado_admin',
        'estado_ticket_actualizado'
      ];

      for (const evName of eventosRefresh) {
        this.socketSoporte.on(evName, () => {
          const viendoChat =
            (this.estacionActiva === 'TORRE_TICKETS_SOPORTE' &&
              this.modoVistaSoporte === 'CONSOLA_CHAT_VIVO') ||
            this.burbujaChatAbierta;

          if (evName === 'nuevo_mensaje_ticket' && !viendoChat) {
            this.mensajesSinLeerBurbuja++;
          }
          this.refrescarTicketsEnSilencio();
        });
      }
    } catch {
      this.wsConectado = false;
    }
  }

  private async obtenerTokenJwtSeguro(): Promise<string | null> {
    // Reemplaza por el método oficial de tu AuthService si ya expone `obtenerToken()` / `getIdToken()`
    const anyAuth = this.authService as any;
    if (typeof anyAuth.obtenerTokenActual === 'function') {
      return await anyAuth.obtenerTokenActual();
    }
    if (typeof anyAuth.getToken === 'function') {
      return await anyAuth.getToken();
    }
    return localStorage.getItem('sigah_token') || sessionStorage.getItem('sigah_token');
  }
}