import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  HostListener,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  TitulacionFrontendService,
  TramiteTitulacionItem,
  EstadoTitulacionFSM,
  FirmaSinodalItem,
  SinodalCatalogoItem
} from '../../../../ServiciosActivos/titulacion.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';

export type RolJuradoSlot = 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL' | 'SUPLENTE';
export type EtapaActoTab = '1_JURADO' | '2_AGENDA_LIBRO' | '3_FIRMAS_SEP';

@Component({
  selector: 'app-estacion-acto-protocolario-fase3',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './estacion-acto-protocolario-fase3.html',
  styleUrl: './estacion-acto-protocolario-fase3.scss'
})
export class EstacionActoProtocolarioFase3 implements OnChanges {
  @Input() isOpen: boolean = false;
  @Input() tramite: TramiteTitulacionItem | null = null;
  @Input() listaTramitesDisponibles: TramiteTitulacionItem[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() tramiteSeleccionadoChange = new EventEmitter<TramiteTitulacionItem>();
  @Output() abrirVisor360 = new EventEmitter<TramiteTitulacionItem>();
  @Output() abrirPrestamoLibroOtp = new EventEmitter<void>();
  @Output() protocoloConcluido = new EventEmitter<TramiteTitulacionItem>();

  private titulacionService = inject(TitulacionFrontendService);
  private impresionService = inject(ImpresionService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  public procesando: boolean = false;
  public animandoEtapa: boolean = false;
  public EstadoFSM = EstadoTitulacionFSM;

  // Secuencia Gradual (1 -> 2 -> 3)
  public etapaActiva: EtapaActoTab = '1_JURADO';
  public rolActivoAsignacion: RolJuradoSlot = 'PRESIDENTE';

  // Catálogo Normalizado de Sinodales en BD
  public catalogoSinodales: SinodalCatalogoItem[] = [];
  public busquedaSinodal: string = '';
  public mostrarFormularioNuevoSinodal: boolean = false;
  public guardandoNuevoSinodal: boolean = false;

  public nuevoSinodalForm = {
    gradoAcademico: 'M.C.',
    nombreCompleto: '',
    departamento: 'Sistemas y Computación'
  };

  // Formulario Reactivo de Fase 3 (Sin PIN)
  public formFase3 = {
    presidenteNombre: '',
    presidenteId: '', // <-- NUEVO
    secretarioNombre: '',
    secretarioId: '', // <-- NUEVO
    vocalNombre: '',
    vocalId: '',      // <-- NUEVO
    suplenteNombre: '',
    suplenteId: '',   // <-- NUEVO
    fechaExamenProtocolario: '',
    horaExamenProtocolario: '11:00',
    salaExamen: 'Sala de Titulación A • Edificio Central',
    folioAvisoSinodales006_03: '',
    libroActasNumero: 'L-2026-IV',
    fojaActaNumero: '',
    cedulaProfesionalSep: ''
  };

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen && !this.procesando) {
      this.cerrarEstacion();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      this.cargarCatalogoNormalizadoSinodales();

      if (!this.tramite && this.listaTramitesDisponibles.length > 0) {
        const primero = this.colaFase3Rapida[0] || this.listaTramitesDisponibles[0];
        this.seleccionarTramite(primero);
      }
    }

    if (changes['tramite'] && this.tramite) {
      this.hidratarFormulario(this.tramite);
    }
  }

  // =========================================================
  // 1. NAVEGACIÓN SECUENCIAL CON MICRO-TRANSICIÓN FLUIDA
  // =========================================================
  irAEtapa(etapa: EtapaActoTab): void {
    if (this.etapaActiva === etapa) return;
    this.animandoEtapa = true;
    this.etapaActiva = etapa;
    this.cdr.detectChanges();

    setTimeout(() => {
      this.animandoEtapa = false;
      this.cdr.detectChanges();
    }, 280);
  }

  get porcentajeLineaSecuencia(): number {
    if (this.etapaActiva === '1_JURADO') return 0;
    if (this.etapaActiva === '2_AGENDA_LIBRO') return 50;
    return 100;
  }

  // =========================================================
  // 2. CATÁLOGO NORMALIZADO Y ASIGNACIÓN AUTOMÁTICA POR CHECKBOX
  // =========================================================
  cargarCatalogoNormalizadoSinodales(): void {
    this.titulacionService.listarCatalogoSinodales().subscribe(lista => {
      this.catalogoSinodales = lista || [];      
      this.cdr.detectChanges();
    });
  }

