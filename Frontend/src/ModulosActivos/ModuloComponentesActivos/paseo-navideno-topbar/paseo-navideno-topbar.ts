import { Component, inject } from '@angular/core';
import { PreferenciasUxService } from '../../../ServiciosActivos/preferencias-ux.service';

@Component({
  selector: 'app-paseo-navideno-topbar',
  standalone: true,
  templateUrl: './paseo-navideno-topbar.html',
  styleUrl: './paseo-navideno-topbar.scss',
})
export class PaseoNavidenoTopbar {
  public uxPrefs = inject(PreferenciasUxService);
  public readonly rutaSpriteSanta = '/seasonal/santa-caminando.gif';
}