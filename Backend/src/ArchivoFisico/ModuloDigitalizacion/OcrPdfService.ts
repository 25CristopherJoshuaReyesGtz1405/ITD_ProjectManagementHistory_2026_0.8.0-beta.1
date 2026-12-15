import { Injectable, Logger } from '@nestjs/common';
import * as zlib from 'zlib';

export type MetodoOcrDetectado =
  | 'CAPA_TEXTO_PDF'
  | 'EXTRACTOR_STREAM_PDF'
  | 'OCR_OPTICO_TESSERACT'
  | 'SOLO_IMAGEN_SIN_MOTOR_OCR';

export interface ResultadoOcrPdfDTO {
  paginasLeidas: number;
  caracteresExtraidos: number;
  palabrasDetectadas: number;
  metodoUsado: MetodoOcrDetectado;
  requiereOcrOptico: boolean;
  diagnosticoOcr: string;
  textoExtraido: string;
  vistaPrevia: string;
  matriculasDetectadas: string[];
  curpsDetectadas: string[];
  tipoDocumentoSugerido: {
    idTipoArchivo: number;
    nombre: string;
    confianza: 'ALTA' | 'MEDIA' | 'BAJA';
    origen: 'TEXTO_OCR' | 'NOMBRE_ARCHIVO';
  } | null;
}

@Injectable()
export class OcrPdfService {
  private readonly logger = new Logger(OcrPdfService.name);
  private readonly MAX_CARACTERES_PREVIEW = 15000;
  private readonly MAX_PAGINAS_OCR_OPTICO = 4;

  async analizarBufferPdf(
    buffer: Buffer,
    nombreArchivo: string = '',
  ): Promise<ResultadoOcrPdfDTO> {
    let textoFinal = '';
    let paginasLeidas = this.contarPaginasHeuristico(buffer);
    let metodoUsado: MetodoOcrDetectado = 'CAPA_TEXTO_PDF';
    let requiereOcrOptico = false;
    let diagnosticoOcr = '';

    // ------------------------------------------------------------------
    // CAPA 1A: Adaptador Universal pdf-parse (soporta v1.1.1 ESM y v2.x)
    // ------------------------------------------------------------------
    const capa1a = await this.extraerTextoConPdfParseUniversal(buffer);
    if (capa1a.paginas > 0) {
      paginasLeidas = capa1a.paginas;
    }
    if (capa1a.texto.length >= 20) {
      textoFinal = capa1a.texto;
      metodoUsado = 'CAPA_TEXTO_PDF';
      diagnosticoOcr = `Texto extraído directamente de la capa PDF (${capa1a.motor}).`;
    }

    // ------------------------------------------------------------------
    // CAPA 1B: Extractor nativo de streams PDF con zlib (cero dependencias)
    // ------------------------------------------------------------------
    if (textoFinal.length < 20) {
      const textoStreams = this.extraerTextoStreamsPdfNativo(buffer);
      if (textoStreams.length > textoFinal.length) {
        textoFinal = textoStreams;
        metodoUsado = 'EXTRACTOR_STREAM_PDF';
        diagnosticoOcr = 'Texto extraído desde los flujos internos del PDF.';
      }
    }

    // ------------------------------------------------------------------
    // CAPA 2: OCR Óptico con Tesseract.js (JPEG + PNG + FlateDecode XObject)
    // ------------------------------------------------------------------
    if (textoFinal.length < 30) {
      const ocrOptico = await this.ejecutarOcrOpticoSobreImagenesPdf(buffer);
      if (ocrOptico.texto.length > textoFinal.length) {
        textoFinal = ocrOptico.texto;
        metodoUsado = 'OCR_OPTICO_TESSERACT';
        if (ocrOptico.imagenesLeidas > paginasLeidas) {
          paginasLeidas = ocrOptico.imagenesLeidas;
        }
        diagnosticoOcr = `OCR óptico Tesseract (spa) completado sobre ${ocrOptico.imagenesLeidas} imagen(es) del PDF.`;
      } else {
        metodoUsado = 'SOLO_IMAGEN_SIN_MOTOR_OCR';
        requiereOcrOptico = true;
        diagnosticoOcr = ocrOptico.motivo;
      }
    }

    const textoAcotado = textoFinal.slice(0, this.MAX_CARACTERES_PREVIEW);
    const palabrasDetectadas = textoFinal
      ? textoFinal.split(/\s+/).filter((p) => p.length > 0).length
      : 0;

    return {
      paginasLeidas: Math.max(1, paginasLeidas),
      caracteresExtraidos: textoFinal.length,
      palabrasDetectadas,
      metodoUsado,
      requiereOcrOptico,
      diagnosticoOcr,
      textoExtraido: textoAcotado,
      vistaPrevia:
        textoFinal.length > 260 ? `${textoFinal.slice(0, 260)}...` : textoFinal,
      matriculasDetectadas: this.detectarMatriculasItd(textoFinal, nombreArchivo),
      curpsDetectadas: this.detectarCurps(textoFinal, nombreArchivo),
      tipoDocumentoSugerido: this.inferirTipoDocumento(textoFinal, nombreArchivo),
    };
  }

