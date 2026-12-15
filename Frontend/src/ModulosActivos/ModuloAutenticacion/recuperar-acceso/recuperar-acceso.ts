import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NotificacionesService } from '../../../ServiciosActivos/notificaciones.service';
import { AuthService } from '../../../ServiciosActivos/auth.service';
import { BtnShared } from '../../ModuloComponentesActivos/btn-shared/btn-shared';
import { CampoEntradaShared } from '../../ModuloComponentesActivos/campo-entrada-shared/campo-entrada-shared';

@Component({
  selector: 'app-recuperar-acceso',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    CampoEntradaShared,
    BtnShared
  ],
  templateUrl: './recuperar-acceso.html',
  styleUrls: ['./recuperar-acceso.scss']
})
export class RecuperarAcceso implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  public router = inject(Router);
  private route = inject(ActivatedRoute);
  private notificaciones = inject(NotificacionesService);

  recuperarForm!: FormGroup;
  estaCargando: boolean = false;
  correoEnviado: boolean = false;
  correoDestinoFinal: string = '';

  ngOnInit(): void {
    const cuentaPrevia = this.route.snapshot.queryParamMap.get('cuenta') || '';

    // Quitamos Validators.email estricto para permitir que ingresen solo su identificador o matrícula
    // y el sistema le concatene automáticamente @itdurango.edu.mx
    this.recuperarForm = this.fb.group({
      correo: [cuentaPrevia, [Validators.required, Validators.minLength(3)]]
    });
  }

  get f() {
    return this.recuperarForm.controls;
  }

  solicitarRecuperacion(): void {
    if (this.recuperarForm.invalid) {
      this.recuperarForm.markAllAsTouched();
      this.notificaciones.mostrar('error', 'Dato Requerido', 'Ingresa tu correo institucional o identificador.');
      return;
    }

    this.estaCargando = true;
    let { correo } = this.recuperarForm.value;
    correo = correo.trim().toLowerCase();

    if (!correo.includes('@')) {
      correo = `${correo}@itdurango.edu.mx`;
    }
    this.correoDestinoFinal = correo;
 

    this.authService.recuperarPassword(correo).subscribe({
      next: () => {
        this.estaCargando = false;
        this.notificaciones.mostrar(
          'exito',
          'Enlace de Seguridad Enviado',
          `Se enviaron las instrucciones de restablecimiento a ${correo}.`
        );
        this.recuperarForm.reset();
        this.correoEnviado = true;
      },
      error: (error) => {
        this.estaCargando = false;
        let msg = 'No se pudo procesar la solicitud en este momento.';
        if (error.code === 'auth/user-not-found') {
          msg = 'No existe ninguna cuenta institucional registrada con este correo.';
        } else if (error.code === 'auth/invalid-email') {
          msg = 'El formato del correo electrónico no es válido.';
        }
        this.notificaciones.mostrar('error', 'Error al recuperar', msg);
      }
    });
  }
}