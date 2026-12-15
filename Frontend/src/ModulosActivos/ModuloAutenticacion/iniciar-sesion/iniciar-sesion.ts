import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../ServiciosActivos/notificaciones.service';
import { TemaService } from '../../../ServiciosActivos/tema.service';
import { BtnShared } from '../../ModuloComponentesActivos/btn-shared/btn-shared';
import { CampoEntradaShared } from '../../ModuloComponentesActivos/campo-entrada-shared/campo-entrada-shared';

@Component({
  selector: 'app-iniciar-sesion',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    CampoEntradaShared,
    BtnShared
  ],
  templateUrl: './iniciar-sesion.html',
  styleUrls: ['./iniciar-sesion.scss']
})
export class IniciarSesion implements OnInit {
  public temaService = inject(TemaService);
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private notificaciones = inject(NotificacionesService);

  loginForm!: FormGroup;
  estaCargando: boolean = false;
  capsLockActivo: boolean = false;
  faseAutenticacion: string = 'Ingresar al Sistema';

  ngOnInit(): void {
    // Si el operador ya tiene sesión activa válida, lo redirigimos directo a su módulo
    if (this.authService.estaAutenticado()) {
      this.authService.redirigirPorRol(this.authService.rolActual());
    }

    const ultimoCorreo = localStorage.getItem('sigah_ultimo_correo') || '';

    this.loginForm = this.fb.group({
      correo: [ultimoCorreo, [Validators.required]],
      contrasena: ['', [Validators.required, Validators.minLength(6)]],
      recordarEstacion: [!!ultimoCorreo]
    });
  }

  get f() {
    return this.loginForm.controls;
  }

  // Vista previa en tiempo real de cómo se normalizará la cuenta institucional
  get correoNormalizadoPreview(): string {
    const val = (this.f['correo']?.value || '').trim();
    if (!val) return '';
    return val.includes('@') ? val.toLowerCase() : `${val.toLowerCase()}@itdurango.edu.mx`;
  }

  onCapsLockDetectado(activo: boolean): void {
    this.capsLockActivo = activo;
  }

  iniciarSesion(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.notificaciones.mostrar(
        'error',
        'Credenciales Incompletas',
        'Ingresa tu cuenta institucional o número de control y tu clave de acceso.'
      );
      return;
    }

    this.estaCargando = true;
    this.faseAutenticacion = 'Validando firma en Firebase...';

    let { correo, contrasena, recordarEstacion } = this.loginForm.value;
    correo = this.correoNormalizadoPreview;

    if (recordarEstacion) {
      localStorage.setItem('sigah_ultimo_correo', this.f['correo'].value.trim());
    } else {
      localStorage.removeItem('sigah_ultimo_correo');
    }

    setTimeout(() => {
      if (this.estaCargando) {
        this.faseAutenticacion = 'Sincronizando rol en PostgreSQL...';
      }
    }, 600);

    this.authService.iniciarSesion(correo, contrasena).subscribe({
      next: (perfil) => {
        this.estaCargando = false;
        this.faseAutenticacion = 'Acceso Autorizado';

        const nombre = perfil.usuarioActual?.nombreCompleto || 'Operador';
        const rol = perfil.rol;

        this.notificaciones.mostrar(
          'exito',
          `¡Bienvenido, ${nombre.split(' ')[0]}!`,
          `Acceso concedido al módulo de ${rol} (Trust Score: ${perfil.usuarioActual.trustScore}%).`
        );
 
        setTimeout(() => {
          this.authService.redirigirPorRol(rol);
        }, 650);
      },
      error: (error) => {
        this.estaCargando = false;
        this.faseAutenticacion = 'Ingresar al Sistema';

        let tituloError = 'Acceso Denegado';
        let mensajeError = 'Verifique su cuenta institucional y clave de acceso.';

        if (
          error.code === 'auth/invalid-credential' ||
          error.code === 'auth/user-not-found' ||
          error.code === 'auth/wrong-password'
        ) {
          mensajeError = 'Credenciales incorrectas. Verifique su correo/matrícula o contraseña.';
        } else if (error.code === 'auth/too-many-requests') {
          tituloError = 'Protección Anti-Fuerza Bruta';
          mensajeError = 'Demasiados intentos fallidos. Cuenta protegida temporalmente.';
        } else if (error.status === 403) {
          tituloError = 'Bloqueo Zero-Trust (PostgreSQL)';
          mensajeError = 'Tu cuenta de correo es válida, pero no estás dado de alta entre los 14 operadores autorizados de Servicios Escolares.';
        } else if (error.status === 429) {
          tituloError = 'Tráfico Excedido (Rate Limit)';
          mensajeError = 'Espera unos segundos antes de volver a intentar ingresar.';
        }

        this.notificaciones.mostrar('error', tituloError, mensajeError);
      }
    });
  }

  recuperarAcceso(): void {
    const correoEscrito = (this.f['correo']?.value || '').trim();
    this.router.navigate(['/recuperar-acceso'], {
      queryParams: correoEscrito ? { cuenta: correoEscrito } : {}
    });
  }
}