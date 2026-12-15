import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { PanellateralVentanilla } from '../../ModuloComponentes/panel-lateral-ventanilla/panel-lateral-ventanilla';
import { PanelSuperiorVentanilla } from '../../ModuloComponentes/panel-superior-ventanilla/panel-superior-ventanilla';

@Component({
  selector: 'app-panel-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, PanelSuperiorVentanilla, PanellateralVentanilla],
  templateUrl: './panel-layout.html',
  styleUrl: './panel-layout.scss',
})
export class PanelLayout {
  isMobileMenuOpen: boolean = false;

  toggleMobileMenu(): void {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
  }
}
