import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WsJwtGuard } from '../../AutenticacionActiva/GuardisActivos/WsJwt.guard.js';
import { SoporteGateway } from '../SoporteGateway.js';
import { validarOrigenCors } from '../../NucleoActivo/Seguridad/CorsPolitica.js';

class TestableWsJwtGuard extends WsJwtGuard {
  public mockVerify = vi.fn();

  protected override async verificarTokenFirebase(token: string) {
    return this.mockVerify(token);
  }
}

describe('Fase 3.1: Blindaje Perimetral (WsJwtGuard, Anti-IDOR WS y CORS)', () => {
  let guard: TestableWsJwtGuard;
  let gateway: SoporteGateway;

  const mockUsuarioRepo = {
    findOne: vi.fn(),
  };
  const mockDataSource = {
    getRepository: vi.fn(() => mockUsuarioRepo),
  };
  const mockTicketRepo = {
    findOne: vi.fn(),
  };

  const operadorVentanilla: any = {
    idUsuario: '11111111-1111-4111-8111-111111111111',
    uidFirebase: 'uid-ventanilla-01',
    email: 'francisco@itdurango.edu.mx',
    nombreCompleto: 'Francisco Ramiro Reyes Ibarra',
    rol: { nombre: 'VENTANILLA' },
  };

  const adminUsuario: any = {
    idUsuario: '22222222-2222-4222-8222-222222222222',
    uidFirebase: 'uid-admin-01',
    email: 'jefa@itdurango.edu.mx',
    nombreCompleto: 'Dra. Niltza Iracema González García',
    rol: { nombre: 'ADMINISTRADOR' },
  };

  const crearSocketMock = (overrides: any = {}) => ({
    id: 'sock-test-01',
    handshake: {
      auth: {},
      headers: {},
      query: {},
      ...(overrides.handshake || {}),
    },
    data: {},
    join: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
    ...overrides,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockDataSource.getRepository.mockReturnValue(mockUsuarioRepo);
    guard = new TestableWsJwtGuard(mockDataSource as any);
    gateway = new SoporteGateway(guard, mockTicketRepo as any);
  });

  it('1. Rechaza y desconecta de inmediato cualquier cliente sin JWT en el handshake', async () => {
    const client = crearSocketMock({
      handshake: {
        auth: {},
        headers: {},
        query: { rol: 'ADMIN', email: 'jefa@itdurango.edu.mx' }, // Intento de spoofing sin JWT
      },
    });

    await gateway.handleConnection(client as any);

    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith(
      'error_autenticacion',
      expect.objectContaining({ codigo: 'WS_UNAUTHORIZED' }),
    );
    expect(client.disconnect).toHaveBeenCalledWith(true);
  });

  it('2. Neutraliza spoofing de query.rol=ADMIN cuando el JWT real pertenece a VENTANILLA', async () => {
    guard.mockVerify.mockResolvedValue({
      uid: 'uid-ventanilla-01',
      email: 'francisco@itdurango.edu.mx',
    });
    mockUsuarioRepo.findOne.mockResolvedValue(operadorVentanilla);

    const client = crearSocketMock({
      handshake: {
        auth: { token: 'jwt_valido_ventanilla_de_mas_de_20_caracteres' },
        headers: {},
        query: { rol: 'ADMIN', email: 'jefa@itdurango.edu.mx' }, // Query manipulado
      },
    });

    await gateway.handleConnection(client as any);

    expect(client.disconnect).not.toHaveBeenCalled();
    expect(client.join).toHaveBeenCalledWith('usuario_francisco@itdurango.edu.mx');
    expect(client.join).not.toHaveBeenCalledWith('sala_administradores');
    expect(client.join).not.toHaveBeenCalledWith('usuario_jefa@itdurango.edu.mx');
  });

  it('3. Permite acceso a sala_administradores solo cuando el rol en PostgreSQL es ADMINISTRADOR', async () => {
    guard.mockVerify.mockResolvedValue({
      uid: 'uid-admin-01',
      email: 'jefa@itdurango.edu.mx',
    });
    mockUsuarioRepo.findOne.mockResolvedValue(adminUsuario);

    const client = crearSocketMock({
      handshake: {
        auth: { token: 'jwt_valido_admin_de_mas_de_20_caracteres_ok' },
        headers: {},
        query: {},
      },
    });

    await gateway.handleConnection(client as any);

    expect(client.join).toHaveBeenCalledWith('usuario_jefa@itdurango.edu.mx');
    expect(client.join).toHaveBeenCalledWith('sala_administradores');
  });

  it('4. Anti-IDOR: Bloquea a un operador de VENTANILLA que intente unirse al ticket de otro operador', async () => {
    const idTicketAjeno = '7b5fdd18-27af-45e2-b229-4a1a56b5678b';
    mockTicketRepo.findOne.mockResolvedValue({
      idTicket: idTicketAjeno,
      usuarioReporta: { idUsuario: '99999999-9999-4999-8999-999999999999' },
    });

    const client = crearSocketMock({
      data: { usuario: operadorVentanilla },
    });

    const res = await gateway.handleJoinTicketRoom(
      { idTicket: idTicketAjeno },
      client as any,
    );

    expect(res.status).toBe('forbidden');
    expect(client.join).not.toHaveBeenCalled();
  });

  it('5. Permite al dueño del ticket suscribirse a su propia sala ticket_<uuid>', async () => {
    const idTicketPropio = '7b5fdd18-27af-45e2-b229-4a1a56b5678b';
    mockTicketRepo.findOne.mockResolvedValue({
      idTicket: idTicketPropio,
      usuarioReporta: operadorVentanilla,
    });

    const client = crearSocketMock({
      data: { usuario: operadorVentanilla },
    });

    const res = await gateway.handleJoinTicketRoom(
      { idTicket: idTicketPropio },
      client as any,
    );

    expect(res).toEqual({
      status: 'joined',
      room: `ticket_${idTicketPropio}`,
    });
    expect(client.join).toHaveBeenCalledWith(`ticket_${idTicketPropio}`);
  });

  it('6. Política CORS acepta orígenes de lista blanca y bloquea orígenes externos maliciosos', () => {
    process.env.FRONTEND_PUBLIC_URL = 'http://localhost:4200';
    process.env.CORS_ORIGINS = 'https://sigah.itdurango.edu.mx';

    const cbPermitido = vi.fn();
    validarOrigenCors('https://sigah.itdurango.edu.mx', cbPermitido);
    expect(cbPermitido).toHaveBeenCalledWith(null, true);

    const cbBloqueado = vi.fn();
    validarOrigenCors('https://sitio-malicioso.evil', cbBloqueado);
    expect(cbBloqueado.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(cbBloqueado.mock.calls[0][1]).toBe(false);
  });
});