import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { ExpedienteService } from './expediente.service';

describe('ExpedienteService (Normalización UI, Búsqueda OCR, Auditoría SHA-256 e Ingesta)', () => {
  let service: ExpedienteService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ExpedienteService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('recorta espacios en buscarExpedientes(), omite filtros vacíos y normaliza objetos parciales de TypeORM', () => {
    let resultados: any[] = [];
    service.buscarExpedientes({ termino: '  22040123  ', id_carrera: 1 }).subscribe((r) => (resultados = r));

    const req = httpMock.expectOne((r) => r.url.endsWith('/api/v3/academico/expedientes/buscar'));
    expect(req.request.params.get('termino')).toBe('22040123');
    expect(req.request.params.get('id_carrera')).toBe('1');

    // Simula respuesta parcial cruda de TypeORM (.save() sin relaciones expandidas)
    req.flush({
      data: [
        {
          idExpediente: 'exp-1',
          numControl: '22040123',
          carrera: { idCarrera: 1 },
          nivelAcademico: { idNivel: 2 },
          estatus: { idEstatus: 1, nombre: 'ACTIVO EN ARCHIVO' },
          ubicacionFisica: { edificio: 'A', estante: 'E-2', caja: 'C-5', estadoConservacion: { nombre: 'REGULAR' } },
        },
      ],
    });

    expect(resultados.length).toBe(1);
    expect(resultados[0].folioDigital).toBe('FD-22040123');
    expect(resultados[0].estatus).toBe('ACTIVO');
    expect(resultados[0].ubicacion.estadoConservacion).toBe('REGULAR');
    expect(Array.isArray(resultados[0].archivos)).toBe(true);
  });

  it('consultarPorNumControl() prioriza coincidencia exacta case-insensitive y devuelve null si no hay resultados', () => {
    let encontrado: any = null;
    service.consultarPorNumControl('  c22040123 ').subscribe((r) => (encontrado = r));

    const req1 = httpMock.expectOne((r) => r.url.endsWith('/expedientes/buscar'));
    req1.flush({
      data: [
        { idExpediente: '1', numControl: '22040123' },
        { idExpediente: '2', numControl: 'C22040123' },
      ],
    });
    expect(encontrado?.idExpediente).toBe('2');

    let inexistente: any = 'pendiente';
    service.consultarPorNumControl('99999999').subscribe((r) => (inexistente = r));
    httpMock.expectOne((r) => r.url.endsWith('/expedientes/buscar')).flush({ data: [] });
    expect(inexistente).toBeNull();
  });

  it('normaliza y codifica caracteres especiales en auditoría SHA-256, búsqueda OCR y visor Blob', () => {
    // 1. Auditoría SHA-256 con payload alternativo (archivosAuditados)
    let reporte: any = null;
    service.auditarIntegridadCriptografica(' 22040123 ').subscribe((r) => (reporte = r));
    const reqAud = httpMock.expectOne((r) => r.url.endsWith('/22040123/auditoria-integridad'));
    reqAud.flush({
      data: {
        estadoGlobal: 'PELIGRO_CRITICO',
        archivosAuditados: [
          { id: 'a1', nombreArchivo: 'acta.pdf', veredicto: 'CORRUPTO_O_ALTERADO', hashSha256: 'abc123' },
        ],
      },
    });
    expect(reporte.veredictoGlobal).toBe('PELIGRO_CRITICO');
    expect(reporte.totalArchivosAuditados).toBe(1);
    expect(reporte.desglose[0].nombreOriginal).toBe('acta.pdf');

    // 2. Búsqueda OCR con caracteres especiales
    let ocr: any = null;
    service.buscarEnContenidoPDF('título & cédula').subscribe((r) => (ocr = r));
    const reqOcr = httpMock.expectOne((r) =>
      r.url.includes('/buscar/ocr?q=t%C3%ADtulo%20%26%20c%C3%A9dula'),
    );
    reqOcr.flush({ data: [{ alumno: 'Ana', documentoEncontrado: 'titulo.pdf', idArchivo: 'f1' }] });
    expect(ocr.coincidenciasEncontradas).toBe(1);

    // 3. Visor seguro solicita responseType='blob'
    let blobRecibido: Blob | null = null;
    service.obtenerPdfConMarcaDeAgua('22040123', 'id-pdf-1').subscribe((b) => (blobRecibido = b));
    const reqBlob = httpMock.expectOne((r) => r.url.endsWith('/22040123/documentos/id-pdf-1/visor-seguro'));
    expect(reqBlob.request.responseType).toBe('blob');
    reqBlob.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    expect(blobRecibido).toBeInstanceOf(Blob);
  });

  it('arma FormData correctamente en simularImportacionExcelDryRun() y resuelve carreras por clave/nombre con fallback', () => {
    const archivo = new File(['xlsx-bytes'], 'padron.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    service.simularImportacionExcelDryRun(archivo, 3).subscribe();
    const req = httpMock.expectOne((r) => r.url.endsWith('/api/v3/academico/ingesta/dry-run'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBe(true);
    expect((req.request.body as FormData).get('idCarreraFallback')).toBe('3');
    req.flush({ data: { tokenDryRun: 'tok-123', validos: 50 } });

    // resolverIdCarrera: número directo y fallback seguro ante carrera desconocida
    expect(service.resolverIdCarrera(4)).toBe(4);
    expect(service.resolverIdCarrera('CARRERA_INEXISTENTE')).toBe(1);
  });
});