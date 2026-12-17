import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import {
  FePublicaService,
  ResultadoVerificacionQrPublica
} from '../../../ServiciosActivos/fe-publica.service';
import { copiarTextoCompatibleHttp } from '../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

type EstadoVerificacionUi =
  | 'INICIAL'
  | 'CARGANDO'
  | 'VIGENTE'
  | 'REVOCADO'
  | 'NO_VALIDO'
  | 'RATE_LIMIT'
  | 'ERROR_RED';

interface DetalleRevocacionUi {
  folio: string;
  codigoFormatoIso: string;
  tituloDocumento: string;
  fechaEmision: string;
  fechaRevocacion: string;
  motivoRevocacion: string;
  mensaje: string;
}

@Component({
  selector: 'app-verificacion-qr',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './panel-verificacion-qr.html',
  styleUrl: './panel-verificacion-qr.scss',
  providers: [DatePipe]
})
export class PanelVerificacionQr implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fePublicaService = inject(FePublicaService);

  readonly estado = signal<EstadoVerificacionUi>('INICIAL');
  readonly resultadoVigente = signal<ResultadoVerificacionQrPublica | null>(null);
  readonly detalleRevocado = signal<DetalleRevocacionUi | null>(null);
  readonly mensajeError = signal<string>('');
  readonly hashCopiado = signal<boolean>(false);

  // Inputs para consulta manual cuando alguien entra directo a /verificar
  folioInput = '';
  hashInput = '';

  readonly metadatosPublicosLista = computed(() => {
    const res = this.resultadoVigente();
    const resumen = res?.documento?.resumenPublico || {};
    return Object.entries(resumen).map(([clave, valor]) => ({
      etiqueta: this.formatearEtiquetaLegible(clave),
      valor: String(valor)
    }));
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      const folio = params.get('folio')?.trim() || '';
      const hash = params.get('hash')?.trim() || '';

      if (folio && hash) {
        this.folioInput = folio;
        this.hashInput = hash;
        this.ejecutarVerificacion(folio, hash);
      } else {
        this.estado.set('INICIAL');
      }
    });
  }

  consultarManual(): void {
    const f = this.folioInput.trim().toUpperCase();
    const h = this.hashInput.trim().toUpperCase();
    if (!f || !h) return;

    this.router.navigate(['/verificar', f, h]);
  }

  ejecutarVerificacion(folio: string, hash: string): void {
    this.estado.set('CARGANDO');
    this.resultadoVigente.set(null);
    this.detalleRevocado.set(null);
    this.mensajeError.set('');

    this.fePublicaService.verificarDocumentoPorQr(folio, hash).subscribe({
      next: res => {
        this.resultadoVigente.set(res);
        this.estado.set('VIGENTE');
      },
      error: (err: HttpErrorResponse) => {
        const body = err.error || {};

        if (err.status === 409 && body?.codigo === 'DOCUMENTO_REVOCADO') {
          this.detalleRevocado.set({
            folio: body.folio || folio,
            codigoFormatoIso: body.codigoFormatoIso || 'SIGAH-ITD',
            tituloDocumento: body.tituloDocumento || 'Documento Oficial ITD',
            fechaEmision: body.fechaEmision,
            fechaRevocacion: body.fechaRevocacion,
            motivoRevocacion:
              body.motivoRevocacion || 'Revocado por autoridad de Servicios Escolares.',
            mensaje: body.mensaje
          });
          this.estado.set('REVOCADO');
          return;
        }

        if (err.status === 404) {
          this.mensajeError.set(
            body?.mensaje ||
              'El folio o sello criptográfico no coincide con ningún registro oficial emitido por el ITD.'
          );
          this.estado.set('NO_VALIDO');
          return;
        }

        if (err.status === 429) {
          this.mensajeError.set(
            body?.mensaje ||
              'Demasiadas consultas en poco tiempo. Espera un minuto antes de verificar otro documento.'
          );
          this.estado.set('RATE_LIMIT');
          return;
        }

        this.mensajeError.set(
          'No fue posible establecer conexión con el servidor de Fe Pública del ITD. Intenta nuevamente.'
        );
        this.estado.set('ERROR_RED');
      }
    });
  }

  copiarSello(): void {
    const hash = this.resultadoVigente()?.documento?.selloCriptograficoSha256;
    if (!hash) return;
    void copiarTextoCompatibleHttp(hash);
    this.hashCopiado.set(true);
    setTimeout(() => this.hashCopiado.set(false), 2500);
  }

  nuevaConsulta(): void {
    this.folioInput = '';
    this.hashInput = '';
    this.resultadoVigente.set(null);
    this.detalleRevocado.set(null);
    this.estado.set('INICIAL');
    this.router.navigate(['/verificar']);
  }

  private formatearEtiquetaLegible(clave: string): string {
    return clave
      .replace(/([A-Z])/g, ' $1')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\w/, c => c.toUpperCase());
  }
}