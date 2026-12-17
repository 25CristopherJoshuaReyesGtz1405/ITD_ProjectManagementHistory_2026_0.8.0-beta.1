import { Component, Input, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

import { ConectividadService } from '../../../ServiciosActivos/conectividad.service';
import { copiarTextoCompatibleHttp } from '../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

@Component({
  selector: 'app-indicador-conectividad-sigah',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './indicador-conectividad-sigah.html',
  styleUrl: './indicador-conectividad-sigah.scss',
})
export class IndicadorConectividadSigah {
  // Ajusta la ruta por defecto al nombre real de tu escudo en /assets si difiere
  @Input() logoUrl: string = 'public/favicon.ico';

  public readonly conectividad = inject(ConectividadService);
  private readonly router = inject(Router);

  public readonly copiado = signal<boolean>(false);
  public readonly logoCargado = signal<boolean>(true);

  alFallarLogo(): void {
    this.logoCargado.set(false);
  }

  reintentarConexion(): void {
    this.conectividad.verificarSaludServidor();
  }

  activarModoLocal(): void {
    this.conectividad.activarModoTrabajoLocal();
  }

  expandirPanelContingencia(): void {
    this.conectividad.salirModoTrabajoLocal();
  }

  async copiarDiagnostico(): Promise<void> {
    const inc = this.conectividad.ultimoIncidente();
    if (!inc) return;

    const texto = [
      `Código de Rastreo: ${inc.correlationId}`,
      `Operación: ${inc.metodo} ${inc.ruta} (HTTP ${inc.statusCode})`,
      `Fecha/Hora: ${inc.timestamp}`,
      `Detalle: ${inc.mensaje}`,
    ].join('\n');

    try {
      const copiado = await copiarTextoCompatibleHttp(texto); if (!copiado) return;
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2_200);
    } catch {
      // Silencioso si el navegador restringe portapapeles
    }
  }

  reportarASoporte(): void {
    const inc = this.conectividad.ultimoIncidente();
    if (!inc) return;

    sessionStorage.setItem(
      'sigah_borrador_incidente_soporte',
      JSON.stringify({
        asunto: `Incidente servidor (${inc.correlationId}) en ${inc.ruta}`,
        descripcion: `Se produjo un error HTTP ${inc.statusCode} al ejecutar ${inc.metodo} ${inc.ruta}.\nCódigo de rastreo: ${inc.correlationId}\nHora: ${inc.timestamp}\nMensaje: ${inc.mensaje}`,
        prioridad: 'ALTA',
        correlationId: inc.correlationId,
      })
    );

    this.conectividad.descartarIncidente();

    const rutaActual = this.router.url;
    if (rutaActual.startsWith('/titulacion')) {
      this.router.navigate(['/titulacion/soporte']);
    } else if (rutaActual.startsWith('/ventanilla')) {
      this.router.navigate(['/ventanilla/soporte']);
    }
  }
}