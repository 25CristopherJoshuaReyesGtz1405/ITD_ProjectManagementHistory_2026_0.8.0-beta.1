import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { PanelSuperiorTitulacion } from '../../ModuloComponentes/panel-superior-titulacion/panel-superior-titulacion';
import { PanelLateralTitulacion } from '../../ModuloComponentes/panel-lateral-titulacion/panel-lateral-titulacion';

@Component({
  selector: 'app-panel-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, PanelSuperiorTitulacion, PanelLateralTitulacion],
  templateUrl: './panel-layout.html',
  styleUrl: './panel-layout.scss',
})
export class PanelLayout {
  isMobileMenuOpen: boolean = false;

  toggleMobileMenu(): void {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
  }
}
