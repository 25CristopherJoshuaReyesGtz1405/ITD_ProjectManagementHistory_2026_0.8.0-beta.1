import {
  Component,
  EventEmitter,
  Input,
  Output,
  OnInit,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AdminGobernanzaService } from '../../../../ServiciosActivos/admin-gobernanza.service';

@Component({
  selector: 'app-panel-lateral-administrador',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './panel-lateral-administrador.html',
  styleUrls: ['./panel-lateral-administrador.scss']
})
export class PanelLateralAdministrador implements OnInit {
  @Input() isMobileOpen: boolean = false;
  @Output() closeMobileMenu = new EventEmitter<void>();

  private adminService = inject(AdminGobernanzaService);
  private cdr = inject(ChangeDetectorRef);

  public estaColapsado: boolean = false;
  public ticketsPendientesCount: number = 0;
  public alertasSlaCount: number = 0;

  ngOnInit(): void {
    this.adminService.radiografiaEnVivo$.subscribe(rad => {
      if (rad) {
        this.ticketsPendientesCount = rad.gobernanzaOperativa?.ticketsSoportePendientes || 0;
        this.alertasSlaCount = rad.aduanaFisicaSla?.excedidosSla48Horas || 0;
        this.cdr.detectChanges();
      }
    });
  }

  alternarSidebar(): void {
    this.estaColapsado = !this.estaColapsado;
  }

  handleLinkClick(): void {
    if (this.isMobileOpen) {
      this.closeMobileMenu.emit();
    }
  }
}