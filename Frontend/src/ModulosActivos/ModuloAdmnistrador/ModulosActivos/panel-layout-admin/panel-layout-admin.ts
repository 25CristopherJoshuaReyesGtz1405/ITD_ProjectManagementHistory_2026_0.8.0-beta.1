import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';

import { PanelSuperiorAdministrador } from '../../ModuloComponentes/panel-superior-administrador/panel-superior-administrador';
import { PanelLateralAdministrador } from '../../ModuloComponentes/panel-lateral-administrador/panel-lateral-administrador';

@Component({
  selector: 'app-panel-layout-Administrador',
  standalone: true,
  imports: [CommonModule, RouterOutlet, PanelSuperiorAdministrador, PanelLateralAdministrador],
  templateUrl: './panel-layout-admin.html',
  styleUrl: './panel-layout-admin.scss',
})
export class PanelLayoutAdmin {
  isMobileMenuOpen: boolean = false;

  toggleMobileMenu(): void {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
  }
}
