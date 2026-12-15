import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  HostListener,
  inject,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
} from '../../../../ServiciosActivos/titulacion.service';
import { PersonaService } from '../../../../ServiciosActivos/persona.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';
import { validarCurpMatematicaUi } from '../../../../ConfiguracionesActivas/Utilidades/validador-curp-mx.util';

export type VistaModalRenapo = 'SELECCIONAR_EXPEDIENTE' | 'INSPECTOR_CURP' | 'DICTAMEN_OFICIAL';

@Component({
  selector: 'app-modal-validar-curp-renapo',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-validar-curp-renapo.html',
  styleUrl: './modal-validar-curp-renapo.scss',
  providers: [DatePipe],
})
export class ModalValidarCurpRenapo implements OnChanges {
  @Input() isOpen: boolean = false;
  @Input() tramiteInicial: TramiteTitulacionItem | null = null;
  @Input() listaTramitesActivos: TramiteTitulacionItem[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() curpVerificada = new EventEmitter<{
    numControl: string;
    curp: string;
    resultado: any;
  }>();

  private titulacionService = inject(TitulacionFrontendService);
  private personaService = inject(PersonaService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public vistaActual: VistaModalRenapo = 'INSPECTOR_CURP';
  public animandoVista: boolean = false;

  public tramiteSeleccionado: TramiteTitulacionItem | null = null;
  public terminoFiltro: string = '';

  // Edición y Validación de CURP
  public curpOriginalSistema: string = '';
  public curpEditable: string = '';
  public modoEdicionCurp: boolean = false;
  public guardandoCambioCurp: boolean = false;

  // Control FinOps (100 Tokens / 3 por consulta / 1 consulta diaria por expediente)
  public usarApiRealVerificamex: boolean = false;
  public validandoEnRenapo: boolean = false;
  public resultadoValidacionHoy: any = null;
  public bloqueadoPorCuotaDiaria: boolean = false;

  public finOpsStats = {
    tokensIniciales: 100,
    tokensConsumidos: 0,
    tokensRestantes: 100,
    consultasRestantes: 33,
  };

  private readonly CURP_REGEX = /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/;

  @HostListener('document:keydown.escape')
  onEscapePress(): void {
    if (this.isOpen && !this.validandoEnRenapo && !this.guardandoCambioCurp) {
      if (this.vistaActual === 'SELECCIONAR_EXPEDIENTE' && this.tramiteSeleccionado) {
        this.cambiarVistaConAnimacion('INSPECTOR_CURP');
      } else {
        this.cerrarModal();
      }
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      this.refrescarMetricasFinOps();
      if (!this.listaTramitesActivos || this.listaTramitesActivos.length === 0) {
        this.titulacionService.listarTramitesActivos().subscribe((lista) => {
          this.listaTramitesActivos = lista || [];
          this.inicializarSeleccion();
        });
      } else {
        this.inicializarSeleccion();
      }
    }
  }

  private inicializarSeleccion(): void {
    const objetivo = this.tramiteInicial || this.listaTramitesActivos[0] || null;
    if (objetivo) {
      this.seleccionarTramite(objetivo, false);
    } else {
      this.vistaActual = 'SELECCIONAR_EXPEDIENTE';
    }
    this.cdr.detectChanges();
  }

  private refrescarMetricasFinOps(): void {
    this.finOpsStats = this.titulacionService.obtenerEstadoFinOpsVerificamex();
  }

  cambiarVistaConAnimacion(nuevaVista: VistaModalRenapo): void {
    if (this.vistaActual === nuevaVista) return;
    this.animandoVista = true;
    this.vistaActual = nuevaVista;
    this.cdr.detectChanges();

    setTimeout(() => {
      this.animandoVista = false;
      this.cdr.detectChanges();
    }, 260);
  }

  seleccionarTramite(t: TramiteTitulacionItem, animar: boolean = true): void {
    this.tramiteSeleccionado = t;
    const curpActual = (t.expediente?.persona?.curp || '').trim().toUpperCase();
    this.curpOriginalSistema = curpActual;
    this.curpEditable = curpActual;
    this.modoEdicionCurp = false;

    const numCtrl = t.expediente?.numControl || '';
    const checkHoy = this.titulacionService.yaConsultoCurpHoy(numCtrl);
    this.bloqueadoPorCuotaDiaria = checkHoy.consultadoHoy;
    this.resultadoValidacionHoy = checkHoy.registroPrevio?.respuesta || null;

    this.refrescarMetricasFinOps();

    if (animar) {
      this.cambiarVistaConAnimacion('INSPECTOR_CURP');
    } else {
      this.vistaActual = 'INSPECTOR_CURP';
    }
    this.cdr.detectChanges();
  }

  get tramitesFiltrados(): TramiteTitulacionItem[] {
    if (!this.terminoFiltro.trim()) return this.listaTramitesActivos;
    const q = this.terminoFiltro.trim().toLowerCase();
    return this.listaTramitesActivos.filter((t) => {
      const mat = (t.expediente?.numControl || '').toLowerCase();
      const nom = this.obtenerNombreTitular(t).toLowerCase();
      const curp = (t.expediente?.persona?.curp || '').toLowerCase();
      return mat.includes(q) || nom.includes(q) || curp.includes(q);
    });
  }

  // =========================================================
  // ANATOMÍA VISUAL DE LOS 18 CARACTERES DE LA CURP
  // =========================================================
  get anatomiaCurp(): {
    iniciales: string;
    fechaNac: string;
    sexo: string;
    entidad: string;
    consonantes: string;
    homoclave: string;
  } {
    const c = (this.curpEditable || '').trim().toUpperCase().padEnd(18, '•');
    return {
      iniciales: c.slice(0, 4),
      fechaNac: c.slice(4, 10),
      sexo: c.slice(10, 11),
      entidad: c.slice(11, 13),
      consonantes: c.slice(13, 16),
      homoclave: c.slice(16, 18),
    };
  }

  get curpFormatoValido(): boolean {
    return this.CURP_REGEX.test(this.curpEditable.trim().toUpperCase());
  }

  get esCurpProvisionalFase1(): boolean {
    return this.curpEditable.toUpperCase().includes('0101HDG');
  }

  get curpFueModificada(): boolean {
    return this.curpEditable.trim().toUpperCase() !== this.curpOriginalSistema;
  }

  // =========================================================
  // PASO 1: CORREGIR CURP EN SISTEMA ANTES DE GASTAR TOKENS
  // =========================================================
  activarEdicionCurp(): void {
    this.modoEdicionCurp = !this.modoEdicionCurp;
    if (!this.modoEdicionCurp) {
      this.curpEditable = this.curpOriginalSistema;
    }
    this.cdr.detectChanges();
  }

  // =========================================================
  // PASO 1: PREPARAR CORRECCIÓN DE CURP SIN ROMPER UNIQUE KEY
  // =========================================================
  guardarCorreccionCurpEnSistema(): void {
    if (!this.tramiteSeleccionado || !this.curpFormatoValido) return;

    const nuevaCurp = this.curpEditable.trim().toUpperCase();
    this.curpOriginalSistema = nuevaCurp;

    if (this.tramiteSeleccionado?.expediente?.persona) {
      this.tramiteSeleccionado.expediente.persona.curp = nuevaCurp;
    }

    this.modoEdicionCurp = false;
    this.notificaciones.mostrar(
      'exito',
      'CURP Lista en el Inspector',
      `Se fijó la CURP ${nuevaCurp}. Ahora presiona el botón inferior para validarla y sincronizar PostgreSQL.`,
    );
    this.cdr.detectChanges();
  }

  // =========================================================
  // PASO 2: EJECUTAR VALIDACIÓN VERIFICAMEX (MÁX 1 AL DÍA / EXP)
  // =========================================================
  ejecutarValidacionCurpRenapo(): void {
    if (!this.tramiteSeleccionado || !this.curpFormatoValido || this.validandoEnRenapo) return;

    const numControl = this.tramiteSeleccionado.expediente?.numControl || '';
    const curpAValidar = this.curpEditable.trim().toUpperCase();

    if (this.bloqueadoPorCuotaDiaria && this.resultadoValidacionHoy) {
      this.cambiarVistaConAnimacion('DICTAMEN_OFICIAL');
      return;
    }

    if (this.usarApiRealVerificamex && this.finOpsStats.tokensRestantes < 3) {
      this.notificaciones.mostrar(
        'error',
        'Saldo de Tokens Insuficiente',
        'Cada validación de CURP requiere 3 tokens de Verificamex.',
      );
      return;
    }

    this.validandoEnRenapo = true;
    this.cdr.detectChanges();

    const check = validarCurpMatematicaUi(this.curpEditable);
    if (!check.valida) {
      this.notificaciones.mostrar('error', 'Poka-Yoke FinOps ($0)', check.motivo!);
      return;
    }

    this.titulacionService
      .validarCurpVerificamex(numControl, curpAValidar, this.usarApiRealVerificamex)
      .subscribe({
        next: (res) => {
          this.validandoEnRenapo = false;
          this.resultadoValidacionHoy = res;
          this.bloqueadoPorCuotaDiaria = true;
          this.refrescarMetricasFinOps();

          if (this.tramiteSeleccionado?.expediente && res?.personaActualizada) {
            this.tramiteSeleccionado.expediente.persona = {
              ...this.tramiteSeleccionado.expediente.persona,
              curp: res.personaActualizada.curp,
              nombre: res.personaActualizada.nombre,
              primerApellido: res.personaActualizada.primerApellido,
              segundoApellido: res.personaActualizada.segundoApellido,
            } as any;
          }

          if (
            this.tramiteSeleccionado?.expediente?.titulacion &&
            res?.actaAcreditadaAutomaticamente
          ) {
            this.tramiteSeleccionado.expediente.titulacion.tieneActaNacimiento = true;
          }

          this.cambiarVistaConAnimacion('DICTAMEN_OFICIAL');

          this.notificaciones.mostrar(
            'exito',
            'Identidad Sincronizada con RENAPO',
            res.mensaje || `Datos oficiales actualizados en PostgreSQL para ${numControl}.`,
          );

          this.curpVerificada.emit({
            numControl,
            curp: curpAValidar,
            resultado: res,
          });
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.validandoEnRenapo = false;
          this.notificaciones.mostrar(
            'error',
            'Error en Verificamex RENAPO',
            err?.error?.message ||
              'Verifica la conexión o utiliza el modo Sandbox para pruebas de estrés.',
          );
          this.cdr.detectChanges();
        },
      });
  }

  yaConsultadoHoyItem(t: TramiteTitulacionItem): boolean {
    const mat = t.expediente?.numControl || '';
    return this.titulacionService.yaConsultoCurpHoy(mat).consultadoHoy;
  }

  obtenerIniciales(t: TramiteTitulacionItem | null): string {
    const p = t?.expediente?.persona;
    const n = p?.nombre?.charAt(0) || 'I';
    const a = p?.primerApellido && p.primerApellido !== 'N/A' ? p.primerApellido.charAt(0) : 'T';
    return `${n}${a}`.toUpperCase();
  }

  obtenerNombreTitular(t: TramiteTitulacionItem | null): string {
    const p = (t?.expediente?.persona as any) || {};
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map((v) => (v || '').trim())
        .filter((v) => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Egresado Registrado'
    );
  }

  obtenerCarreraLimpia(t: TramiteTitulacionItem | null): string {
    const c: any = t?.expediente?.carrera;
    if (!c) return 'Ingeniería ITD';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find((cat) => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  cerrarModal(): void {
    if (!this.validandoEnRenapo && !this.guardandoCambioCurp) {
      this.close.emit();
    }
  }
}
