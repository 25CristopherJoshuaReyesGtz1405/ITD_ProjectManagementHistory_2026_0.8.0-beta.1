import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';

import {
  escaparHtml,
  construirPlantillaBienvenidaOperador,
  construirPlantillaKitIntegracionB2B,
} from '../Templates/PlantillasCorreoItd.js';
import { CorreoTransaccionalService } from '../CorreoTransaccionalService.js';
import { CorreoTransaccionalWorker } from '../CorreoTransaccionalWorker.js';

describe('CorreoTransaccional (Plantillas, Encolado BullMQ y Worker)', () => {
  const mockAdd = vi.fn();
  const mockQueue: any = { add: mockAdd };
  const mockConfig = {
    get: vi.fn((key: string) => {
      if (key === 'FRONTEND_PUBLIC_URL') return 'https://sigah.itdurango.edu.mx';
      if (key === 'BACKEND_PUBLIC_URL') return 'https://api.sigah.itdurango.edu.mx';
      return undefined;
    }),
  } as unknown as ConfigService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockAdd.mockResolvedValue({ id: 'job-mail-001' });
  });

  it('1. Sanitiza caracteres HTML maliciosos para evitar inyección en correos', () => {
    const seguro = escaparHtml('<script>alert("xss")</script>');
    expect(seguro).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('2. Genera plantilla de bienvenida IAM con credenciales y enlace seguro', () => {
    const tpl = construirPlantillaBienvenidaOperador({
      emailDestino: 'operador@itdurango.edu.mx',
      nombreCompleto: 'Lic. <María> Gómez',
      rolAsignado: 'VENTANILLA',
      departamento: 'Archivo Histórico',
      passwordTemporal: 'Itd.Sigah#4821',
      urlAccesoSistema: 'https://sigah.itdurango.edu.mx/iniciar-sesion',
    });

    expect(tpl.asunto).toContain('VENTANILLA');
    expect(tpl.html).toContain('&lt;María&gt;');
    expect(tpl.html).toContain('Itd.Sigah#4821');
    expect(tpl.html).toContain('https://sigah.itdurango.edu.mx/iniciar-sesion');
  });

  it('3. Genera plantilla de Kit B2B con header x-api-key y ejemplo cURL', () => {
    const tpl = construirPlantillaKitIntegracionB2B({
      emailDestino: 'ti@sep.gob.mx',
      nombreInstitucion: 'Dirección General de Profesiones',
      folioConvenio: 'CONV-ITD-2026-09',
      apiKeyPlana: 'sigah_b2b_key_demo_123456',
      cuotaDiaria: 2500,
      fechaVencimiento: '2027-12-31',
      urlBaseApi: 'https://api.sigah.itdurango.edu.mx',
      esRotacion: false,
    });

    expect(tpl.asunto).toContain('CONV-ITD-2026-09');
    expect(tpl.html).toContain('x-api-key');
    expect(tpl.html).toContain('sigah_b2b_key_demo_123456');
    expect(tpl.html).toContain('curl -X GET');
  });

  it('4. Encola el correo de bienvenida en BullMQ con 3 reintentos exponenciales', async () => {
    const service = new CorreoTransaccionalService(mockQueue, mockConfig);
    const res = await service.encolarCorreoBienvenidaOperador({
      emailDestino: 'VENTANILLA@ITDURANGO.EDU.MX',
      nombreCompleto: 'Francisco Reyes',
      rolAsignado: 'VENTANILLA',
      departamento: 'Ventanilla',
      passwordTemporal: 'Itd.Sigah#9912',
    });

    expect(res).toEqual({ encolado: true, jobId: 'job-mail-001' });
    expect(mockAdd).toHaveBeenCalledTimes(1);
    const [nombreJob, payload, opciones] = mockAdd.mock.calls[0];
    expect(nombreJob).toBe('BIENVENIDA_OPERADOR_IAM');
    expect(payload.destinatario).toBe('ventanilla@itdurango.edu.mx');
    expect(opciones.attempts).toBe(3);
    expect(opciones.backoff).toEqual({ type: 'exponential', delay: 3000 });
  });

  it('5. El Worker opera en modo SIMULADO_SIN_SMTP si no hay credenciales SMTP en .env', async () => {
    const worker = new CorreoTransaccionalWorker(mockConfig);
    worker.onModuleInit();

    const resultado = await worker.process({
      id: '99',
      data: {
        tipo: 'KIT_INTEGRACION_B2B',
        destinatario: 'enlace@dependencia.gob.mx',
        asunto: 'Kit B2B',
        html: '<p>OK</p>',
        textoPlano: 'OK',
        metadatosAuditoria: { folioConvenio: 'CONV-01' },
      },
    } as any);

    expect(resultado.enviado).toBe(true);
    expect(resultado.modo).toBe('SIMULADO_SIN_SMTP');
  });
});