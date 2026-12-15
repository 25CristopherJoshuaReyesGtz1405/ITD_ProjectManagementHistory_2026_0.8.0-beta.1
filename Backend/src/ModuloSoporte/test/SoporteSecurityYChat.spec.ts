import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { SoporteService } from '../SoporteService.js';

describe('ModuloSoporte: Seguridad Anti-IDOR, Cronología Real y Notificaciones', () => {
  let service: SoporteService;

  const mockTicketRepo = {
    findOne: vi.fn(),
    find: vi.fn(),
    save: vi.fn(async (t: any) => t),
    count: vi.fn(),
    exists: vi.fn(),
  };

  const mockMensajeRepo = {
    create: vi.fn((m: any) => ({ idMensaje: 'msg-1', fecha: new Date(), ...m })),
    save: vi.fn(async (m: any) => m),
  };

  const mockDataSource = {
    query: vi.fn().mockResolvedValue([]),
    getRepository: vi.fn().mockReturnValue({
      find: vi.fn().mockResolvedValue([]),
    }),
  };

  const mockGateway = {
    emitirNuevoMensaje: vi.fn(),
    emitirCambioEstadoTicket: vi.fn(),
  };

  const operadorFrancisco: any = {
    idUsuario: 'user-francisco',
    nombreCompleto: 'Francisco Ramiro Reyes Ibarra',
    email: 'francisco@itdurango.edu.mx',
    rol: { nombre: 'VENTANILLA' },
  };

  const otroOperador: any = {
    idUsuario: 'user-otro',
    nombreCompleto: 'Operador Ajeno',
    email: 'ajeno@itdurango.edu.mx',
    rol: { nombre: 'VENTANILLA' },
  };

  const adminUsuario: any = {
    idUsuario: 'user-admin',
    nombreCompleto: 'Cristopher Joshua Reyes Gutiérrez',
    email: 'admin@itdurango.edu.mx',
    rol: { nombre: 'ADMINISTRADOR' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SoporteService(
      mockTicketRepo as any,
      mockMensajeRepo as any,
      mockDataSource as any,
      mockGateway as any,
    );
  });

  it('1. Bloquea (IDOR) a un operador ajeno que intente escribir en el ticket de otro usuario', async () => {
    mockTicketRepo.findOne.mockResolvedValue({
      idTicket: 'tk-1',
      folio: 'SOP-2026-0109',
      estado: 'ABIERTO',
      usuarioReporta: operadorFrancisco,
    });

    await expect(
      service.agregarMensajeAlTicket('tk-1', 'Intento intrusivo', otroOperador),
    ).rejects.toThrow(ForbiddenException);
  });

  it('2. Al responder un OPERADOR, autor es OPERADOR y no se auto-envía alerta de campana', async () => {
    mockTicketRepo.findOne.mockResolvedValue({
      idTicket: 'tk-1',
      folio: 'SOP-2026-0109',
      estado: 'ABIERTO',
      usuarioReporta: operadorFrancisco,
    });

    const msg = await service.agregarMensajeAlTicket(
      'tk-1',
      'Sigo esperando liberación',
      operadorFrancisco,
    );

    expect(msg.autor).toBe('OPERADOR');
    expect(mockGateway.emitirNuevoMensaje).toHaveBeenCalledWith(
      'tk-1',
      expect.anything(),
      undefined,
    );
  });

  it('3. Al responder un ADMIN, cambia ABIERTO -> EN_ATENCION y notifica al email de usuarioReporta', async () => {
    const ticket = {
      idTicket: 'tk-1',
      folio: 'SOP-2026-0109',
      estado: 'ABIERTO',
      usuarioReporta: operadorFrancisco,
    };
    mockTicketRepo.findOne.mockResolvedValue(ticket);

    const msg = await service.agregarMensajeAlTicket(
      'tk-1',
      'Folio liberado en custodia.',
      adminUsuario,
    );

    expect(msg.autor).toBe('ADMIN_SISTEMA');
    expect(ticket.estado).toBe('EN_ATENCION');
    expect(mockGateway.emitirNuevoMensaje).toHaveBeenCalledWith(
      'tk-1',
      expect.anything(),
      'francisco@itdurango.edu.mx',
    );
  });

  it('4. Ordena los mensajes por la columna real `fecha` en orden cronológico ascendente', async () => {
    mockTicketRepo.find.mockResolvedValue([
      {
        idTicket: 'tk-1',
        folio: 'SOP-2026-0109',
        usuarioReporta: operadorFrancisco,
        mensajes: [
          { idMensaje: 'm2', texto: 'Segundo', fecha: '2026-11-20T12:40:00.000Z' },
          { idMensaje: 'm1', texto: 'Primero', fecha: '2026-11-20T12:05:00.000Z' },
        ],
      },
    ]);

    const res = await service.obtenerTodosLosTicketsAdmin();
    expect(res[0].mensajes[0].idMensaje).toBe('m1');
    expect(res[0].mensajes[1].idMensaje).toBe('m2');
  });
});