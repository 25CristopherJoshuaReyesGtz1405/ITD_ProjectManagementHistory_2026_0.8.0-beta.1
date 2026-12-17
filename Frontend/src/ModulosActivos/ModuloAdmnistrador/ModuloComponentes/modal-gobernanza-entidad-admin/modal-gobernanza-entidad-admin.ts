import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnInit,
  OnDestroy,
  OnChanges,
  SimpleChanges,
  HostListener,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError } from 'rxjs/operators';

import {
  AdminGobernanzaService,
  OperadorInstitucionalItem,
  SinodalCatAdminItem,
  ConvenioB2BItem
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import { TitulacionFrontendService } from '../../../../ServiciosActivos/titulacion.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { Expediente, CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';

import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut
} from 'firebase/auth';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

export type ModoModalGobernanza =
  | 'OPERADOR'
  | 'SINODAL'
  | 'CONVENIO_B2B'
  | 'ROTAR_KEY_B2B'
  | 'SANEAMIENTO_IDENTIDAD';

export interface TarjetaRolInteractiva {
  codigo: string;
  titulo: string;
  subtitulo: string;
  icono: string;
  departamentoSugerido: string;
}

@Component({
  selector: 'app-modal-gobernanza-entidad-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-gobernanza-entidad-admin.html',
  styleUrl: './modal-gobernanza-entidad-admin.scss'
})
export class ModalGobernanzaEntidadAdmin implements OnInit, OnDestroy, OnChanges {
  @Input() isOpen: boolean = false;
  @Input() modo: ModoModalGobernanza = 'OPERADOR';
  @Input() operadorEditar: OperadorInstitucionalItem | null = null;
  @Input() sinodalEditar: SinodalCatAdminItem | null = null;
  @Input() convenioEditar: ConvenioB2BItem | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() operacionCompletada = new EventEmitter<void>();

