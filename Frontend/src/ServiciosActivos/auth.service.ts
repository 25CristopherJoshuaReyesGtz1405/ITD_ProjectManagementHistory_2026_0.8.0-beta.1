import { Injectable, inject, signal, computed, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, from, throwError, merge, fromEvent, timer, Subscription, of, firstValueFrom } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import { PerfilUsuarioDTO, RolUsuario } from '../ModelosActivos/ModelosAplicacion.model';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut, onIdTokenChanged, sendPasswordResetEmail, User } from 'firebase/auth';
import { NotificacionesService } from './notificaciones.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private router = inject(Router);
  private http = inject(HttpClient);
  private zone = inject(NgZone);
  private notificaciones = inject(NotificacionesService);

  private app = initializeApp(environment.firebaseConfig);
  private fireAuth = getAuth(this.app);
  private apiUrl = environment.apiUrl;

  // ==========================================
  // 1. ESTADO GLOBAL REACTIVO (SIGNALS)
  // ==========================================
  private perfilSignal = signal<PerfilUsuarioDTO | null>(this.leerPerfilDeCacheLocal());
  public cargandoSesion = signal<boolean>(true);

  public usuarioActual = computed(() => this.perfilSignal());
  public estaAutenticado = computed(() => this.perfilSignal() !== null && !!this.obtenerTokenActual());
  public rolActual = computed<RolUsuario | null>(() => this.perfilSignal()?.rol || null);

  // ==========================================
  // 2. MATRIZ DE PERMISOS GRANULARES (RBAC)
  // ==========================================
  public puedePrestarFisico = computed(() => ['ADMIN', 'JEFATURA', 'VENTANILLA'].includes(this.rolActual() || ''));
  public puedeDigitalizar = computed(() => ['ADMIN', 'JEFATURA', 'CAPTURISTA', 'VENTANILLA'].includes(this.rolActual() || ''));
  public puedePurgarHistorico = computed(() => ['ADMIN', 'AUDITOR'].includes(this.rolActual() || ''));
  public puedeAdministrarConvenios = computed(() => ['ADMIN', 'JEFATURA'].includes(this.rolActual() || ''));

  // ==========================================
  // 3. MOTOR DE SEGURIDAD Y SESIÓN
  // ==========================================
  private inactividadSub?: Subscription;
  private readonly TIEMPO_INACTIVIDAD_MS = environment.tiempoInactividadMs;

  constructor() {
    onIdTokenChanged(this.fireAuth, async (user) => {
      if (user) {
        const token = await user.getIdToken();
        localStorage.setItem('authToken', token);
        this.iniciarMonitorInactividad();

        if (!this.perfilSignal()) {
          this.rehidratarPerfilGlobal(user);
        } else {
          this.cargandoSesion.set(false);
        }
      } else {
        this.limpiarSesionLocal();
        this.cargandoSesion.set(false);
      }
    });
  }

  iniciarSesion(email: string, password: string): Observable<PerfilUsuarioDTO> {
    return from(signInWithEmailAndPassword(this.fireAuth, email, password)).pipe(
      switchMap(credencial =>
        from(credencial.user.getIdToken()).pipe(
          tap(token => localStorage.setItem('authToken', token)),
          map(token => ({ user: credencial.user, token }))
        )
      ),
      switchMap(({ user, token }) => {
        const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);
        // Consulta al endpoint de identidad en NestJS; si aún no está expuesto, usa fallback seguro del token
        return this.http.get<any>(`${this.apiUrl}/api/identidad/usuarios/${user.uid}`, { headers }).pipe(
          map(res => this.adaptarPerfilDesdePostgres(res?.data || res, user)),
          catchError((err) => {
            // Si el backend rechazó explícitamente con 401/403 (JwtAuthGuard), propagamos el error
            if (err.status === 401 || err.status === 403) {
              return throwError(() => err);
            }
            // Si es 404 porque falta el endpoint GET en IdentidadController, hidratamos con datos base
            return of(this.adaptarPerfilDesdePostgres(null, user));
          })
        );
      }),
      tap(perfil => {
        this.guardarPerfilEnCacheLocal(perfil);
        this.iniciarMonitorInactividad();
      }),
      catchError(error => {
        this.limpiarSesionLocal();
        return throwError(() => error);
      })
    );
  }

  redirigirPorRol(tipoRol: RolUsuario | string | null): void 
  {
    const rolNormalizado = String(tipoRol || '').trim().toUpperCase();
    
    if (rolNormalizado.includes('ADMINISTRADOR')) {
      this.router.navigate(['/admin/dashboard']);
      return;
    }

    if (rolNormalizado.includes('TITULACION')) {
      this.router.navigate(['/titulacion/dashboard']);
      return;
    }

    if (rolNormalizado.includes('VENTANILLA')) {
      this.router.navigate(['/ventanilla/dashboard']);
      return;
    }

    if (rolNormalizado.includes('SERVICIO_SOCIAL') || rolNormalizado.includes('CAPTURISTA')) {
      this.router.navigate(['/servicio-social/dashboard']);
      return;
    }

    this.router.navigate(['/login']);
  }

  recuperarPassword(email: string): Observable<void> {
    return from(sendPasswordResetEmail(this.fireAuth, email));
  }

  async cerrarSesion(motivo: string = 'Sesión finalizada correctamente'): Promise<void> {
    try {
      // 1. Avisamos al backend para borrar la llave user_identity_${uid} de la RAM (LruCacheService)
      const token = this.obtenerTokenActual();
      if (token) {
        await firstValueFrom(
          this.http.post(`${this.apiUrl}/api/identidad/usuarios/cerrar-sesion`, {}).pipe(
            catchError(() => of(null))
          )
        );
      }

      // 2. Cerramos la sesión criptográfica en Google Firebase
      await signOut(this.fireAuth);
      this.notificaciones.mostrar('info', 'Desconexión', motivo);
    } catch (error) {
      console.error('[SIGAH_AUTH] Error al cerrar sesión:', error);
    } finally {
      // 3. Purga profunda de almacenamiento y caché del navegador
      await this.limpiarSesionLocal();
      await this.router.navigate(['/login'], { replaceUrl: true });
    }
  }

  private async limpiarSesionLocal(): Promise<void> {
    // A) Detener el monitor de inactividad y limpiar Signals en RAM
    if (this.inactividadSub) {
      this.inactividadSub.unsubscribe();
    }
    this.perfilSignal.set(null);

    // B) Vaciar por completo localStorage y sessionStorage de la estación
    localStorage.clear();
    sessionStorage.clear();

    // C) Borrar la CacheStorage API del navegador (archivos temporales, blobs de PDFs y caché HTTP)
    if ('caches' in window) {
      try {
        const nombresCache = await window.caches.keys();
        await Promise.all(nombresCache.map(nombre => window.caches.delete(nombre)));
      } catch (err) {
        console.warn('[SIGAH_AUTH] No se pudo limpiar CacheStorage:', err);
      }
    }
  }

  obtenerTokenActual(): string | null {
    return localStorage.getItem('authToken');
  }

  // ==========================================
  // 4. ADAPTADOR POSTGRESQL Y GESTIÓN DE MEMORIA
  // ==========================================
  private rehidratarPerfilGlobal(user: User): void {
    this.http.get<any>(`${this.apiUrl}/api/identidad/usuarios/${user.uid}`).pipe(
      map(res => this.adaptarPerfilDesdePostgres(res?.data || res, user)),
      catchError(() => of(this.adaptarPerfilDesdePostgres(null, user)))
    ).subscribe(perfil => {
      this.guardarPerfilEnCacheLocal(perfil);
      this.cargandoSesion.set(false);
    });
  }

  private adaptarPerfilDesdePostgres(datosPostgres: any, firebaseUser: User): PerfilUsuarioDTO {
    const rolExtraido: RolUsuario =
      (typeof datosPostgres?.rol === 'object' ? datosPostgres?.rol?.nombre : datosPostgres?.rol) || 'VENTANILLA';

    const nombreExtraido =
      datosPostgres?.nombreCompleto ||
      datosPostgres?.nombre ||
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0]?.toUpperCase() ||
      'Operador Institucional';

    return {
      usuarioActual: {
        idUsuario: datosPostgres?.idUsuario,
        uid: datosPostgres?.uidFirebase || firebaseUser.uid,
        email: datosPostgres?.email || firebaseUser.email || '',
        nombreCompleto: nombreExtraido,
        rol: rolExtraido,
        departamento: datosPostgres?.departamento || 'Servicios Escolares ITD',
        trustScore: datosPostgres?.trustScore ?? 100,
        activo: !datosPostgres?.fechaBaja
      },
      rol: rolExtraido,
      personaActual: null
    };
  }

  private guardarPerfilEnCacheLocal(perfil: PerfilUsuarioDTO): void {
    localStorage.setItem('sigah_perfil_cache', JSON.stringify(perfil));
    this.perfilSignal.set(perfil);
  }

  private leerPerfilDeCacheLocal(): PerfilUsuarioDTO | null {
    const raw = localStorage.getItem('sigah_perfil_cache');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PerfilUsuarioDTO;
    } catch {
      return null;
    }
  }

  private iniciarMonitorInactividad(): void {
    if (this.inactividadSub) this.inactividadSub.unsubscribe();

    this.zone.runOutsideAngular(() => {
      const eventosUsuario$ = merge(
        fromEvent(document, 'mousemove'),
        fromEvent(document, 'keydown'),
        fromEvent(document, 'click'),
        fromEvent(document, 'scroll')
      );

      this.inactividadSub = eventosUsuario$.pipe(
        switchMap(() => timer(this.TIEMPO_INACTIVIDAD_MS))
      ).subscribe(() => {
        this.zone.run(() => {
          this.cerrarSesion('Sesión cerrada automáticamente por inactividad.');
        });
      });
    });
  }
}