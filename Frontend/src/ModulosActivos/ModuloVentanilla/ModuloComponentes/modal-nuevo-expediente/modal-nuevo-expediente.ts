import {
  Component,
  EventEmitter,
  Input,
  Output,
  ChangeDetectorRef,
  HostListener,
  inject,
  OnInit,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { switchMap, catchError } from 'rxjs/operators';

import {
  validarAperturaRapidaExpediente,
  validarEvolucionExpediente,
} from '../../../../ConfiguracionesActivas/Utilidades/validadores-sigah-zod.util';

import {
  CATALOGO_CARRERAS_ITD,
  CATALOGO_NIVELES_ITD,
  CATALOGO_ESTATUS_EXPEDIENTE_ITD,
  CatalogoCarrera,
  CatalogoNivelAcademico,
  CatalogoEstatusExpediente,
  CrearPersonaDTO,
  CrearExpedienteDTO,
  Expediente,
} from '../../../../ModelosActivos/ModelosAplicacion.model';
import { PersonaService } from '../../../../ServiciosActivos/persona.service';
import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { BorradorFormularioService } from '../../../../ServiciosActivos/borrador-formulario.service';
import {
  validarCurpMatematicaUi,
  DiagnosticoCurpUi,
} from '../../../../ConfiguracionesActivas/Utilidades/validador-curp-mx.util';

declare var webkitSpeechRecognition: any;

export type PestanaCompletarUcd = 'IDENTIDAD' | 'TRAYECTORIA' | 'TITULACION';
export type OrigenIdentidadTipo = 'NACIONAL_CON_CURP' | 'HISTORICO_SIN_CURP' | 'EXTRANJERO';

@Component({
  selector: 'app-modal-nuevo-expediente',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-nuevo-expediente.html',
  styleUrls: ['./modal-nuevo-expediente.scss'],
})
export class ModalNuevoExpediente implements OnInit {
  // Si llega null -> Modo "Apertura Rápida".
  // Si llega con datos -> Modo "Completar Expediente y Titulación (UCD)".
  @Input() expedienteExistente: Expediente | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() expedienteCreado = new EventEmitter<any>();
  @Output() save = new EventEmitter<any>();
  @ViewChild('inputMatricula') inputMatricula!: ElementRef<HTMLInputElement>;

  private cdr = inject(ChangeDetectorRef);
  private personaService = inject(PersonaService);
  private expedienteService = inject(ExpedienteService);
  private notificaciones = inject(NotificacionesService);
  private borradorService = inject(BorradorFormularioService);

  carreras: CatalogoCarrera[] = CATALOGO_CARRERAS_ITD;
  niveles: CatalogoNivelAcademico[] = CATALOGO_NIVELES_ITD;
  estatusLista: CatalogoEstatusExpediente[] = CATALOGO_ESTATUS_EXPEDIENTE_ITD;

  opcionesModalidad = [
    { valor: 'PRESENCIAL', etiqueta: 'Presencial', icono: 'bi-building' },
    { valor: 'VIRTUAL', etiqueta: 'Virtual', icono: 'bi-laptop' },
    { valor: 'A DISTANCIA', etiqueta: 'Educación a Distancia', icono: 'bi-globe-americas' },
  ];

  // Control de dirección de transición entre paneles del modo Completar
  private readonly ordenPestanas: PestanaCompletarUcd[] = [
    'IDENTIDAD',
    'TRAYECTORIA',
    'TITULACION',
  ];
  public direccionPanel: 'adelante' | 'atras' = 'adelante';
  private readonly CIRCUNFERENCIA_ANILLO = 2 * Math.PI * 25; // r = 25 -> 157.08

  expediente = {
    // 1. Captura Rápida
    matricula: '',
    nombre: '',
    apellidos: '',
    idCarrera: 1,
    modalidad: 'PRESENCIAL',
    observaciones: '',

    // 2. Procedencia Externa
    origenExterno: false,
    motivoIngreso: '',
    tecnologicoOrigen: '',

    // 3. Completar Expediente
    curpOficial: '',
    curpOriginal: '',
    rfc: '',
    genero: 'M' as 'M' | 'F' | 'O',
    idNivel: 2,
    idEstatus: 1,
    generacion: '',
    folioDigital: '',
    fechaEgreso: '',

    // 4. Checklist de 9 Requisitos de Titulación
    titulacion: {
      tieneActaNacimiento: false,
      tieneCertificadoPrepa: false,
      tieneCertificadoLicenciatura: false,
      tieneTitulo: false,
      tieneCedula: false,
      inglesB1: false,
      actividadesComplementarias: false,
      servicioSocial: false,
      residenciaProfesional: false,
      fechaTitulacion: '',
    },
  };

  // Estado UCD del Modo Completar
  pestanaCompletar: PestanaCompletarUcd = 'IDENTIDAD';
  origenIdentidad: OrigenIdentidadTipo = 'NACIONAL_CON_CURP';
  documentoAlterno: string = '';
  diagnosticoCurp: DiagnosticoCurpUi | null = null;
  borradorRecuperado: boolean = false;
  formularioModificado: boolean = false;

  // Estados Operativos
  guardando: boolean = false;
  mostrarMotivoTraslado: boolean = false;
  modoRafaga60k: boolean = false;
  contadorSesion: number = 0;

  pasoActualGuardado: 0 | 1 | 2 | 3 = 0;
  mensajeProgresoActual: string = '';
  ultimoExpedienteRegistrado: string = '';

  escuchandoVoz: boolean = false;
  private recognition: any;

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    if (!this.guardando) {
      this.intentarCerrarModal();
    }
  }

  get esModoCompletar(): boolean {
    return this.expedienteExistente !== null;
  }

  private get claveBorrador(): string {
    return this.expedienteExistente
      ? `completar_exp_${this.expedienteExistente.numControl}`
      : 'apertura_rapida_exp';
  }

  get porcentajeTitulacion(): number {
    const t = this.expediente.titulacion;
    const requisitos = [
      t.tieneActaNacimiento,
      t.tieneCertificadoPrepa,
      t.tieneCertificadoLicenciatura,
      t.tieneTitulo,
      t.tieneCedula,
      t.inglesB1,
      t.actividadesComplementarias,
      t.servicioSocial,
      t.residenciaProfesional,
    ];
    return Math.round((requisitos.filter(Boolean).length / requisitos.length) * 100);
  }

  get identidadCompletaUcd(): boolean {
    if (this.origenIdentidad === 'NACIONAL_CON_CURP') {
      return Boolean(this.diagnosticoCurp?.valida);
    }
    return Boolean(this.documentoAlterno.trim() || this.expediente.nombre.trim());
  }

  get trayectoriaCompletaUcd(): boolean {
    return Boolean(
      this.expediente.folioDigital?.trim() &&
      this.expediente.generacion?.trim() &&
      this.expediente.idEstatus,
    );
  }

  get porcentajeCompletitudIntegral(): number {
    let puntos = 0;
    if (this.identidadCompletaUcd) puntos += 30;
    if (this.expediente.folioDigital?.trim() && this.expediente.generacion?.trim()) puntos += 25;
    if (this.expediente.idEstatus) puntos += 15;
    puntos += Math.round(this.porcentajeTitulacion * 0.3);
    return Math.min(100, puntos);
  }

  ngOnInit(): void {
    this.inicializarReconocimientoVoz();

    if (this.expedienteExistente) {
      this.cargarExpedienteParaCompletar(this.expedienteExistente);
      this.restaurarBorradorSiExiste();
    }
  }

  private cargarExpedienteParaCompletar(exp: Expediente): void {
    this.modoRafaga60k = false;
    const p: any = exp.persona;
    const t = exp.titulacion;
    const apellidosUnidos = `${p?.primerApellido || ''} ${p?.segundoApellido || ''}`.trim();

    this.expediente = {
      ...this.expediente,
      matricula: exp.numControl,
      nombre: p?.nombre || '',
      apellidos: apellidosUnidos === 'N/A' ? '' : apellidosUnidos,
      idCarrera:
        typeof exp.carrera === 'object'
          ? exp.carrera?.idCarrera
          : this.expedienteService.resolverIdCarrera(exp.carrera),
      modalidad: exp.modalidad || 'PRESENCIAL',
      observaciones: exp.observaciones || '',
      curpOficial: p?.curp || '',
      curpOriginal: p?.curp || '',
      rfc: p?.rfc || '',
      genero: (p?.genero as 'M' | 'F' | 'O') || 'M',
      idNivel: typeof exp.nivelAcademico === 'object' ? exp.nivelAcademico?.idNivel : 2,
      idEstatus: this.resolverIdEstatusInicial(exp.estatus),
      generacion: exp.generacion || '',
      folioDigital: exp.folioDigital || `FD-${exp.numControl}`,
      fechaEgreso: exp.fechaEgreso ? String(exp.fechaEgreso).split('T')[0] : '',
      titulacion: {
        tieneActaNacimiento: !!t?.tieneActaNacimiento,
        tieneCertificadoPrepa: !!t?.tieneCertificadoPrepa,
        tieneCertificadoLicenciatura: !!t?.tieneCertificadoLicenciatura,
        tieneTitulo: !!t?.tieneTitulo,
        tieneCedula: !!t?.tieneCedula,
        inglesB1: !!t?.inglesB1,
        actividadesComplementarias: !!t?.actividadesComplementarias,
        servicioSocial: !!t?.servicioSocial,
        residenciaProfesional: !!t?.residenciaProfesional,
        fechaTitulacion: t?.fechaTitulacion ? String(t.fechaTitulacion).split('T')[0] : '',
      },
    };

    // Detectar origen de identidad (excel histórico sin CURP vs nacional con CURP)
    const origenBd = p?.origenIdentidad as OrigenIdentidadTipo | undefined;
    if (origenBd === 'HISTORICO_SIN_CURP' || origenBd === 'EXTRANJERO') {
      this.origenIdentidad = origenBd;
    } else if (!p?.curp) {
      this.origenIdentidad = 'HISTORICO_SIN_CURP';
    } else {
      this.origenIdentidad = 'NACIONAL_CON_CURP';
    }

    this.documentoAlterno = p?.documentoAlterno || '';
    this.validarMatricula();
    this.evaluarCurpEnVivo(false); // Evaluación inicial sin marcar dirty
    this.formularioModificado = false;
    this.cdr.detectChanges();
  }

  private resolverIdEstatusInicial(estatus: any): number {
    if (typeof estatus === 'object' && estatus?.idEstatus) return Number(estatus.idEstatus);
    const txt = String(estatus || '').toUpperCase();
    if (txt.includes('BAJA')) return 3;
    if (txt.includes('CONCENTRA')) return 2;
    return 1;
  }

  private restaurarBorradorSiExiste(): void {
    const borrador = this.borradorService.recuperar<{
      expediente: ModalNuevoExpediente['expediente'];
      origenIdentidad: OrigenIdentidadTipo;
      documentoAlterno: string;
    }>(this.claveBorrador);

    if (!borrador?.datos) return;

    this.expediente = {
      ...this.expediente,
      ...borrador.datos.expediente,
      titulacion: {
        ...this.expediente.titulacion,
        ...(borrador.datos.expediente?.titulacion || {}),
      },
    };
    this.origenIdentidad = borrador.datos.origenIdentidad || this.origenIdentidad;
    this.documentoAlterno = borrador.datos.documentoAlterno ?? this.documentoAlterno;
    this.borradorRecuperado = true;
    this.formularioModificado = true;
    this.evaluarCurpEnVivo(false);
    this.cdr.detectChanges();
  }

  // =========================================================
  // UTILIDADES UCD: BORRADOR, POKA-YOKE CURP Y CHECKLIST
  // =========================================================
  evaluarCurpEnVivo(marcarCambio = true): void {
    this.expediente.curpOficial = (this.expediente.curpOficial || '').trim().toUpperCase();
    if (!this.expediente.curpOficial) {
      this.diagnosticoCurp = null;
    } else {
      this.diagnosticoCurp = validarCurpMatematicaUi(this.expediente.curpOficial);
      // Inferencia Poka-Yoke de género desde pos. 11 de la CURP
      const sexoPos11 = this.expediente.curpOficial[10];
      if (sexoPos11 === 'H') this.expediente.genero = 'M';
      else if (sexoPos11 === 'M') this.expediente.genero = 'F';
    }
    if (marcarCambio) {
      this.marcarCambioYGuardarBorrador();
    }
  }

  cambiarOrigenIdentidad(nuevoOrigen: OrigenIdentidadTipo): void {
    this.origenIdentidad = nuevoOrigen;
    this.marcarCambioYGuardarBorrador();
  }

  marcarCambioYGuardarBorrador(): void {
    this.formularioModificado = true;
    if (this.esModoCompletar && !this.guardando) {
      this.borradorService.guardar(this.claveBorrador, {
        expediente: this.expediente,
        origenIdentidad: this.origenIdentidad,
        documentoAlterno: this.documentoAlterno,
      });
    }
  }

  descartarBorrador(): void {
    this.borradorService.limpiar(this.claveBorrador);
    this.borradorRecuperado = false;
    if (this.expedienteExistente) {
      this.cargarExpedienteParaCompletar(this.expedienteExistente);
    }
    this.notificaciones.mostrar(
      'info',
      'Borrador Descartado',
      'Se restauraron los datos guardados en PostgreSQL.',
    );
  }

  marcarRequisitosBase(activar: boolean): void {
    this.expediente.titulacion.tieneActaNacimiento = activar;
    this.expediente.titulacion.tieneCertificadoPrepa = activar;
    this.expediente.titulacion.tieneCertificadoLicenciatura = activar;
    this.expediente.titulacion.servicioSocial = activar;
    this.expediente.titulacion.residenciaProfesional = activar;
    this.expediente.titulacion.inglesB1 = activar;
    this.expediente.titulacion.actividadesComplementarias = activar;
    this.marcarCambioYGuardarBorrador();
  }

  seleccionarModalidad(valorModalidad: string): void {
    this.expediente.modalidad = valorModalidad;
    this.cdr.detectChanges();
  }

  // =========================================================
  // 1. VALIDACIÓN DE MATRÍCULA NATIVA ITD ('04') Y GENERACIÓN
  // =========================================================
  validarMatricula(): void {
    const mat = this.expediente.matricula.trim().toUpperCase();
    this.expediente.matricula = mat;

    const soloDigitos = mat.replace(/\D/g, '');
    if (soloDigitos.length >= 4) {
      const anioCorto = parseInt(soloDigitos.substring(0, 2), 10);
      const codigoTec = soloDigitos.substring(2, 4);

      this.mostrarMotivoTraslado = codigoTec !== '04';
      this.expediente.origenExterno = this.mostrarMotivoTraslado;

      if (!this.mostrarMotivoTraslado) {
        this.expediente.tecnologicoOrigen = '';
        this.expediente.motivoIngreso = '';
      }

      if (!this.esModoCompletar || !this.expediente.generacion) {
        const anioInicio = anioCorto <= 30 ? 2000 + anioCorto : 1900 + anioCorto;
        this.expediente.generacion = `${anioInicio}-${anioInicio + 4}`;
      }
    } else {
      this.mostrarMotivoTraslado = false;
      if (!this.esModoCompletar) {
        this.expediente.generacion = '';
      }
    }
    this.cdr.detectChanges();
  }

  // =========================================================
  // 2. GUARDADO (APERTURA RÁPIDA VS COMPLETAR EXPEDIENTE)
  // =========================================================
  guardar(): void {
    if (this.guardando) return;
    if (this.esModoCompletar) {
      this.guardarActualizacionEvolutiva();
    } else {
      this.guardarNuevoExpedienteRapido();
    }
  }

  private guardarNuevoExpedienteRapido(): void {
    const matriculaLimpia = this.expediente.matricula.trim().toUpperCase();
    const validacion = validarAperturaRapidaExpediente({
      matricula: matriculaLimpia,
      nombre: this.expediente.nombre,
      apellidos: this.expediente.apellidos,
      idCarrera: Number(this.expediente.idCarrera),
      modalidad: this.expediente.modalidad,
      observaciones: this.expediente.observaciones,
      mostrarMotivoTraslado: this.mostrarMotivoTraslado,
      motivoIngreso: this.expediente.motivoIngreso,
      tecnologicoOrigen: this.expediente.tecnologicoOrigen,
    });

    if (!validacion.valido) {
      this.notificaciones.mostrar('error', 'Validación de Expediente', validacion.errores[0]);
      return;
    }

    this.guardando = true;
    this.ultimoExpedienteRegistrado = '';
    this.pasoActualGuardado = 1;
    this.mensajeProgresoActual = `Paso 1 de 2: Registrando identidad de ${this.expediente.nombre.trim()}...`;
    this.cdr.detectChanges();

    const { primerApellido, segundoApellido } = this.separarApellidos(this.expediente.apellidos);
    const curpProvisional = this.generarCurpProvisionalUnica(
      this.expediente.nombre,
      primerApellido,
      segundoApellido,
      matriculaLimpia,
    );

    const payloadPersona: CrearPersonaDTO = {
      curp: curpProvisional,
      nombre: this.expediente.nombre.trim(),
      primerApellido,
      segundoApellido: segundoApellido || undefined,
      genero: 'M',
    };

    this.personaService
      .asegurarIdentidadPorCurp(payloadPersona)
      .pipe(
        switchMap((personaCreada) => {
          this.pasoActualGuardado = 2;
          this.mensajeProgresoActual = `Paso 2 de 2: Creando expediente académico ${matriculaLimpia} (${this.expediente.modalidad})...`;
          this.cdr.detectChanges();

          const payloadExpediente: CrearExpedienteDTO = {
            numControl: matriculaLimpia,
            idPersona: personaCreada.idPersona,
            idCarrera: Number(this.expediente.idCarrera),
            idNivel: 2,
            idEstatus: 1,
            folioDigital: `FD-${matriculaLimpia}`,
            generacion: this.expediente.generacion?.trim() || undefined,
            modalidad: this.expediente.modalidad,
          };

          return this.expedienteService.crearExpediente(payloadExpediente);
        }),
      )
      .subscribe({
        next: (respuesta) => {
          this.guardando = false;
          this.formularioModificado = false;
          this.contadorSesion++;
          this.pasoActualGuardado = 3;
          this.ultimoExpedienteRegistrado = `${matriculaLimpia} (${this.expediente.nombre.trim()} ${primerApellido})`;
          this.mensajeProgresoActual = `¡Expediente ${matriculaLimpia} registrado con éxito!`;

          this.notificaciones.mostrar(
            'exito',
            '¡Expediente Creado!',
            `Matrícula ${matriculaLimpia} inicializada en modalidad ${this.expediente.modalidad}.`,
          );

          this.expedienteCreado.emit(respuesta.data);
          this.save.emit(respuesta.data);
          this.cdr.detectChanges();

          if (this.modoRafaga60k) {
            this.limpiarParaSiguienteCapturaRapida();
          } else {
            setTimeout(() => this.cerrarModal(), 800);
          }
        },
        error: (err) => {
          this.guardando = false;
          this.pasoActualGuardado = 0;
          this.mensajeProgresoActual = '';
          const msg = Array.isArray(err.error?.message)
            ? err.error.message.join(' • ')
            : err.error?.message || 'No se pudo completar el registro del expediente.';
          this.notificaciones.mostrar('error', 'Operación Rechazada', msg);
          this.cdr.detectChanges();
        },
      });
  }

  private guardarActualizacionEvolutiva(): void {
    const validacion = validarEvolucionExpediente({
      nombre: this.expediente.nombre,
      apellidos: this.expediente.apellidos,
      origenIdentidad: this.origenIdentidad,
      curpOficial: this.expediente.curpOficial,
      documentoAlterno: this.documentoAlterno,
      rfc: this.expediente.rfc,
      genero: this.expediente.genero,
      folioDigital: this.expediente.folioDigital,
      generacion: this.expediente.generacion,
      fechaEgreso: this.expediente.fechaEgreso,
      observaciones: this.expediente.observaciones,
      idNivel: Number(this.expediente.idNivel),
      idEstatus: Number(this.expediente.idEstatus),
    });

    if (!validacion.valido) {
      if (validacion.seccionFoco) {
        this.seleccionarPestana(validacion.seccionFoco);
      }
      this.notificaciones.mostrar('error', 'Validación de Expediente', validacion.errores[0]);
      return;
    }

    this.guardando = true;
    this.pasoActualGuardado = 1;
    this.mensajeProgresoActual = `Sincronizando identidad, trayectoria y titulación de ${this.expediente.matricula}...`;
    this.cdr.detectChanges();

    const { primerApellido, segundoApellido } = this.separarApellidos(this.expediente.apellidos);

    const cambiosPersona: any = {
      nombre: this.expediente.nombre.trim(),
      primerApellido,
      segundoApellido: segundoApellido || undefined,
      genero: this.expediente.genero,
      origenIdentidad: this.origenIdentidad,
      documentoAlterno: this.documentoAlterno.trim() || undefined,
    };

    if (this.diagnosticoCurp?.valida) {
      cambiosPersona.curp = this.diagnosticoCurp.curpNormalizada;
    }
    const rfcLimpio = this.expediente.rfc?.trim().toUpperCase();
    if (rfcLimpio) {
      cambiosPersona.rfc = rfcLimpio;
    }

    const peticionPersona$ = this.expediente.curpOriginal
      ? this.personaService
          .actualizarPersona(this.expediente.curpOriginal, cambiosPersona)
          .pipe(catchError(() => of(null)))
      : of(null);

    const dtoEvolucion: any = {
      idEstatus: Number(this.expediente.idEstatus),
      idNivelAcademico: Number(this.expediente.idNivel),
      folioDigital: this.expediente.folioDigital?.trim() || undefined,
      fechaEgreso: this.expediente.fechaEgreso
        ? new Date(this.expediente.fechaEgreso).toISOString()
        : undefined,
      observaciones: this.expediente.observaciones?.trim() || undefined,
      titulacion: { ...this.expediente.titulacion },
    };

    forkJoin([
      peticionPersona$,
      this.expedienteService.evolucionarExpediente(this.expediente.matricula, dtoEvolucion),
    ]).subscribe({
      next: ([, resEvolucion]) => {
        this.guardando = false;
        this.formularioModificado = false;
        this.borradorRecuperado = false;
        this.borradorService.limpiar(this.claveBorrador);
        this.pasoActualGuardado = 3;
        this.notificaciones.mostrar(
          'exito',
          'Expediente Actualizado',
          `Matrícula ${this.expediente.matricula} guardada (${this.porcentajeTitulacion}% requisitos de titulación).`,
        );
        this.expedienteCreado.emit(resEvolucion?.data);
        this.cdr.detectChanges();
        this.cerrarModal();
      },
      error: () => {
        this.guardando = false;
        this.pasoActualGuardado = 0;
        this.cdr.detectChanges();
      },
    });
  }

  // =========================================================
  // 3. UTILIDADES INTERNAS Y DICTADO POR VOZ
  // =========================================================
  private separarApellidos(apellidosRaw: string): {
    primerApellido: string;
    segundoApellido: string;
  } {
    const partes = (apellidosRaw || '').trim().split(/\s+/).filter(Boolean);
    const primerApellido = partes[0] && partes[0].length >= 2 ? partes[0] : `${partes[0] || 'X'}X`;
    const segundoApellido = partes.slice(1).join(' ');
    return {
      primerApellido,
      segundoApellido: segundoApellido.length >= 2 ? segundoApellido : '',
    };
  }

  private generarCurpProvisionalUnica(
    nombre: string,
    primerApellido: string,
    segundoApellido: string,
    numControl: string,
  ): string {
    const limpiar = (txt: string) =>
      (txt || 'XX')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z]/g, '')
        .toUpperCase()
        .padEnd(2, 'X');

    const p1 = limpiar(primerApellido).substring(0, 2);
    const p2 = limpiar(segundoApellido).substring(0, 1);
    const n1 = limpiar(nombre).substring(0, 1);
    const prefijo4 = `${p1}${p2}${n1}`;

    const digitosMat = (numControl || '').replace(/\D/g, '').padStart(8, '0');
    const anio = digitosMat.substring(0, 2);
    const fecha6 = `${anio}0101`;
    const sufijoNum = digitosMat.slice(-5);
    const letrasUnicas3 = sufijoNum
      .substring(0, 3)
      .split('')
      .map((d) => String.fromCharCode(65 + parseInt(d, 10)))
      .join('');
    return `${prefijo4}${fecha6}HDG${letrasUnicas3}${sufijoNum.slice(-2)}`;
  }

  private limpiarParaSiguienteCapturaRapida(): void {
    this.expediente.matricula = '';
    this.expediente.nombre = '';
    this.expediente.apellidos = '';
    this.expediente.observaciones = '';
    this.expediente.generacion = '';
    this.mostrarMotivoTraslado = false;
    this.cdr.detectChanges();

    setTimeout(() => {
      this.inputMatricula?.nativeElement?.focus();
    }, 100);
  }

  private inicializarReconocimientoVoz(): void {
    if ('webkitSpeechRecognition' in window) {
      this.recognition = new webkitSpeechRecognition();
      this.recognition.continuous = false;
      this.recognition.interimResults = false;
      this.recognition.lang = 'es-MX';

      this.recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript.toLowerCase();
        this.procesarComandoVoz(transcript);
      };
      this.recognition.onerror = () => {
        this.escuchandoVoz = false;
        this.cdr.detectChanges();
      };
      this.recognition.onend = () => {
        this.escuchandoVoz = false;
        this.cdr.detectChanges();
      };
    }
  }

  toggleDictado(): void {
    if (!this.recognition) return;
    if (this.escuchandoVoz) {
      this.recognition.stop();
    } else {
      this.recognition.start();
      this.escuchandoVoz = true;
    }
    this.cdr.detectChanges();
  }

  private procesarComandoVoz(frase: string): void {
    const matchMatricula = frase.match(/matrícula\s+(\d+)/);
    if (matchMatricula) {
      this.expediente.matricula = matchMatricula[1];
      this.validarMatricula();
    }

    const matchNombre = frase.match(/nombre\s+([a-záéíóúñ\s]+?)(?=\s+apellidos|\s+carrera|$)/);
    if (matchNombre) {
      this.expediente.nombre = this.capitalizarTexto(matchNombre[1].trim());
    }

    const matchApellidos = frase.match(/apellidos\s+([a-záéíóúñ\s]+?)(?=\s+carrera|$)/);
    if (matchApellidos) {
      this.expediente.apellidos = this.capitalizarTexto(matchApellidos[1].trim());
    }

    if (frase.includes('virtual')) this.expediente.modalidad = 'VIRTUAL';
    else if (frase.includes('distancia')) this.expediente.modalidad = 'A DISTANCIA';
    else if (frase.includes('presencial')) this.expediente.modalidad = 'PRESENCIAL';

    const carreraEncontrada = this.carreras.find((c) =>
      frase.includes(
        c.nombre.toLowerCase().replace('ingeniería en ', '').replace('licenciatura en ', ''),
      ),
    );
    if (carreraEncontrada) {
      this.expediente.idCarrera = carreraEncontrada.idCarrera;
    }

    this.cdr.detectChanges();
  }

  private capitalizarTexto(texto: string): string {
    return texto.replace(/\b\w/g, (l) => l.toUpperCase());
  }

  intentarCerrarModal(): void {
    if (this.guardando) return;
    if (this.esModoCompletar && this.formularioModificado) {
      this.notificaciones.confirmar(
        'Cambios pendientes en el expediente',
        'Tu borrador temporal quedará resguardado en esta sesión, pero los cambios aún no se guardan en PostgreSQL. ¿Deseas cerrar el modal?',
        () => this.cerrarModal(),
        'Cerrar sin guardar',
      );
      return;
    }
    this.cerrarModal();
  }

  cerrarModal(): void {
    if (this.recognition && this.escuchandoVoz) {
      this.recognition.stop();
    }
    this.close.emit();
  }

  get indicePestanaActual(): number {
    return this.ordenPestanas.indexOf(this.pestanaCompletar);
  }

  get totalRequisitosMarcados(): number {
    const t = this.expediente.titulacion;
    return [
      t.tieneActaNacimiento,
      t.tieneCertificadoPrepa,
      t.tieneCertificadoLicenciatura,
      t.tieneTitulo,
      t.tieneCedula,
      t.inglesB1,
      t.actividadesComplementarias,
      t.servicioSocial,
      t.residenciaProfesional,
    ].filter(Boolean).length;
  }

  get offsetAnilloCompletitud(): number {
    const pct = Math.max(0, Math.min(100, this.porcentajeCompletitudIntegral));
    return this.CIRCUNFERENCIA_ANILLO - (this.CIRCUNFERENCIA_ANILLO * pct) / 100;
  }

  get nombreEstatusActual(): string {
    return (
      this.estatusLista.find((e) => e.idEstatus === Number(this.expediente.idEstatus))?.nombre ||
      'Activo'
    );
  }

  seleccionarPestana(destino: PestanaCompletarUcd): void {
    if (this.pestanaCompletar === destino) return;
    const idxActual = this.ordenPestanas.indexOf(this.pestanaCompletar);
    const idxDestino = this.ordenPestanas.indexOf(destino);
    this.direccionPanel = idxDestino >= idxActual ? 'adelante' : 'atras';
    this.pestanaCompletar = destino;
    this.cdr.detectChanges();
  }

  navegarPestanaRelativa(delta: -1 | 1): void {
    const siguienteIdx = this.indicePestanaActual + delta;
    if (siguienteIdx >= 0 && siguienteIdx < this.ordenPestanas.length) {
      this.seleccionarPestana(this.ordenPestanas[siguienteIdx]);
    }
  }
}