  private adminService = inject(AdminGobernanzaService);
  private titulacionService = inject(TitulacionFrontendService);
  private expedienteService = inject(ExpedienteService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public guardando: boolean = false;
  public mostrarPasswordTemporal: boolean = false;

 // En formOperador agrega: enviarCorreoBienvenida: true
  public formOperador = {
    email: '',
    nombreCompleto: '',
    rolNombre: 'VENTANILLA',
    departamento: 'Ventanilla y Archivo Histórico',
    trustScore: 100,
    passwordTemporal: '',
    enviarCorreoBienvenida: true
  };

  // En credencialOperadorCreado agrega correoEncolado?: boolean
  public credencialOperadorCreado: {
    nombreCompleto: string;
    email: string;
    rol: string;
    uidFirebase: string;
    passwordTemporal: string | null;
    correoEncolado: boolean;
  } | null = null;

  // En formConvenio agrega emailEnlaceTecnico y nombreContactoTecnico
  public formConvenio = {
    nombreEmpresa: '',
    folioOficioLegal: `CONV-ITD-B2B-${new Date().getFullYear()}-01`,
    limiteDiarioPeticiones: 500,
    fechaVencimiento: `${new Date().getFullYear() + 1}-12-31`,
    emailEnlaceTecnico: '',
    nombreContactoTecnico: ''
  };
  public kitB2BCorreoEncolado: boolean = false;
  public emailB2BNotificado: string | null = null;

  // Formulario dedicado para Rotación de Llave B2B
  public formRotacionB2B = {
    motivoRotacion: 'Rotación preventiva de credencial x-api-key autorizada por Jefatura.',
    emailDestino: '',
    nombreContacto: ''
  };
  
  public credencialesCopiadas: boolean = false;

  // Formulario 2: Sinodal ITD
  public formSinodal = {
    gradoAcademico: 'M.C.',
    nombreCompleto: '',
    departamento: 'Sistemas y Computación',
    claveEmpleado: ''
  };

  public apiKeyGeneradaUnicaVez: string | null = null;
  public apiKeyCopiada: boolean = false;

  // Formulario 4: Saneamiento Jurídico de Identidad (Con Buscador Reactivo en BD)
  public terminoBusquedaExp: string = '';
  public buscandoExpEnBd: boolean = false;
  public sugerenciasExpedientes: Expediente[] = [];
  public expedienteVerificado: Expediente | null = null;
  private searchSubject$ = new Subject<string>();
  private searchSub?: Subscription;

  public formIdentidad = {
    numControl: '',
    curpOficial: '',
    nombre: '',
    primerApellido: '',
    segundoApellido: '',
    motivoRectificacion:
      'Rectificación oficial de datos registrales y homologación con acta de nacimiento / RENAPO.'
  };

  // Tarjetas Interactivas de Rol RBAC con Autocompletado de Departamento
  public readonly tarjetasRolesRbac: TarjetaRolInteractiva[] = [
    {
      codigo: 'VENTANILLA',
      titulo: 'Ventanilla',
      subtitulo: 'Custodia OTP y Acervo',
      icono: 'bi-window-stack',
      departamentoSugerido: 'Ventanilla y Archivo Histórico'
    },
    {
      codigo: 'TITULACION',
      titulo: 'Titulación',
      subtitulo: 'Fases 1-3 y Libro Actas',
      icono: 'bi-mortarboard-fill',
      departamentoSugerido: 'Coordinación de Apoyo a la Titulación'
    },
    {
      codigo: 'SERVICIO_SOCIAL',
      titulo: 'Digitalización',
      subtitulo: 'Escaneo OCR y Apoyo',
      icono: 'bi-upc-scan',
      departamentoSugerido: 'Digitalización y Bóveda Digital'
    },
    {
      codigo: 'JEFATURA',
      titulo: 'Jefatura',
      subtitulo: 'Fe Pública y Supervisión',
      icono: 'bi-award-fill',
      departamentoSugerido: 'Jefatura de Servicios Escolares'
    },
    {
      codigo: 'ADMIN',
      titulo: 'Admin Global',
      subtitulo: 'Control Total Zero-Trust',
      icono: 'bi-shield-lock-fill',
      departamentoSugerido: 'Administración General SIGAH'
    }
  ];

  public readonly gradosAcademicos = [
    'Ing.',
    'Lic.',
    'Arq.',
    'M.C.',
    'M.I.',
    'M.A.',
    'Dr.',
    'Dra.'
  ];

  public readonly departamentosItd = [
    'Sistemas y Computación',
    'Ingeniería Eléctrica y Electrónica',
    'Ingeniería Química y Bioquímica',
    'Ingeniería Industrial',
    'Metal-Mecánica',
    'Ciencias de la Tierra',
    'Ciencias Económico-Administrativas',
    'Ciencias Básicas',
    'División de Estudios Profesionales'
  ];

  public readonly plantillasDependenciasB2B = [
    'Dirección General de Profesiones (DGP-SEP)',
    'Tecnológico Nacional de México (TecNM Central)',
    'Plataforma Nacional de Validación Académica'
  ];

  ngOnInit(): void {
    this.searchSub = this.searchSubject$
      .pipe(
        debounceTime(260),
        distinctUntilChanged(),
        switchMap(termino => {
          const q = termino.trim();
          if (q.length < 2) {
            this.buscandoExpEnBd = false;
            this.sugerenciasExpedientes = [];
            this.cdr.detectChanges();
            return of([]);
          }
          this.buscandoExpEnBd = true;
          this.cdr.detectChanges();
          return this.expedienteService.buscarExpedientes({ termino: q }).pipe(catchError(() => of([])));
        })
      )
      .subscribe(resultados => {
        this.buscandoExpEnBd = false;
        this.sugerenciasExpedientes = (resultados || []).slice(0, 6);
        this.cdr.detectChanges();
      });
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      this.inicializarFormularioSegunModo();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen && !this.guardando) {
      this.cerrarModal();
    }
  }

