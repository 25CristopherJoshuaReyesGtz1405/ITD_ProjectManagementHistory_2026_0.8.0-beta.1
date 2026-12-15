import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { PrestamoService } from './prestamo.service';

describe('PrestamoService (Contratos HTTP, No Repudio OTP y Cesión Urgente)', () => {
  let service: PrestamoService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PrestamoService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('envía POST /solicitar con el DTO exacto y propaga error 409 cuando el expediente ya está prestado', () => {
    let resultado: any = null;
    service
      .solicitarPrestamo({ idExpediente: 'exp-1', idMotivo: 2, observacionesSalida: 'Revisión acta' })
      .subscribe((res) => (resultado = res));

    const req = httpMock.expectOne((r) => r.url.endsWith('/api/v3/archivo-fisico/prestamos/solicitar'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      idExpediente: 'exp-1',
      idMotivo: 2,
      observacionesSalida: 'Revisión acta',
    });
    req.flush({ data: { folio: 'PR-2026-0050', otp: '482910', expira: '2026-12-15T18:00:00Z' } });
    expect(resultado.data.folio).toBe('PR-2026-0050');

    // Caso atípico: concurrencia / expediente ya en custodia (409 Conflict)
    let statusError = 0;
    service.solicitarPrestamo({ idExpediente: 'exp-1', idMotivo: 1 }).subscribe({
      error: (err) => (statusError = err.status),
    });
    const reqConflicto = httpMock.expectOne((r) => r.url.endsWith('/solicitar'));
    reqConflicto.flush({ message: 'Expediente ocupado' }, { status: 409, statusText: 'Conflict' });
    expect(statusError).toBe(409);
  });

  it('ejecuta entregar, regenerar-otp y devolver sobre sus rutas oficiales con payload íntegro', () => {
    service.entregarExpediente({ folio: 'PR-2026-0050', otp: '482910' }).subscribe();
    const reqEntregar = httpMock.expectOne((r) => r.url.endsWith('/prestamos/entregar'));
    expect(reqEntregar.request.body).toEqual({ folio: 'PR-2026-0050', otp: '482910' });
    reqEntregar.flush({ data: { estatus: 'EN_CUSTODIA' } });

    service.regenerarOtp({ folio: 'PR-2026-0050' }).subscribe();
    const reqRegen = httpMock.expectOne((r) => r.url.endsWith('/prestamos/regenerar-otp'));
    expect(reqRegen.request.body).toEqual({ folio: 'PR-2026-0050' });
    reqRegen.flush({ data: { folio: 'PR-2026-0050', nuevoOtp: '991122', expira: '2026-12-15T20:00:00Z' } });

    service
      .devolverExpediente({
        folio: 'PR-2026-0050',
        idEstadoConservacionRetorno: 2,
        observacionesRetorno: 'Carpeta con esquina doblada',
      })
      .subscribe();
    const reqDev = httpMock.expectOne((r) => r.url.endsWith('/prestamos/devolver'));
    expect(reqDev.request.body.idEstadoConservacionRetorno).toBe(2);
    reqDev.flush({ data: { estatus: 'DEVUELTO' } });
  });

  it('devuelve arreglos vacíos seguros si /mis-activos o /operadores-ventanilla responden data=null', () => {
    let activos: any[] = [];
    service.obtenerMisPrestamosActivos().subscribe((res) => (activos = res));
    httpMock.expectOne((r) => r.url.endsWith('/prestamos/mis-activos')).flush({ data: null });
    expect(activos).toEqual([]);

    let operadores: any[] = [];
    service.listarOperadoresVentanillaDestino().subscribe((res) => (operadores = res));
    httpMock.expectOne((r) => r.url.endsWith('/prestamos/operadores-ventanilla')).flush({});
    expect(operadores).toEqual([]);
  });

  it('envía POST /cesion-urgente-titulacion con datos completos de transferencia Titulación → Ventanilla', () => {
    let respuesta: any = null;
    const dto = {
      numControl: '22040123',
      folioTramiteTitulacion: 'TIT-2026-0012',
      idUsuarioVentanillaDestino: 'usr-vent-01',
      motivoUrgencia: 'Digitalización urgente de certificado',
    };

    service.cederExpedienteUrgenteAVentanilla(dto).subscribe((r) => (respuesta = r));
    const req = httpMock.expectOne((r) => r.url.endsWith('/prestamos/cesion-urgente-titulacion'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(dto);
    req.flush({ data: { folioPrestamoTemporal: 'PR-2026-0999', otpGenerado: '123456' } });

    expect(respuesta.data.folioPrestamoTemporal).toBe('PR-2026-0999');
  });
});