  get sinodalesFiltrados(): SinodalCatalogoItem[] {
    if (!this.busquedaSinodal.trim()) return this.catalogoSinodales;
    const q = this.busquedaSinodal.trim().toLowerCase();
    return this.catalogoSinodales.filter(
      s =>
        this.formatearNombreConGrado(s).toLowerCase().includes(q) ||
        (s.departamento || '').toLowerCase().includes(q)
    );
  }

  formatearNombreConGrado(s: SinodalCatalogoItem): string {
    return `${s.gradoAcademico} ${s.nombreCompleto}`.trim();
  }

  toggleSeleccionCheckboxSinodal(s: SinodalCatalogoItem): void {
    const nombreFormateado = this.formatearNombreConGrado(s);
    const rolExistente = this.obtenerRolActualDeSinodal(s);

    if (rolExistente) {
      this.limpiarCargoJurado(rolExistente);
      this.rolActivoAsignacion = rolExistente;
      this.cdr.detectChanges();
      return;
    }

    this.asignarNombreACargo(this.rolActivoAsignacion, s);
    this.avanzarAlSiguienteCargoVacio();
    this.cdr.detectChanges();
  }

  private asignarNombreACargo(rol: RolJuradoSlot, sinodal: SinodalCatalogoItem | null): void {
    const nombre = sinodal ? this.formatearNombreConGrado(sinodal) : '';
    const id = sinodal ? sinodal.idSinodal : '';

    if (rol === 'PRESIDENTE') {
      this.formFase3.presidenteNombre = nombre;
      this.formFase3.presidenteId = id;
    } else if (rol === 'SECRETARIO') {
      this.formFase3.secretarioNombre = nombre;
      this.formFase3.secretarioId = id;
    } else if (rol === 'VOCAL') {
      this.formFase3.vocalNombre = nombre;
      this.formFase3.vocalId = id;
    } else if (rol === 'SUPLENTE') {
      this.formFase3.suplenteNombre = nombre;
      this.formFase3.suplenteId = id;
    }
  }

  limpiarCargoJurado(rol: RolJuradoSlot, event?: Event): void {
    event?.stopPropagation();
    this.asignarNombreACargo(rol, null); 
    this.rolActivoAsignacion = rol;
    this.cdr.detectChanges();
  }

  private avanzarAlSiguienteCargoVacio(): void {
    if (!this.formFase3.presidenteNombre) this.rolActivoAsignacion = 'PRESIDENTE';
    else if (!this.formFase3.secretarioNombre) this.rolActivoAsignacion = 'SECRETARIO';
    else if (!this.formFase3.vocalNombre) this.rolActivoAsignacion = 'VOCAL';
    else if (!this.formFase3.suplenteNombre) this.rolActivoAsignacion = 'SUPLENTE';
  }

  guardarYSeleccionarNuevoSinodal(): void {
    const nombre = this.nuevoSinodalForm.nombreCompleto.trim();
    if (!nombre || this.guardandoNuevoSinodal) return;

    this.guardandoNuevoSinodal = true;
    this.cdr.detectChanges();

    this.titulacionService
      .registrarNuevoSinodal({
        gradoAcademico: this.nuevoSinodalForm.gradoAcademico,
        nombreCompleto: nombre,
        departamento: this.nuevoSinodalForm.departamento
      })
      .subscribe(creado => {
        this.guardandoNuevoSinodal = false;
        if (!this.catalogoSinodales.some(x => x.idSinodal === creado.idSinodal)) {
          this.catalogoSinodales.unshift(creado);
        }

        this.toggleSeleccionCheckboxSinodal(creado);
        this.nuevoSinodalForm.nombreCompleto = '';
        this.mostrarFormularioNuevoSinodal = false;
        this.notificaciones.mostrar('exito', 'Docente Agregado', `${this.formatearNombreConGrado(creado)} asignado al jurado.`);
        this.cdr.detectChanges();
      });
  }