  private inicializarFormularioSegunModo(): void {
    this.guardando = false;
    this.apiKeyGeneradaUnicaVez = null;
    this.apiKeyCopiada = false;
    this.credencialOperadorCreado = null;
    this.credencialesCopiadas = false;
    this.mostrarPasswordTemporal = false;

    this.kitB2BCorreoEncolado = false; 
    this.emailB2BNotificado = null; 

    if (this.modo === 'OPERADOR') {
      if (this.operadorEditar) {
        this.formOperador = {
          email: this.operadorEditar.email,
          nombreCompleto: this.operadorEditar.nombreCompleto,
          rolNombre: this.operadorEditar.rol || 'VENTANILLA',
          departamento: this.operadorEditar.departamento || 'Ventanilla y Archivo Histórico',
          trustScore: this.operadorEditar.trustScore ?? 100,
          passwordTemporal: '',
          enviarCorreoBienvenida: true
        };
      } else {
        this.formOperador = {
          email: '',
          nombreCompleto: '',
          rolNombre: 'VENTANILLA',
          departamento: 'Ventanilla y Archivo Histórico',
          trustScore: 100,
          passwordTemporal: this.generarPasswordSegura(), 
          enviarCorreoBienvenida: true
        };
      }
    } else if (this.modo === 'SINODAL') {
      if (this.sinodalEditar) {
        this.formSinodal = {
          gradoAcademico: this.sinodalEditar.gradoAcademico || 'M.C.',
          nombreCompleto: this.sinodalEditar.nombreCompleto,
          departamento: this.sinodalEditar.departamento || 'Sistemas y Computación',
          claveEmpleado: this.sinodalEditar.claveEmpleado || ''
        };
      } else {
        this.formSinodal = {
          gradoAcademico: 'M.C.',
          nombreCompleto: '',
          departamento: 'Sistemas y Computación',
          claveEmpleado: `ITD-DOC-${Math.floor(100 + Math.random() * 899)}`
        };
      }
    } else if (this.modo === 'CONVENIO_B2B') {
      if (this.convenioEditar) {
        const fechaIso = new Date(this.convenioEditar.fechaVencimiento)
          .toISOString()
          .split('T')[0];
        this.formConvenio = {
          nombreEmpresa: this.convenioEditar.nombreEmpresa,
          folioOficioLegal: this.convenioEditar.folioOficioLegal,
          limiteDiarioPeticiones: this.convenioEditar.limiteDiarioPeticiones,
          fechaVencimiento: fechaIso,
          emailEnlaceTecnico: this.convenioEditar.emailEnlaceTecnico || '',
          nombreContactoTecnico: this.convenioEditar.nombreContactoTecnico || ''
        };
      } else {
        this.formConvenio = {
          nombreEmpresa: '',
          folioOficioLegal: `CONV-ITD-B2B-${new Date().getFullYear()}-${Math.floor(10 + Math.random() * 89)}`,
          limiteDiarioPeticiones: 500,
          fechaVencimiento: `${new Date().getFullYear() + 1}-12-31`,
          emailEnlaceTecnico: '',
          nombreContactoTecnico: ''
        };
      }
    } else if (this.modo === 'SANEAMIENTO_IDENTIDAD') {
      this.terminoBusquedaExp = '';
      this.sugerenciasExpedientes = [];
      this.expedienteVerificado = null;
      this.formIdentidad = {
        numControl: '',
        curpOficial: '',
        nombre: '',
        primerApellido: '',
        segundoApellido: '',
        motivoRectificacion:
          'Rectificación oficial de datos registrales y homologación con acta de nacimiento / RENAPO.'
      };
    } else if (this.modo === 'ROTAR_KEY_B2B') {
      this.formRotacionB2B = {
        motivoRotacion: 'Rotación preventiva de credencial x-api-key autorizada por Jefatura.',
        emailDestino: '',
        nombreContacto: ''
      };
    }
  }

  // ==========================================================================
  // ASISTENTES DINÁMICOS DE USABILIDAD (ROLES, CORREO Y CONTRASEÑA)
  // ==========================================================================
  seleccionarRolTactil(rol: TarjetaRolInteractiva): void {
    this.formOperador.rolNombre = rol.codigo;
    if (!this.operadorEditar) {
      this.formOperador.departamento = rol.departamentoSugerido;
    }
    this.cdr.detectChanges();
  }

  alEscribirNombreOperador(nombre: string): void {
    this.formOperador.nombreCompleto = nombre;
    // Si está dando de alta y aún no ha escrito correo, sugiere el correo institucional
    if (!this.operadorEditar && !this.formOperador.email.includes('@')) {
      const partes = nombre
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z\s]/g, '')
        .split(/\s+/)
        .filter(Boolean);

