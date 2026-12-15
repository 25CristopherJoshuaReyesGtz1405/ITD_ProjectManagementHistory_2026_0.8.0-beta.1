import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { PanelTorreSoporteFinops } from './panel-torre-soporte-finops';
import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { DrawerExpedienteDetalle } from '../../../ModuloVentanilla/ModuloComponentes/drawer-expediente-detalle/drawer-expediente-detalle';
import { ModalResolucionSoporteFinopsAdmin } from '../../ModuloComponentes/modal-resolucion-soporte-finops-admin/modal-resolucion-soporte-finops-admin';

import { AdminGobernanzaService } from '../../../../ServiciosActivos/admin-gobernanza.service';
import { TitulacionFrontendService } from '../../../../ServiciosActivos/titulacion.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';

describe('PanelTorreSoporteFinops (Chat Vivo, Burbuja Messenger, FinOps RENAPO 24h y BullMQ)', () => {
  let fixture: ComponentFixture<PanelTorreSoporteFinops>;
  let component: PanelTorreSoporteFinops;

  let adminMock: Record<string, ReturnType<typeof vi.fn>>;
  let titulacionMock: { listarTramitesActivos: ReturnType<typeof vi.fn> };
  let expedienteMock: { consultarPorNumControl: ReturnType<typeof vi.fn> };
  let impresionMock: { imprimirActaSoporteYFinopsPdf: ReturnType<typeof vi.fn> };
  let notifMock: {
    mostrar: ReturnType<typeof vi.fn>;
    confirmar: ReturnType<typeof vi.fn>;
    iniciarCarga: ReturnType<typeof vi.fn>;
    detenerCarga: ReturnType<typeof vi.fn>;
  };

  const crearTicketsBase = () => [
    {
      idTicket: 'tk-1',
      folio: 'SOP-2026-0109',
      asunto: 'Liberar folio en custodia física',
      estatus: 'ABIERTO',
      prioridad: 'ALTA',
      nombreSolicitante: 'Francisco Morales',
      rolSolicitante: 'VENTANILLA',
      numControlRelacionado: '22040123',
      fechaCreacion: new Date().toISOString(),
      totalMensajes: 1,
      mensajes: [
        {
          idMensaje: 'm-1',
          contenido: 'Necesito liberar el folio PR-2026-0041',
          esAdminOSistema: false,
          esMensajeAutomatico: false,
          nombreAutor: 'Francisco Morales',
          rolAutor: 'VENTANILLA',
          fechaEnvio: new Date().toISOString(),
        },
      ],
    },
    {
      idTicket: 'tk-2',
      folio: 'SOP-2026-0110',
      asunto: 'Consulta RENAPO completada',
      estatus: 'RESUELTO',
      prioridad: 'NORMAL',
      nombreSolicitante: 'Laura Gómez',
      rolSolicitante: 'TITULACION',
      numControlRelacionado: '22040999',
      fechaCreacion: new Date().toISOString(),
      totalMensajes: 2,
      mensajes: [],
    },
  ];

  const hoyIso = new Date().toISOString().split('T')[0];

  const montarComponente = async (): Promise<void> => {
    await TestBed.configureTestingModule({
      imports: [PanelTorreSoporteFinops],
      providers: [
        { provide: AdminGobernanzaService, useValue: adminMock },
        { provide: TitulacionFrontendService, useValue: titulacionMock },
        { provide: ExpedienteService, useValue: expedienteMock },
        { provide: ImpresionService, useValue: impresionMock },
        {
          provide: AuthService,
          useValue: {
            usuarioActual: () => ({
              usuarioActual: { nombreCompleto: 'Cristopher Reyes' },
            }),
            obtenerTokenActual: () => null, // Evita abrir socket real en pruebas unitarias
          },
        },
        { provide: NotificacionesService, useValue: notifMock },
      ],
    })
      .overrideComponent(PanelTorreSoporteFinops, {
        remove: {
          imports: [
            TarjetaStadistic,
            DrawerExpedienteDetalle,
            ModalResolucionSoporteFinopsAdmin,
          ],
        },
        add: { schemas: [NO_ERRORS_SCHEMA] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PanelTorreSoporteFinops);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    HTMLElement.prototype.scrollTo = vi.fn();

    const tickets = crearTicketsBase();
    adminMock = {
      listarTicketsSoporteGlobal: vi.fn().mockReturnValue(of(tickets)),
      obtenerDetalleTicketSoporte: vi.fn().mockReturnValue(of(tickets[0])),
      obtenerSaludInfraestructura: vi.fn().mockReturnValue(
        of({
          colasBullMq: {
            digitalizacionOcrQueue: { completed: 12, waiting: 0, active: 0, delayed: 0, failed: 0 },
            titulacionRpaSepQueue: { completed: 5, waiting: 0, active: 0, delayed: 0, failed: 1 },
          },
          cacheLruRam: {
            totalLlavesEnRam: 4,
            sesionesVigentesCache: 3,
            ttlMinutos: 15,
            sesionesExpiradasPendientes: 1,
          },
          bovedaNubeGoogleDrive: { enlaceOauthServiceAccountActivo: false },
        }),
      ),
      obtenerRadiografiaEjecutiva: vi.fn().mockReturnValue(
        of({
          bovedaYSeguridadCriptografica: {
            totalDocumentosDigitalizados: 30,
            documentosEnBovedaFriaZip: 8,
          },
        }),
      ),
      listarOperadoresInstitucionales: vi.fn().mockReturnValue(of([])),
      obtenerBitacoraGlobalYAlertas: vi.fn().mockReturnValue(of({ eventosForenses: [] })),
      obtenerResumenFinopsRenapo: vi.fn().mockReturnValue(
        of({
          bolsaTotalContratada: 100,
          tokensConsumidosHistorico: 15,
          tokensDisponibles: 85,
        }),
      ),
      enviarMensajeTicketAdmin: vi.fn().mockReturnValue(of({ ok: true })),
      cambiarEstatusTicketAdmin: vi.fn().mockReturnValue(of({ ok: true })),
      liberarCandadoDiarioRenapo: vi.fn().mockReturnValue(of({ mensaje: 'Candado liberado' })),
      reintentarTrabajosFallidosBullMq: vi.fn().mockReturnValue(of({ mensaje: 'Reencolado OK' })),
      purgarCacheRamLru: vi.fn().mockReturnValue(of({ mensaje: 'RAM purgada' })),
      ejecutarBarridoSha256Masivo: vi.fn().mockReturnValue(of({ mensaje: 'Bóveda certificada' })),
    };

    titulacionMock = {
      listarTramitesActivos: vi.fn().mockReturnValue(
        of([
          {
            idTramite: 'tr-1',
            folio: 'TIT-2026-001',
            estatusActual: 'FASE_1',
            progresoPorcentaje: 25,
            expediente: { numControl: '22040123', persona: { nombre: 'Luis', primerApellido: 'Díaz' } },
            pagosConciliados: { renapoValidadoFecha: `${hoyIso}T09:15:00.000Z` },
          },
          {
            idTramite: 'tr-2',
            folio: 'TIT-2026-002',
            estatusActual: 'FASE_2',
            progresoPorcentaje: 50,
            expediente: { numControl: '22040999', persona: { nombre: 'Sofía', primerApellido: 'Ruiz' } },
            pagosConciliados: { renapoValidadoFecha: '2025-01-10T10:00:00.000Z' },
          },
        ]),
      ),
    };

    expedienteMock = { consultarPorNumControl: vi.fn().mockReturnValue(of(null)) };
    impresionMock = { imprimirActaSoporteYFinopsPdf: vi.fn() };
    notifMock = {
      mostrar: vi.fn(),
      confirmar: vi.fn(),
      iniciarCarga: vi.fn(),
      detenerCarga: vi.fn(),
    };
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('carga métricas reales FinOps (85/100), selecciona automáticamente el primer ticket abierto y marca nodo SEP en ATENCION por 1 job fallido', async () => {
    vi.useFakeTimers();
    await montarComponente();
    vi.advanceTimersByTime(600);

    expect(component.ticketActivoChat?.folio).toBe('SOP-2026-0109');
    expect(component.kpisAnimados.ticketsPendientes).toBe(1);
    expect(component.kpisAnimados.tokensDisponiblesRenapo).toBe(85);
    expect(component.kpisAnimados.archivosEnBovedaLocal).toBe(38);

    const nodoSep = component.nodosInfraestructura.find((n) => n.idNodo === 'NODO_SEP');
    expect(nodoSep?.estado).toBe('ATENCION');
    expect(nodoSep?.porcentajeSalud).toBe(85);
  });

  it('filtra tickets por estado (EN_SEGUIMIENTO / RESUELTOS) y por término de búsqueda de folio/operador', async () => {
    await montarComponente();

    component.filtroEstadoTicket = 'EN_SEGUIMIENTO';
    expect(component.ticketsRealesFiltrados.map((t) => t.folio)).toEqual(['SOP-2026-0109']);

    component.filtroEstadoTicket = 'RESUELTOS';
    expect(component.ticketsRealesFiltrados.map((t) => t.folio)).toEqual(['SOP-2026-0110']);

    component.filtroEstadoTicket = 'TODOS';
    component.terminoBusqueda = 'laura';
    expect(component.ticketsRealesFiltrados.map((t) => t.folio)).toEqual(['SOP-2026-0110']);
  });

  it('ignora mensajes en blanco en el chat, inserta optimista y resiste error de red sin bloquear el compositor', async () => {
    await montarComponente();
    const totalInicial = component.ticketActivoChat!.mensajes.length;

    // Espacios vacíos no deben disparar API ni agregar burbuja
    component.nuevoMensajeTexto = '     ';
    component.enviarRespuestaChatAdmin();
    expect(adminMock['enviarMensajeTicketAdmin']).not.toHaveBeenCalled();

    // Envío real con fallo del servidor -> muestra inserción optimista + toast info + desbloquea botón
    adminMock['enviarMensajeTicketAdmin'].mockReturnValueOnce(throwError(() => ({ status: 500 })));
    component.usarAtajoRespuestaRapida(component.respuestasRapidasAdmin[0]);
    component.enviarRespuestaChatAdmin();

    expect(component.ticketActivoChat!.mensajes.length).toBe(totalInicial + 1);
    expect(component.nuevoMensajeTexto).toBe('');
    expect(component.enviandoMensajeChat).toBe(false);
    expect(notifMock.mostrar).toHaveBeenCalledWith(
      'info',
      'Mensaje Registrado en Conversación',
      expect.stringContaining('SOP-2026-0109'),
    );
  });

  it('gestiona el ciclo completo de burbuja flotante estilo Messenger: acoplar, minimizar con Escape y re-expandir a pantalla ancha', async () => {
    await montarComponente();

    // En consola de chat viva la burbuja está oculta
    expect(component.mostrarBurbujaFlotante).toBe(false);

    // Acoplar a burbuja -> cambia a estación FinOps y abre mini-chat flotante
    component.acoplarChatABurbuja();
    expect(component.estacionActiva).toBe('CONTROL_FINOPS_RENAPO');
    expect(component.burbujaChatAbierta).toBe(true);
    expect(component.mostrarBurbujaFlotante).toBe(true);

    // Tecla Escape minimiza la burbuja sin destruir el ticket activo
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.burbujaChatAbierta).toBe(false);
    expect(component.mostrarBurbujaFlotante).toBe(true);

    // Expandir desde la burbuja -> vuelve a consola en modo pantalla ancha y lista contraída
    component.expandirBurbujaAPantallaCompleta();
    expect(component.estacionActiva).toBe('TORRE_TICKETS_SOPORTE');
    expect(component.modoVistaSoporte).toBe('CONSOLA_CHAT_VIVO');
    expect(component.listaTicketsColapsada).toBe(true);
    expect(component.modoEnfoqueAncho).toBe(true);
    expect(component.burbujaChatAbierta).toBe(false);
  });

  it('detecta con precisión el candado diario FinOps RENAPO (solo fecha de hoy) y abre modal si se solicita liberar GLOBAL', async () => {
    await montarComponente();

    expect(component.tieneCandadoFinopsHoy(component.tramitesTitulacion[0])).toBe(true);
    expect(component.tieneCandadoFinopsHoy(component.tramitesTitulacion[1])).toBe(false);

    // Si matrícula es GLOBAL o vacía, abre modal de selección en lugar de llamar directo a API
    const fakeEvent = { stopPropagation: vi.fn() } as unknown as Event;
    component.confirmarLiberacionRapidaRenapo('GLOBAL', fakeEvent);
    expect(component.mostrarModalSoporteFinops).toBe(true);
    expect(component.modoModalActivo).toBe('DESBLOQUEAR_FINOPS_RENAPO');
    expect(notifMock.confirmar).not.toHaveBeenCalled();

    // Con matrícula válida solicita confirmación previa
    component.confirmarLiberacionRapidaRenapo('22040123', fakeEvent);
    expect(notifMock.confirmar).toHaveBeenCalledWith(
      '¿Liberar Candado Diario FinOps de 22040123?',
      expect.any(String),
      expect.any(Function),
      'Sí, Liberar Candado',
    );
  });

  it('limita el cálculo radial entre 0% y 100% y genera el Acta Oficial FinOps en PDF con los datos reales', async () => {
    await montarComponente();

    expect(component.calcularOffsetRadial(0)).toBeCloseTo(232.5, 1);
    expect(component.calcularOffsetRadial(100)).toBeCloseTo(0, 1);
    expect(component.calcularOffsetRadial(150)).toBeCloseTo(0, 1);
    expect(component.calcularOffsetRadial(-25)).toBeCloseTo(232.5, 1);

    component.emitirActaSoporteYFinopsPdf();
    expect(impresionMock.imprimirActaSoporteYFinopsPdf).toHaveBeenCalledWith(
      expect.objectContaining({
        tokensTotalesRenapo: 100,
        tokensConsumidosRenapo: 15,
        jobsOcrCompletados: 12,
        jobsSepCompletados: 5,
        jobsFallidosTotales: 1,
      }),
    );
  });

  it('destruye limpiamente polling y timers sin fugas al salir de la Torre', async () => {
    vi.useFakeTimers();
    await montarComponente();

    expect(() => fixture.destroy()).not.toThrow();
    expect(() => vi.advanceTimersByTime(30_000)).not.toThrow();
  });
});