  private limpiarTexto(crudo: string): string {
    return String(crudo || '')
      .replace(/\u0000/g, '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private contarPaginasHeuristico(buffer: Buffer): number {
    const raw = buffer.toString('latin1');
    const matches = raw.match(/\/Type\s*\/Page\b/g);
    return matches && matches.length > 0 ? matches.length : 1;
  }

  /**
   * Soporta simultáneamente:
   * - pdf-parse v1.1.1 (evitando el bug ENOENT de index.js en ESM mediante /lib/pdf-parse.js)
   * - pdf-parse v2.x (clase PDFParse con getText())
   */
  private async extraerTextoConPdfParseUniversal(
    buffer: Buffer,
  ): Promise<{ texto: string; paginas: number; motor: string }> {
    const rutasCandidatas = ['pdf-parse/lib/pdf-parse.js', 'pdf-parse'];

    for (const ruta of rutasCandidatas) {
      try {
        const mod: any = await import(ruta);

        // pdf-parse v2.x (API de clase)
        const ClaseV2 = mod?.PDFParse ?? mod?.default?.PDFParse;
        if (typeof ClaseV2 === 'function') {
          const parser = new ClaseV2({ data: new Uint8Array(buffer) });
          try {
            const res = await parser.getText();
            const texto = this.limpiarTexto(res?.text || '');
            const paginas = Number(res?.total || res?.pages?.length || 1);
            if (texto.length > 0) {
              return { texto, paginas, motor: 'pdf-parse v2' };
            }
          } finally {
            if (typeof parser.destroy === 'function') {
              await parser.destroy().catch(() => undefined);
            }
          }
        }

        // pdf-parse v1.x (API de función)
        const fnV1 =
          typeof mod === 'function'
            ? mod
            : typeof mod?.default === 'function'
              ? mod.default
              : typeof mod?.default?.default === 'function'
                ? mod.default.default
                : null;

        if (fnV1) {
          const pdfData = await fnV1(buffer);
          const texto = this.limpiarTexto(pdfData?.text || '');
          const paginas = Number(pdfData?.numpages || 1);
          return { texto, paginas, motor: `pdf-parse v1 (${ruta})` };
        }
      } catch (err) {
        this.logger.warn(
          `[OCR Capa 1A] Intento fallido con "${ruta}": ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return { texto: '', paginas: 0, motor: 'ninguno' };
  }

  /**
   * Fallback sin dependencias: descomprime streams FlateDecode con zlib
   * y extrae cadenas literales dentro de operadores BT ... ET (Tj / TJ).
   */
  private extraerTextoStreamsPdfNativo(buffer: Buffer): string {
    const fragmentos: string[] = [];
    const tokenStream = Buffer.from('stream');
    const tokenEnd = Buffer.from('endstream');
    let pos = 0;

    while (pos < buffer.length) {
      const idxStream = buffer.indexOf(tokenStream, pos);
      if (idxStream === -1) break;

      let inicioDatos = idxStream + tokenStream.length;
      if (buffer[inicioDatos] === 0x0d && buffer[inicioDatos + 1] === 0x0a) {
        inicioDatos += 2;
      } else if (buffer[inicioDatos] === 0x0a || buffer[inicioDatos] === 0x0d) {
        inicioDatos += 1;
      }

      const idxEnd = buffer.indexOf(tokenEnd, inicioDatos);
      if (idxEnd === -1) break;

      const bloque = buffer.subarray(inicioDatos, idxEnd);
      pos = idxEnd + tokenEnd.length;

      let contenido = '';
      try {
        contenido = zlib.inflateSync(bloque).toString('latin1');
      } catch {
        contenido = bloque.toString('latin1');
      }

      if (!contenido.includes('BT') || !contenido.includes('ET')) continue;

      const bloquesTexto = contenido.match(/BT[\s\S]*?ET/g) || [];
      for (const bt of bloquesTexto) {
        const cadenas = bt.match(/\((?:\\.|[^\\()])*\)/g) || [];
        for (const cad of cadenas) {
          const limpia = cad
            .slice(1, -1)
            .replace(/\\\(/g, '(')
            .replace(/\\\)/g, ')')
            .replace(/\\\\/g, '\\')
            .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
          if (limpia.trim()) fragmentos.push(limpia);
        }
      }
    }

    return this.limpiarTexto(fragmentos.join(' '));
  }

  /**
   * Extrae imágenes embebidas (JPEG, PNG o XObject FlateDecode) y corre Tesseract.js en español.
   */
  private async ejecutarOcrOpticoSobreImagenesPdf(
    pdfBuffer: Buffer,
  ): Promise<{ texto: string; imagenesLeidas: number; motivo: string }> {
    const imagenes = [
      ...this.extraerImagenesJpegEmbebidas(pdfBuffer, this.MAX_PAGINAS_OCR_OPTICO),
      ...this.extraerImagenesPngEmbebidas(pdfBuffer, this.MAX_PAGINAS_OCR_OPTICO),
      ...this.extraerImagenesFlatePdfComoPng(pdfBuffer, this.MAX_PAGINAS_OCR_OPTICO),
    ].slice(0, this.MAX_PAGINAS_OCR_OPTICO);

    if (imagenes.length === 0) {
      return {
        texto: '',
        imagenesLeidas: 0,
        motivo:
          'El PDF no contiene capa de texto seleccionable ni imágenes raster JPEG/PNG/FlateDecode extraíbles.',
      };
    }

    try {
      const nombrePaquete = 'tesseract.js';
      const tesseract: any = await import(nombrePaquete);
      const createWorker = tesseract.createWorker ?? tesseract.default?.createWorker;
      if (typeof createWorker !== 'function') {
        return {
          texto: '',
          imagenesLeidas: 0,
          motivo:
            'PDF escaneado detectado, pero tesseract.js no expuso createWorker en el backend.',
        };
      }

      const worker = await createWorker('spa');
      const fragmentos: string[] = [];
      try {
        for (const imgBuf of imagenes) {
          const { data } = await worker.recognize(imgBuf);
          const limpio = this.limpiarTexto(data?.text || '');
          if (limpio) fragmentos.push(limpio);
        }
      } finally {
        await worker.terminate();
      }

      const textoTotal = this.limpiarTexto(fragmentos.join(' '));
      return {
        texto: textoTotal,
        imagenesLeidas: imagenes.length,
        motivo:
          textoTotal.length > 0
            ? 'OCR óptico exitoso.'
            : 'Tesseract analizó la imagen escaneada pero no distinguió texto legible (verifica nitidez/resolución).',
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`[OCR Capa 2] Tesseract.js no disponible: ${msg}`);
      return {
        texto: '',
        imagenesLeidas: 0,
        motivo:
          'PDF detectado como imagen escaneada (0 caracteres nativos). Instala "npm install tesseract.js" en Backend para activar el OCR óptico.',
      };
    }
  }

  private extraerImagenesJpegEmbebidas(buffer: Buffer, limite: number): Buffer[] {
    const resultados: Buffer[] = [];
    let offset = 0;

    while (offset < buffer.length - 4 && resultados.length < limite) {
      const inicio = buffer.indexOf(Buffer.from([0xff, 0xd8, 0xff]), offset);
      if (inicio === -1) break;
      const fin = buffer.indexOf(Buffer.from([0xff, 0xd9]), inicio + 3);
      if (fin === -1) break;

      const segmento = buffer.subarray(inicio, fin + 2);
      if (segmento.length >= 2048) {
        resultados.push(Buffer.from(segmento));
      }
      offset = fin + 2;
    }

    return resultados;
  }

  private extraerImagenesPngEmbebidas(buffer: Buffer, limite: number): Buffer[] {
    const resultados: Buffer[] = [];
    const firmaPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const finPng = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
    let offset = 0;

    while (offset < buffer.length - 16 && resultados.length < limite) {
      const inicio = buffer.indexOf(firmaPng, offset);
      if (inicio === -1) break;
      const fin = buffer.indexOf(finPng, inicio + 8);
      if (fin === -1) break;

      const segmento = buffer.subarray(inicio, fin + finPng.length);
      if (segmento.length >= 2048) {
        resultados.push(Buffer.from(segmento));
      }
      offset = fin + finPng.length;
    }

    return resultados;
  }

  /**
   * Reconstruye a PNG las imágenes raster /Subtype /Image + /Filter /FlateDecode
   * (muy frecuentes en PDFs escaneados de Windows/Epson/HP y actas digitalizadas).
   */
  private extraerImagenesFlatePdfComoPng(buffer: Buffer, limite: number): Buffer[] {
    const resultados: Buffer[] = [];
    const tokenStream = Buffer.from('stream');
    const tokenEnd = Buffer.from('endstream');
    let pos = 0;

    while (pos < buffer.length && resultados.length < limite) {
      const idxStream = buffer.indexOf(tokenStream, pos);
      if (idxStream === -1) break;

      const cabecera = buffer
        .subarray(Math.max(0, idxStream - 450), idxStream)
        .toString('latin1');

      let inicioDatos = idxStream + tokenStream.length;
      if (buffer[inicioDatos] === 0x0d && buffer[inicioDatos + 1] === 0x0a) {
        inicioDatos += 2;
      } else if (buffer[inicioDatos] === 0x0a || buffer[inicioDatos] === 0x0d) {
        inicioDatos += 1;
      }

      const idxEnd = buffer.indexOf(tokenEnd, inicioDatos);
      if (idxEnd === -1) break;
      pos = idxEnd + tokenEnd.length;

      if (!cabecera.includes('/Image') || !cabecera.includes('/FlateDecode')) continue;

      const mW = cabecera.match(/\/Width\s+(\d+)/);
      const mH = cabecera.match(/\/Height\s+(\d+)/);
      const mBpc = cabecera.match(/\/BitsPerComponent\s+(\d+)/);
      if (!mW || !mH) continue;

      const width = Number(mW[1]);
      const height = Number(mH[1]);
      const bpc = mBpc ? Number(mBpc[1]) : 8;
      if (bpc !== 8 || width < 100 || height < 100 || width * height > 12_000_000) continue;

      const esGris = cabecera.includes('/DeviceGray');
      const esRgb = cabecera.includes('/DeviceRGB');
      if (!esGris && !esRgb) continue;

      try {
        const rawPixels = zlib.inflateSync(buffer.subarray(inicioDatos, idxEnd));
        const bpp = esGris ? 1 : 3;
        const esperado = width * height * bpp;
        if (rawPixels.length >= esperado) {
          resultados.push(this.codificarPngDesdeRaw(width, height, rawPixels, esGris ? 0 : 2));
        }
      } catch {
        continue;
      }
    }

    return resultados;
  }

  private codificarPngDesdeRaw(
    width: number,
    height: number,
    rawPixels: Buffer,
    colorType: 0 | 2,
  ): Buffer {
    const bpp = colorType === 0 ? 1 : 3;
    const stride = width * bpp;
    const scanlines = Buffer.alloc((stride + 1) * height);

    for (let y = 0; y < height; y++) {
      const dstOffset = y * (stride + 1);
      scanlines[dstOffset] = 0; // Filter type 0 (None)
      rawPixels.copy(scanlines, dstOffset + 1, y * stride, (y + 1) * stride);
    }

    const idatData = zlib.deflateSync(scanlines);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = colorType;

    const firma = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return Buffer.concat([
      firma,
      this.crearChunkPng('IHDR', ihdr),
      this.crearChunkPng('IDAT', idatData),
      this.crearChunkPng('IEND', Buffer.alloc(0)),
    ]);
  }

  private crearChunkPng(tipo: string, data: Buffer): Buffer {
    const tipoBuf = Buffer.from(tipo, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const cuerpo = Buffer.concat([tipoBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(this.calcularCrc32(cuerpo), 0);
    return Buffer.concat([lenBuf, cuerpo, crcBuf]);
  }

  private calcularCrc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  private detectarMatriculasItd(texto: string, nombreArchivo: string): string[] {
    const fuente = `${texto} ${nombreArchivo}`;
    const matches = fuente.match(/\b([A-Z]?\d{8})\b/gi) || [];
    const filtradas = matches
      .map((m) => m.toUpperCase())
      .filter((m) => {
        if (/^(19|20)\d{6}$/.test(m)) {
          const mes = Number(m.slice(4, 6));
          const dia = Number(m.slice(6, 8));
          if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) return false;
        }
        return true;
      });
    return Array.from(new Set(filtradas)).slice(0, 5);
  }

  private detectarCurps(texto: string, nombreArchivo: string): string[] {
    const fuente = `${texto} ${nombreArchivo}`;
    const regexCurp = /\b([A-Z]{4}\d{6}[HMX][A-Z]{5}[0-9A-Z]\d)\b/gi;
    const matches = fuente.match(regexCurp) || [];
    return Array.from(new Set(matches.map((c) => c.toUpperCase()))).slice(0, 3);
  }

  private inferirTipoDocumento(texto: string, nombreArchivo: string) {
    const normalizar = (s: string) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();

    const reglas: Array<{
      idTipoArchivo: number;
      nombre: string;
      palabrasClave: string[];
    }> = [
      {
        idTipoArchivo: 1,
        nombre: 'Acta de Nacimiento',
        palabrasClave: [
          'ACTA DE NACIMIENTO',
          'REGISTRO CIVIL',
          'OFICIALIA',
          'IDENTIFICADOR ELECTRONICO',
          'ESTADOS UNIDOS MEXICANOS',
          'ENTIDAD DE REGISTRO',
          'DATOS DE FILIACION',
          'ACTA_NACIMIENTO',
          'ACTA NACIMIENTO',
        ],
      },
      {
        idTipoArchivo: 2,
        nombre: 'Certificado de Bachillerato',
        palabrasClave: [
          'BACHILLERATO',
          'EDUCACION MEDIA SUPERIOR',
          'PREPARATORIA',
          'CBTIS',
          'COBAED',
          'CECYTED',
        ],
      },
      {
        idTipoArchivo: 3,
        nombre: 'Certificado de Licenciatura / Kardex',
        palabrasClave: [
          'KARDEX',
          'CERTIFICADO DE ESTUDIOS',
          'CREDITOS ACUMULADOS',
          'LICENCIATURA',
          'INGENIERIA',
        ],
      },
      {
        idTipoArchivo: 4,
        nombre: 'Título Profesional',
        palabrasClave: [
          'TITULO PROFESIONAL',
          'EXAMEN PROFESIONAL',
          'OTORGA EL TITULO',
          'ACTA DE TITULACION',
        ],
      },
      {
        idTipoArchivo: 5,
        nombre: 'Constancia de Servicio Social',
        palabrasClave: [
          'SERVICIO SOCIAL',
          'CONSTANCIA DE TERMINACION',
          '480 HORAS',
          '500 HORAS',
        ],
      },
    ];

    const evaluar = (contenido: string) => {
      const norm = normalizar(contenido);
      let mejor: { idTipoArchivo: number; nombre: string; puntaje: number } | null = null;
      for (const regla of reglas) {
        const puntaje = regla.palabrasClave.reduce(
          (acc, kw) => acc + (norm.includes(kw) ? 1 : 0),
          0,
        );
        if (puntaje > 0 && (!mejor || puntaje > mejor.puntaje)) {
          mejor = { idTipoArchivo: regla.idTipoArchivo, nombre: regla.nombre, puntaje };
        }
      }
      return mejor;
    };

    if (texto && texto.length >= 15) {
      const resTexto = evaluar(texto);
      if (resTexto) {
        return {
          idTipoArchivo: resTexto.idTipoArchivo,
          nombre: resTexto.nombre,
          confianza: resTexto.puntaje >= 2 ? ('ALTA' as const) : ('MEDIA' as const),
          origen: 'TEXTO_OCR' as const,
        };
      }
      return {
        idTipoArchivo: 6,
        nombre: 'Expediente Integral / Otro',
        confianza: 'BAJA' as const,
        origen: 'TEXTO_OCR' as const,
      };
    }

    // Respaldo suave por nombre de archivo si el PDF aún no arrojó texto
    const resNombre = evaluar(nombreArchivo.replace(/[_-]+/g, ' '));
    if (resNombre) {
      return {
        idTipoArchivo: resNombre.idTipoArchivo,
        nombre: resNombre.nombre,
        confianza: 'BAJA' as const,
        origen: 'NOMBRE_ARCHIVO' as const,
      };
    }

    return null;
  }
}