      if (partes.length >= 2) {
        this.formOperador.email = `${partes[0]}.${partes[1]}@itdurango.edu.mx`;
      }
    }
  }

  autocompletarDominioItd(): void {
    const actual = this.formOperador.email.trim();
    if (!actual) return;
    const usuarioBase = actual.split('@')[0].toLowerCase().replace(/\s+/g, '.');
    this.formOperador.email = `${usuarioBase}@itdurango.edu.mx`;
    this.cdr.detectChanges();
  }

  regenerarPasswordTemporal(): void {
    this.formOperador.passwordTemporal = this.generarPasswordSegura();
    this.mostrarPasswordTemporal = true;
    this.cdr.detectChanges();
  }

  private generarPasswordSegura(): string {
    return `Itd.Sigah#${Math.floor(1000 + Math.random() * 9000)}`;
  }

  copiarCredencialesOperador(): void {
    if (!this.credencialOperadorCreado) return;
    const c = this.credencialOperadorCreado;
    const texto = `CREDENCIALES DE ACCESO SIGAH ITD\nOperador: ${c.nombreCompleto}\nCorreo: ${c.email}\nContraseña Inicial: ${c.passwordTemporal || 'Cuenta ya existente en Firebase'}\nRol RBAC: ${c.rol}\nUID Firebase Enlazado: ${c.uidFirebase}`;
    void copiarTextoCompatibleHttp(texto);
    this.credencialesCopiadas = true;
    this.notificaciones.mostrar(
      'exito',
      'Credenciales Copiadas al Portapapeles',
      `Se copiaron los datos de acceso de ${c.nombreCompleto}.`
    );
    this.cdr.detectChanges();
  }

  // ==========================================================================
  // BUSCADOR REACTIVO DE EXPEDIENTES PARA SANEAMIENTO DE IDENTIDAD
  // ==========================================================================
  alTeclearBusquedaExp(valor: string): void {
    this.terminoBusquedaExp = valor;
    this.searchSubject$.next(valor);
  }

  seleccionarExpedienteParaSanear(exp: Expediente): void {
    this.expedienteVerificado = exp;
    this.sugerenciasExpedientes = [];
    const p: any = exp.persona || {};

    this.formIdentidad = {
      numControl: exp.numControl,
      curpOficial: (p.curp || '').toUpperCase(),
      nombre: (p.nombre || '').toUpperCase(),
      primerApellido:
        p.primerApellido && p.primerApellido !== 'N/A' ? p.primerApellido.toUpperCase() : '',
      segundoApellido:
        p.segundoApellido && p.segundoApellido !== 'N/A' ? p.segundoApellido.toUpperCase() : '',
      motivoRectificacion:
        'Rectificación oficial de datos registrales y homologación con acta de nacimiento / RENAPO.'
    };
    this.cdr.detectChanges();
  }

  limpiarExpedienteSaneamiento(): void {
    this.expedienteVerificado = null;
    this.terminoBusquedaExp = '';
    this.sugerenciasExpedientes = [];
    this.cdr.detectChanges();
  }

  obtenerNombreCompleto(exp: Expediente): string {
    const p: any = exp.persona || {};
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Titular de Expediente'
    );
  }

  obtenerCarrera(exp: Expediente): string {
    const c: any = exp.carrera;
    if (!c) return 'Ingeniería ITD';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  // ==========================================================================
  // VALIDACIÓN Y GUARDADO TRANSACCIONAL (FIREBASE AUTH -> POSTGRESQL)
  // ==========================================================================
  get formularioEsValido(): boolean {
    if (this.guardando) return false;
    if (this.modo === 'OPERADOR') {
      return Boolean(
        this.formOperador.nombreCompleto.trim().length >= 3 &&
          this.formOperador.email.trim().includes('@') &&
          this.formOperador.rolNombre
      );
    }
    if (this.modo === 'SINODAL') {
      return Boolean(
        this.formSinodal.nombreCompleto.trim().length >= 3 &&
          this.formSinodal.gradoAcademico.trim()
      );
    }
    if (this.modo === 'CONVENIO_B2B') {
      return Boolean(
        this.formConvenio.nombreEmpresa.trim() &&
          this.formConvenio.folioOficioLegal.trim() &&
          this.formConvenio.limiteDiarioPeticiones > 0
      );
    }
    if (this.modo === 'ROTAR_KEY_B2B') {
      const correo = this.formRotacionB2B.emailDestino.trim();
      const correoValido = !correo || correo.includes('@');
      return Boolean(
        this.convenioEditar &&
          this.formRotacionB2B.motivoRotacion.trim().length >= 10 &&
          correoValido
      );
    }
    if (this.modo === 'SANEAMIENTO_IDENTIDAD') {
      return Boolean(
        this.expedienteVerificado &&
          this.formIdentidad.curpOficial.trim().length >= 10 &&
          this.formIdentidad.nombre.trim() &&
          this.formIdentidad.primerApellido.trim() &&
          this.formIdentidad.motivoRectificacion.trim()
      );
    }
    return false;
  }

  guardarEntidadGobernanza(): void {
    if (!this.formularioEsValido) return;
    this.guardando = true;

    // 1. EL BACKEND CREA PRIMERO EL USUARIO EN FIREBASE, OBTIENE EL UID Y LO REGISTRA EN POSTGRESQL
    if (this.modo === 'OPERADOR') {
      this.notificaciones.iniciarCarga(
        this.operadorEditar
          ? 'Actualizando Privilegios Zero-Trust'
          : 'Aprovisionando en Firebase Auth y PostgreSQL',
        this.operadorEditar
          ? 'Sincronizando rol en PostgreSQL y purgando caché LRU en RAM...'
          : 'El servidor está dando de alta la cuenta en Firebase Authentication y enlazando su UID oficial en PostgreSQL...'
      );

      if (this.operadorEditar && !this.operadorEditar.uidFirebase.startsWith('fb_')) {
        this.adminService
          .cambiarEstadoORolOperador(this.operadorEditar.idUsuario, {
            rolNombre: this.formOperador.rolNombre,
            trustScore: Number(this.formOperador.trustScore),
            departamento: this.formOperador.departamento.trim()
          })
          .subscribe({
            next: res => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar('exito', 'Operador Actualizado', res.mensaje);
              this.operacionCompletada.emit();
              this.close.emit();
            },
            error: err => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar(
                'error',
                'Error al actualizar operador',
                err?.error?.message || 'Verifica los datos del operador.'
              );
              this.cdr.detectChanges();
            }
          });
      } else {
        this.adminService
          .crearOActualizarOperador({
            email: this.formOperador.email.trim().toLowerCase(),
            nombreCompleto: this.formOperador.nombreCompleto.trim(),
            rolNombre: this.formOperador.rolNombre,
            departamento: this.formOperador.departamento.trim(),
            trustScore: Number(this.formOperador.trustScore),
            passwordTemporal: this.formOperador.passwordTemporal.trim(),
            enviarCorreoBienvenida: this.formOperador.enviarCorreoBienvenida
          })
          .subscribe({
            next: res => {
              this.guardando = false;
              this.notificaciones.detenerCarga();

              const payload = res?.data;
              this.credencialOperadorCreado = {
                nombreCompleto: this.formOperador.nombreCompleto.trim(),
                email: this.formOperador.email.trim().toLowerCase(),
                rol: this.formOperador.rolNombre,
                uidFirebase:
                  payload?.uidFirebaseEnlazado ||
                  payload?.operador?.uidFirebase ||
                  'UID Oficial Enlazado',
                passwordTemporal:
                  payload?.passwordTemporalAsignada || this.formOperador.passwordTemporal,
                correoEncolado: Boolean(payload?.correoBienvenidaEncolado)
              };

              this.notificaciones.mostrar(
                'exito',
                '¡Cuenta Creada en Firebase y Enlazada en PostgreSQL!',
                `UID Oficial: ${this.credencialOperadorCreado.uidFirebase}`
              );
              this.operacionCompletada.emit();
              this.cdr.detectChanges();
            },
            error: err => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar(
                'error',
                'No se pudo crear el operador',
                err?.error?.message || 'Verifica el correo y la contraseña (mínimo 6 caracteres).'
              );
              this.cdr.detectChanges();
            }
          });
      }
      return;
    }

    // 2. GUARDAR O ACTUALIZAR CATEDRÁTICO SINODAL
    if (this.modo === 'SINODAL') {
      this.notificaciones.iniciarCarga(
        'Actualizando Catálogo de Sinodales',
        'Persistiendo registro docente en cat_sinodales_itd...'
      );

      if (this.sinodalEditar) {
        this.adminService
          .actualizarSinodalAdmin(this.sinodalEditar.idSinodal, {
            gradoAcademico: this.formSinodal.gradoAcademico,
            nombreCompleto: this.formSinodal.nombreCompleto.trim(),
            departamento: this.formSinodal.departamento,
            claveEmpleado: this.formSinodal.claveEmpleado.trim()
          })
          .subscribe({
            next: res => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar('exito', 'Sinodal Actualizado', res.mensaje);
              this.operacionCompletada.emit();
              this.close.emit();
            },
            error: () => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
            }
          });
      } else {
        this.titulacionService
          .registrarNuevoSinodal({
            gradoAcademico: this.formSinodal.gradoAcademico,
            nombreCompleto: this.formSinodal.nombreCompleto.trim(),
            departamento: this.formSinodal.departamento
          })
          .subscribe({
            next: () => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar(
                'exito',
                'Catedrático Incorporado al Padrón',
                `${this.formSinodal.gradoAcademico} ${this.formSinodal.nombreCompleto} ya está disponible para asignación de jurado.`
              );
              this.operacionCompletada.emit();
              this.close.emit();
            },
            error: err => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar(
                'error',
                'Error al registrar sinodal',
                err?.error?.message || 'No se pudo dar de alta al sinodal.'
              );
              this.cdr.detectChanges();
            }
          });
      }
      return;
    }

    // 3. CREAR O ACTUALIZAR CONVENIO DE INTEROPERABILIDAD B2B
    if (this.modo === 'CONVENIO_B2B') {
      this.notificaciones.iniciarCarga(
        'Generando Llave Criptográfica B2B',
        'Calculando hash SHA-256 Zero-Knowledge y registrando cuota FinOps...'
      );

      if (this.convenioEditar) {
        this.adminService
          .actualizarConvenioB2B(this.convenioEditar.idConvenio, {
            nuevaCuotaDiaria: Number(this.formConvenio.limiteDiarioPeticiones)
          })
          .subscribe({
            next: res => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar('exito', 'Cuota B2B Actualizada', res.mensaje);
              this.operacionCompletada.emit();
              this.close.emit();
            },
            error: () => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
            }
          });
      } else {
        this.adminService
          .crearConvenioB2B({
            nombreEmpresa: this.formConvenio.nombreEmpresa.trim(),
            folioOficioLegal: this.formConvenio.folioOficioLegal.trim().toUpperCase(),
            limiteDiarioPeticiones: Number(this.formConvenio.limiteDiarioPeticiones),
            fechaVencimiento: this.formConvenio.fechaVencimiento, 
            emailEnlaceTecnico: this.formConvenio.emailEnlaceTecnico.trim() || undefined
          })
          .subscribe({
            next: res => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.apiKeyGeneradaUnicaVez = res.data?.apiKeyPlanaMostrarUnaSolaVez || null;
              this.kitB2BCorreoEncolado = Boolean(res.data?.kitCorreoEncolado);
              this.emailB2BNotificado = this.formConvenio.emailEnlaceTecnico.trim() || null;
              this.notificaciones.mostrar(
                'exito',
                'Convenio B2B Creado con Éxito',
                'Copia la llave x-api-key mostrada en pantalla. Por seguridad sólo se guarda su hash SHA-256.'
              );
              this.operacionCompletada.emit();
              this.cdr.detectChanges();
            },
            error: err => {
              this.guardando = false;
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar(
                'error',
                'Error al crear convenio B2B',
                err?.error?.message || 'Verifica que el folio legal no esté duplicado.'
              );
              this.cdr.detectChanges();
            }
          });
      }
      return;
    }

    // 4. SANEAMIENTO JURÍDICO DE IDENTIDAD
    if (this.modo === 'SANEAMIENTO_IDENTIDAD' && this.expedienteVerificado) {
      this.notificaciones.iniciarCarga(
        'Aplicando Rectificación Registral',
        `Actualizando identidad oficial de ${this.expedienteVerificado.numControl} y sellando bitácora Antes vs. Después...`
      );

      this.adminService
        .rectificarIdentidadPersona({
          numControl: this.expedienteVerificado.numControl,
          curpOficial: this.formIdentidad.curpOficial.trim().toUpperCase(),
          nombre: this.formIdentidad.nombre.trim().toUpperCase(),
          primerApellido: this.formIdentidad.primerApellido.trim().toUpperCase(),
          segundoApellido: this.formIdentidad.segundoApellido.trim().toUpperCase(),
          motivoRectificacion: this.formIdentidad.motivoRectificacion.trim()
        })
        .subscribe({
          next: res => {
            this.guardando = false;
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Identidad Rectificada en BD', res.mensaje);
            this.operacionCompletada.emit();
            this.close.emit();
          },
          error: err => {
            this.guardando = false;
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar(
              'error',
              'Error en rectificación',
              err?.error?.message || 'No fue posible actualizar la identidad.'
            );
            this.cdr.detectChanges();
          }
        });
    }

    // 5. ROTACIÓN CRIPTOGRÁFICA DE X-API-KEY B2B + ENVÍO DE KIT POR CORREO
    if (this.modo === 'ROTAR_KEY_B2B' && this.convenioEditar) {
      this.notificaciones.iniciarCarga(
        'Rotando Credencial x-api-key B2B',
        'Revocando hash anterior en PostgreSQL, sellando nueva huella SHA-256 y despachando correo...'
      );

      this.adminService
        .rotarApiKeyConvenioB2B(this.convenioEditar.idConvenio, {
          motivoRotacion: this.formRotacionB2B.motivoRotacion.trim(),
          emailDestino: this.formRotacionB2B.emailDestino.trim() || undefined,
          nombreContacto: this.formRotacionB2B.nombreContacto.trim() || undefined
        })
        .subscribe({
          next: res => {
            this.guardando = false;
            this.notificaciones.detenerCarga();
            this.apiKeyGeneradaUnicaVez = res.data?.apiKeyPlanaMostrarUnaSolaVez || null;
            this.kitB2BCorreoEncolado = Boolean(res.data?.kitCorreoEncolado);
            this.emailB2BNotificado = res.data?.emailNotificado || null;
            this.notificaciones.mostrar('exito', 'Llave B2B Rotada', res.mensaje);
            this.operacionCompletada.emit();
            this.cdr.detectChanges();
          },
          error: err => {
            this.guardando = false;
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar(
              'error',
              'Error al rotar x-api-key',
              err?.error?.message || 'Verifica el motivo y el correo electrónico.'
            );
            this.cdr.detectChanges();
          }
        });
      return;
    }

  }

  copiarApiKeyUnicaVez(): void {
    if (!this.apiKeyGeneradaUnicaVez) return;
    void copiarTextoCompatibleHttp(this.apiKeyGeneradaUnicaVez);
    this.apiKeyCopiada = true;
    this.notificaciones.mostrar(
      'exito',
      'Llave x-api-key Copiada',
      'La credencial B2B fue copiada al portapapeles.'
    );
    this.cdr.detectChanges();
  }

  cerrarModal(): void {
    if (!this.guardando) {
      this.close.emit();
    }
  }

  /**
   * Crea (o recupera si ya existe) al usuario directamente en Firebase Authentication
   * usando una instancia secundaria aislada para no cerrar la sesión del Administrador actual.
   */
  private async aprovisionarUsuarioEnFirebaseCliente(
    email: string,
    password: string,
    nombreCompleto: string
  ): Promise<string> {
    const appPrincipal = getApp();
    const nombreAppSecundaria = 'SigahAdminProvisionerApp';
    const appSecundaria =
      getApps().find(a => a.name === nombreAppSecundaria) ||
      initializeApp(appPrincipal.options, nombreAppSecundaria);

    const authSecundario = getAuth(appSecundaria);

    try {
      // 1. Crea el usuario en Firebase Authentication y obtiene su UID real de 28 caracteres
      const credencial = await createUserWithEmailAndPassword(
        authSecundario,
        email,
        password
      );
      await updateProfile(credencial.user, { displayName: nombreCompleto });
      const uidReal = credencial.user.uid;
      await signOut(authSecundario);
      return uidReal;
    } catch (errorFirebase: any) {
      // 2. Si el correo ya había sido creado antes en Firebase Console, recupera su UID iniciando sesión en la instancia secundaria
      if (errorFirebase?.code === 'auth/email-already-in-use') {
        try {
          const credExistente = await signInWithEmailAndPassword(
            authSecundario,
            email,
            password
          );
          const uidExistente = credExistente.user.uid;
          await signOut(authSecundario);
          return uidExistente;
        } catch {
          throw new Error(
            `El correo ${email} ya existe en Firebase Authentication con otra contraseña. Ingresa su contraseña actual para enlazarlo.`
          );
        }
      }
      throw new Error(
        errorFirebase?.message || 'Error al registrar la cuenta en Firebase Authentication.'
      );
    }
  }
}