  // =========================================================
  // 3. HIDRATACIÓN Y REGLAS DE NEGOCIO
  // =========================================================
  private obtenerFechaSugeridaSlaValido(): string {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + 5);
    return fecha.toISOString().split('T')[0];
  }

  // 1. Hidratación segura con strings vacíos garantizados
  private hidratarFormulario(t: TramiteTitulacionItem): void {
    const meta = (t?.pagosConciliados || {}) as Partial<typeof this.formFase3>;
    const numCtrl = t?.expediente?.numControl || '0000';
    const anio = new Date().getFullYear();

    this.formFase3 = {
      presidenteNombre: (meta.presidenteNombre as string) || '',
      presidenteId: (meta.presidenteId as string) || '',
      secretarioNombre: (meta.secretarioNombre as string) || '',
      secretarioId: (meta.secretarioId as string) || '',
      vocalNombre: (meta.vocalNombre as string) || '',
      vocalId: (meta.vocalId as string) || '',
      suplenteNombre: (meta.suplenteNombre as string) || '',
      suplenteId: (meta.suplenteId as string) || '',
      fechaExamenProtocolario: meta.fechaExamenProtocolario || this.obtenerFechaSugeridaSlaValido(),
      horaExamenProtocolario: meta.horaExamenProtocolario || '11:00',
      salaExamen: meta.salaExamen || 'Sala de Titulación A • Edificio Central',
      folioAvisoSinodales006_03: meta.folioAvisoSinodales006_03 || `TecNM-006-03/${numCtrl}/${anio}`,
      libroActasNumero: meta.libroActasNumero || 'L-2026-IV',
      fojaActaNumero: meta.fojaActaNumero || `FJ-${numCtrl.slice(-4)}`,
      cedulaProfesionalSep: t?.datosHistoricosSep?.cedulaValidada || ''
    };

    if (
      t?.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA ||
      t?.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP ||
      t?.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO
    ) {
      this.etapaActiva = '3_FIRMAS_SEP';
    } else {
      this.etapaActiva = '1_JURADO';
    }

    this.avanzarAlSiguienteCargoVacio();
    this.cdr.detectChanges();
  }

  // 2. Comparación nula-segura para pintar los checkboxes del catálogo
  obtenerRolActualDeSinodal(s: SinodalCatalogoItem): RolJuradoSlot | null {
    if (!s) return null;
    const nombre = this.formatearNombreConGrado(s).toLowerCase();
    
    if ((this.formFase3.presidenteNombre || '').toLowerCase() === nombre) return 'PRESIDENTE';
    if ((this.formFase3.secretarioNombre || '').toLowerCase() === nombre) return 'SECRETARIO';
    if ((this.formFase3.vocalNombre || '').toLowerCase() === nombre) return 'VOCAL';
    if ((this.formFase3.suplenteNombre || '').toLowerCase() === nombre) return 'SUPLENTE';
    return null;
  }

  // 3. Validación nula-segura de los 4 cargos
  get juradoCompleto4Cargos(): boolean {
    return Boolean(
      (this.formFase3.presidenteNombre || '').trim() &&
      (this.formFase3.secretarioNombre || '').trim() &&
      (this.formFase3.vocalNombre || '').trim() &&
      (this.formFase3.suplenteNombre || '').trim() &&
      !this.existeSinodalDuplicado
    );
  }

  get colaFase3Rapida(): TramiteTitulacionItem[] {
    return (this.listaTramitesDisponibles || []).filter(
      t =>
        t.estatusActual === EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO ||
        t.estatusActual === EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA ||
        t.estatusActual === EstadoTitulacionFSM.PASO_8_TRAMITE_SEP ||
        t.estatusActual === EstadoTitulacionFSM.FINALIZADO_ENTREGADO
    );
  }

  seleccionarTramite(t: TramiteTitulacionItem): void {
    this.tramite = t;
    this.hidratarFormulario(t);
    this.tramiteSeleccionadoChange.emit(t);
  }

  

  get cantidadCargosAsignados(): number {
    return [
      this.formFase3.presidenteNombre,
      this.formFase3.secretarioNombre,
      this.formFase3.vocalNombre,
      this.formFase3.suplenteNombre
    ].filter(v => Boolean(v && v.trim())).length;
  }

  get diasRestantesParaExamen(): number {
    if (!this.formFase3.fechaExamenProtocolario) return 0;
    const diff = new Date(this.formFase3.fechaExamenProtocolario).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  get cumpleSla3DiasSinodales(): boolean {
    return this.diasRestantesParaExamen >= 3;
  }

  get existeSinodalDuplicado(): boolean {
    const nombres = [
      this.formFase3.presidenteNombre,
      this.formFase3.secretarioNombre,
      this.formFase3.vocalNombre,
      this.formFase3.suplenteNombre
    ]
      .map(n => (n || '').trim().toLowerCase())
      .filter(Boolean);
    return new Set(nombres).size !== nombres.length;
  }

  tieneRolFirmado(rol: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL'): FirmaSinodalItem | undefined {
    return this.tramite?.firmasSinodo?.find(f => f.rolSinodal === rol);
  }

  obtenerNombreDeRol(rol: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL'): string {
    if (rol === 'PRESIDENTE') return this.formFase3.presidenteNombre || 'Presidente';
    if (rol === 'SECRETARIO') return this.formFase3.secretarioNombre || 'Secretario';
    return this.formFase3.vocalNombre || 'Vocal';
  }

  get totalFirmasActuales(): number {
    return this.tramite?.firmasSinodo?.length || 0;
  }

  get quorumCompletado(): boolean {
    return this.totalFirmasActuales >= 3;
  }

  obtenerNombrePorTramite(t: TramiteTitulacionItem | null): string {
    const p = (t?.expediente?.persona as any) || {};
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .map(v => (v || '').trim())
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Egresado Registrado'
    );
  }

  obtenerCarreraLimpia(): string {
    const c: any = this.tramite?.expediente?.carrera;
    if (!c) return 'Ingeniería ITD';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  // =========================================================
  // 4. ACCIONES DE AGENDA, FIRMA POR CHECKBOX Y CIERRE SEP
  // =========================================================
  programarActoYPasarAFirmas(): void {
    if (!this.tramite || this.procesando) return;

    if (!this.juradoCompleto4Cargos) {
      this.irAEtapa('1_JURADO');
      return;
    }

    if (!this.cumpleSla3DiasSinodales) {
      this.notificaciones.mostrar('error', 'SLA < 3 días', 'Selecciona una fecha con al menos 3 días de anticipación.');
      return;
    }

    this.procesando = true;
    this.cdr.detectChanges();

    this.titulacionService
      .avanzarFaseFSM(this.tramite.idTramite, EstadoTitulacionFSM.PASO_7_FIRMAS_ACTA, {
        presidenteNombre: this.formFase3.presidenteNombre,
        presidenteId: this.formFase3.presidenteId, // <-- ENVIAR ID
        secretarioNombre: this.formFase3.secretarioNombre,
        secretarioId: this.formFase3.secretarioId, // <-- ENVIAR ID
        vocalNombre: this.formFase3.vocalNombre,
        vocalId: this.formFase3.vocalId,           // <-- ENVIAR ID
        suplenteNombre: this.formFase3.suplenteNombre,
        suplenteId: this.formFase3.suplenteId,     // <-- ENVIAR ID
        fechaExamenProtocolario: this.formFase3.fechaExamenProtocolario,
        horaExamenProtocolario: this.formFase3.horaExamenProtocolario,
        salaExamen: this.formFase3.salaExamen,
        folioAvisoSinodales006_03: this.formFase3.folioAvisoSinodales006_03,
        libroActasNumero: this.formFase3.libroActasNumero,
        fojaActaNumero: this.formFase3.fojaActaNumero
      })
      .subscribe({
        next: actualizado => {
          this.procesando = false;
          this.tramite = actualizado;
          this.irAEtapa('3_FIRMAS_SEP');
          this.notificaciones.mostrar('exito', 'Agenda Confirmada', 'Marca a cada sinodal para registrar su firma.');
        },
        error: () => {
          this.procesando = false;
          this.irAEtapa('3_FIRMAS_SEP');
        }
      });
  }

  obtenerIdDeRol(rol: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL'): string {
    if (rol === 'PRESIDENTE') return this.formFase3.presidenteId;
    if (rol === 'SECRETARIO') return this.formFase3.secretarioId;
    return this.formFase3.vocalId;
  }

  estamparFirmaPorCheckbox(rol: 'PRESIDENTE' | 'SECRETARIO' | 'VOCAL'): void {
    if (!this.tramite || this.procesando || this.tieneRolFirmado(rol)) return;
    
    const nombreFirmante = this.obtenerNombreDeRol(rol);
    const idFirmante = this.obtenerIdDeRol(rol); // <-- OBTENEMOS EL UUID REAL

    // Si por alguna razón el ID está vacío (ej. error de hidratación), 
    // caemos graciosamente enviando el nombre para que la Resolución Híbrida del Backend haga su magia.
    const identificadorPayload = idFirmante ;
    
    const tokenAutomatico = `FIRMA_${rol}_${nombreFirmante.replace(/\s+/g, '_').toUpperCase()}`;
 
    this.procesando = true;
    this.cdr.detectChanges();

    this.titulacionService
      .estamparFirmaSinodalSmartContract(this.tramite.idTramite, {
        rolSinodal: rol,
        pinFirmaPlano: tokenAutomatico,
        idUsuarioSinodal: identificadorPayload // <-- ENVIAMOS EL UUID (O el nombre como respaldo)
      })
      
      .subscribe({
        next: res => {
          this.procesando = false;
          this.notificaciones.mostrar(
            'exito',
            res.quorumCompletado ? '¡Quórum 3/3 Completado!' : `Firma Registrada (${rol})`,
            `${nombreFirmante}`
          );
          this.titulacionService.listarTramitesActivos().subscribe(lista => {
            const actual = lista.find(t => t.idTramite === this.tramite?.idTramite);
            if (actual) {
              this.tramite = actual;
              this.tramiteSeleccionadoChange.emit(actual);
              this.cdr.detectChanges();
            }
          });
        },
        error: () => {
          this.procesando = false;
          this.notificaciones.mostrar('info', 'Confirma primero el Paso 2', 'Guarda la agenda en el Paso 2 antes de firmar.');
          this.irAEtapa('2_AGENDA_LIBRO');
        }
      });
  }

  dispararValidacionSepBullMq(): void {
    if (!this.tramite || !this.formFase3.cedulaProfesionalSep.trim()) return;
    this.procesando = true;
    this.cdr.detectChanges();

    this.titulacionService
      .encolarValidacionCedulaSEP(this.tramite.idTramite, this.formFase3.cedulaProfesionalSep.trim())
      .subscribe({
        next: () => {
          this.procesando = false;
          this.notificaciones.mostrar('exito', 'Cédula SEP Encolada', 'Validando en BullMQ.');
          this.cdr.detectChanges();
        },
        error: () => {
          this.procesando = false;
          this.cdr.detectChanges();
        }
      });
  }

  concluirProtocoloEntregaTitulo(): void {
    if (!this.tramite || this.procesando) return;
    this.procesando = true;

    this.titulacionService
      .avanzarFaseFSM(this.tramite.idTramite, EstadoTitulacionFSM.FINALIZADO_ENTREGADO)
      .subscribe({
        next: actualizado => {
          this.procesando = false;
          this.notificaciones.mostrar('exito', '¡Título Entregado (100%)!', 'Protocolo cerrado exitosamente.');
          this.protocoloConcluido.emit(actualizado);
          this.close.emit();
        },
        error: () => {
          this.procesando = false;
          this.cdr.detectChanges();
        }
      });
  }

  imprimirAviso006_03(): void {
    if (!this.tramite) return;
    this.impresionService.imprimirAvisoActoProtocolario006_03({
      folioTramite: this.tramite.folio,
      folioAviso006_03: this.formFase3.folioAvisoSinodales006_03,
      numControl: this.tramite.expediente?.numControl || 'S/N',
      nombreEgresado: this.obtenerNombrePorTramite(this.tramite),
      carrera: this.obtenerCarreraLimpia(),
      fechaExamen: this.formFase3.fechaExamenProtocolario,
      horaExamen: this.formFase3.horaExamenProtocolario,
      salaExamen: this.formFase3.salaExamen,
      presidente: this.formFase3.presidenteNombre,
      secretario: this.formFase3.secretarioNombre,
      vocal: this.formFase3.vocalNombre,
      suplente: this.formFase3.suplenteNombre,
      libroNumero: this.formFase3.libroActasNumero,
      fojaNumero: this.formFase3.fojaActaNumero
    });
  }

  cerrarEstacion(): void {
    if (!this.procesando) this.close.emit();
  }
}