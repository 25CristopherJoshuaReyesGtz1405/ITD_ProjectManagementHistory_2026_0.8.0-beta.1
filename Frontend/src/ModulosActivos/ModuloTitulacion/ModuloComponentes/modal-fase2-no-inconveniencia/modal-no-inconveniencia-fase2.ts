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
  MetadatosProtocoloTecNM
} from '../../../../ServiciosActivos/titulacion.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';

export interface OpcionModalidadTecNM {
  id: NonNullable<MetadatosProtocoloTecNM['modalidadTitulacion']>;
  titulo: string;
  subtitulo: string;
  icono: string;
  etiquetaCampoProyecto: string;
  placeholderProyecto: string;
}

@Component({
  selector: 'app-modal-no-inconveniencia-fase2',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-no-inconveniencia-fase2.html',
  styleUrl: './modal-no-inconveniencia-fase2.scss'
})
export class ModalNoInconvenienciaFase2 implements OnChanges {
  @Input() isOpen: boolean = false;
  @Input() tramite: TramiteTitulacionItem | null = null;
  @Input() listaTramitesDisponibles: TramiteTitulacionItem[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() tramiteSeleccionadoChange = new EventEmitter<TramiteTitulacionItem>();
  @Output() abrirVisor360 = new EventEmitter<TramiteTitulacionItem>();
  @Output() dictaminacionCompletada = new EventEmitter<TramiteTitulacionItem>();

  private titulacionService = inject(TitulacionFrontendService);
  private impresionService = inject(ImpresionService);
  private notificaciones = inject(NotificacionesService);
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  public procesando: boolean = false;
  public animandoCambioAlumno: boolean = false;
  public EstadoFSM = EstadoTitulacionFSM;

  // Conmutador de Expedientes In-Modal
  public mostrarSelectorExpediente: boolean = false;
  public terminoBusquedaInterna: string = '';

  // Catálogo Visual de Modalidades de Titulación Integral TecNM
  public readonly modalidadesTecNM: OpcionModalidadTecNM[] = [
    {
      id: 'RESIDENCIA_PROFESIONAL',
      titulo: 'Residencia Profesional',
      subtitulo: 'Informe técnico con aval de asesor interno y externo',
      icono: 'bi-building-fill-check',
      etiquetaCampoProyecto: 'Título del Informe Técnico de Residencia',
      placeholderProyecto: 'Ej. Sistema Integral de Gestión de Archivos Históricos (SIGAH)...'
    },
    {
      id: 'INNOVACION_TECNOLOGICA',
      titulo: 'Innovación Tecnológica',
      subtitulo: 'Proyecto galardonado o prototipo de desarrollo tecnológico',
      icono: 'bi-lightbulb-fill',
      etiquetaCampoProyecto: 'Nombre del Proyecto de Innovación Tecnológica',
      placeholderProyecto: 'Ej. Plataforma Móvil de Apoyo Emocional con IA (InnovaTecNM)...'
    },
    {
      id: 'TESIS_TESINA',
      titulo: 'Tesis o Tesina',
      subtitulo: 'Investigación científica con dictamen de aprobación académica',
      icono: 'bi-journal-richtext',
      etiquetaCampoProyecto: 'Título de la Tesis o Tesina de Investigación',
      placeholderProyecto: 'Ej. Arquitectura Criptográfica Zero-Trust para Repositorios Académicos...'
    },
    {
      id: 'EGEL_CENEVAL',
      titulo: 'Examen EGEL CENEVAL',
      subtitulo: 'Testimonio de Desempeño Satisfactorio o Sobresaliente',
      icono: 'bi-patch-check-fill',
      etiquetaCampoProyecto: 'Folio / Identificador del Testimonio Oficial CENEVAL',
      placeholderProyecto: 'Ej. Testimonio CENEVAL EGEL-ICOMPU Folio 2026-99412...'
    }
  ];

  // Formulario Reactivo de la Fase 2
  public formFase2 = {
    modalidadTitulacion: 'RESIDENCIA_PROFESIONAL' as NonNullable<MetadatosProtocoloTecNM['modalidadTitulacion']>,
    tituloProyecto: '',
    claveInformeTecnico: '',
    promedioGeneral: 94,
    egelSobresaliente: false,
    folioLiberacion006_04: '',
    folioSolicitud006_01: '',
    folioNoInconveniencia006_02: '',
    derechosPagados: true
  };

  @HostListener('document:keydown.escape')
  onEscapePress(): void {
    if (this.isOpen && !this.procesando) {
      if (this.mostrarSelectorExpediente) {
        this.mostrarSelectorExpediente = false;
      } else {
        this.cerrarModal();
      }
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen'] && this.isOpen) {
      if (!this.tramite && this.listaTramitesDisponibles.length > 0) {
        const primero = this.colaFase2Rapida[0] || this.listaTramitesDisponibles[0];
        this.seleccionarTramiteEnModal(primero, false);
      }
    }

    if (changes['tramite'] && this.tramite) {
      this.hidratarFormulario(this.tramite);
    }
  }

  // =========================================================
  // 1. CONMUTADOR DE EXPEDIENTES Y AUTOCOMPLETADO NORMATIVO
  // =========================================================
  get colaFase2Rapida(): TramiteTitulacionItem[] {
    return (this.listaTramitesDisponibles || []).filter(
      t =>
        t.estatusActual === EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN ||
        t.estatusActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA
    );
  }

  get tramitesFiltradosSelector(): TramiteTitulacionItem[] {
    const base = this.listaTramitesDisponibles || [];
    if (!this.terminoBusquedaInterna.trim()) return base.slice(0, 8);

    const q = this.terminoBusquedaInterna.trim().toLowerCase();
    return base
      .filter(t => {
        const mat = (t.expediente?.numControl || '').toLowerCase();
        const fol = (t.folio || '').toLowerCase();
        const nom = this.obtenerNombrePorTramite(t).toLowerCase();
        return mat.includes(q) || fol.includes(q) || nom.includes(q);
      })
      .slice(0, 8);
  }

  seleccionarTramiteEnModal(nuevo: TramiteTitulacionItem, cerrarSelector: boolean = true): void {
    this.tramite = nuevo;
    if (cerrarSelector) {
      this.mostrarSelectorExpediente = false;
    }
    this.hidratarFormulario(nuevo);
    this.tramiteSeleccionadoChange.emit(nuevo);
  }

  private hidratarFormulario(t: TramiteTitulacionItem): void {
    this.animandoCambioAlumno = true;
    const meta = t.pagosConciliados;
    const numCtrl = t.expediente?.numControl || '0000';
    const anio = new Date().getFullYear();

    this.formFase2 = {
      modalidadTitulacion: meta?.modalidadTitulacion || 'RESIDENCIA_PROFESIONAL',
      tituloProyecto: meta?.tituloProyecto || `Proyecto de Titulación Integral — ${numCtrl}`,
      claveInformeTecnico: meta?.claveInformeTecnico || `ITD-DEP-${anio}-${numCtrl}`,
      promedioGeneral: meta?.promedioGeneral ?? 94,
      egelSobresaliente: meta?.egelSobresaliente ?? false,
      folioLiberacion006_04: meta?.folioLiberacion006_04 || `TecNM-AC-PO-006-04/${numCtrl}/${anio}`,
      folioSolicitud006_01: meta?.folioSolicitud006_01 || `TecNM-AC-PO-006-01/${numCtrl}/${anio}`,
      folioNoInconveniencia006_02: meta?.folioNoInconveniencia006_02 || `TecNM-AC-PO-006-02/${numCtrl}/${anio}`,
      derechosPagados: meta?.derechosPagados ?? true
    };

    this.cdr.detectChanges();
    setTimeout(() => {
      this.animandoCambioAlumno = false;
      this.cdr.detectChanges();
    }, 300);
  }

  seleccionarModalidad(idModalidad: NonNullable<MetadatosProtocoloTecNM['modalidadTitulacion']>): void {
    this.formFase2.modalidadTitulacion = idModalidad;
    if (idModalidad !== 'EGEL_CENEVAL') {
      this.formFase2.egelSobresaliente = false;
    }
    this.cdr.detectChanges();
  }

  get modalidadActivaInfo(): OpcionModalidadTecNM {
    return (
      this.modalidadesTecNM.find(m => m.id === this.formFase2.modalidadTitulacion) ||
      this.modalidadesTecNM[0]
    );
  }

  autogenerarFoliosOficiales(): void {
    const numCtrl = this.tramite?.expediente?.numControl || '0000';
    const anio = new Date().getFullYear();
    const sufijo = Math.floor(100 + Math.random() * 899);

    this.formFase2.claveInformeTecnico = `ITD-DEP-${anio}-${numCtrl}`;
    this.formFase2.folioLiberacion006_04 = `TecNM-AC-PO-006-04/${numCtrl}-${sufijo}`;
    this.formFase2.folioSolicitud006_01 = `TecNM-AC-PO-006-01/${numCtrl}-${sufijo}`;
    this.formFase2.folioNoInconveniencia006_02 = `TecNM-AC-PO-006-02/${numCtrl}-${sufijo}`;

    this.notificaciones.mostrar(
      'info',
      'Nomenclatura TecNM Generada',
      'Se asignaron los folios normativos 006-04, 006-01 y 006-02.'
    );
    this.cdr.detectChanges();
  }

  // =========================================================
  // 2. REGLAS DE NEGOCIO: MENCIÓN HONORÍFICA Y VALIDACIÓN
  // =========================================================
  get esCandidatoMencionHonorifica(): boolean {
    const prom = Number(this.formFase2.promedioGeneral);
    if (prom < 95 || prom > 100) return false;

    if (this.formFase2.modalidadTitulacion === 'EGEL_CENEVAL') {
      return this.formFase2.egelSobresaliente;
    }
    return true;
  }

  get formularioFase2Valido(): boolean {
    const f = this.formFase2;
    return (
      Boolean(f.tituloProyecto.trim()) &&
      Boolean(f.folioLiberacion006_04.trim()) &&
      Boolean(f.folioSolicitud006_01.trim()) &&
      Boolean(f.folioNoInconveniencia006_02.trim()) &&
      f.derechosPagados &&
      Number(f.promedioGeneral) >= 70 &&
      Number(f.promedioGeneral) <= 100
    );
  }

  obtenerNombrePorTramite(t: TramiteTitulacionItem | null): string {
    const p = t?.expediente?.persona as any || {};
    return (
      [p.nombre, p.primerApellido, p.segundoApellido]
        .filter(v => v && v.toUpperCase() !== 'N/A')
        .join(' ') || 'Egresado Registrado'
    );
  }

  obtenerIniciales(t: TramiteTitulacionItem | null): string {
    const p = t?.expediente?.persona;
    const n = p?.nombre?.charAt(0) || 'I';
    const a = p?.primerApellido?.charAt(0) || 'T';
    return `${n}${a}`.toUpperCase();
  }

  obtenerCarreraLimpia(t?: TramiteTitulacionItem | null): string {
    const obj = t || this.tramite;
    const c: any = obj?.expediente?.carrera;
    if (!c) return 'Ingeniería ITD';
    if (typeof c === 'string') return c;
    return (
      c.nombre ||
      CATALOGO_CARRERAS_ITD.find(cat => cat.idCarrera === c.idCarrera)?.nombre ||
      'Ingeniería ITD'
    );
  }

  // =========================================================
  // 3. EMISIÓN DE PDF (006-02) Y AVANCE EN EL GRAFO FSM
  // =========================================================
  previsualizarPdfNoInconveniencia006_02(): void {
    if (!this.tramite) return;

    const operador =
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto || 'Jefatura de Titulación';

    this.impresionService.imprimirConstanciaNoInconveniencia006_02({
      folioTramite: this.tramite.folio,
      folioOficio006_02: this.formFase2.folioNoInconveniencia006_02,
      numControl: this.tramite.expediente?.numControl || 'S/N',
      nombreEgresado: this.obtenerNombrePorTramite(this.tramite),
      carrera: this.obtenerCarreraLimpia(this.tramite),
      modalidad: this.modalidadActivaInfo.titulo,
      tituloProyecto: this.formFase2.tituloProyecto,
      candidatoMencion: this.esCandidatoMencionHonorifica,
      operadorEmite: operador
    });
  }

  firmarYPromoverFase2(): void {
    if (!this.tramite || !this.formularioFase2Valido || this.procesando) return;

    this.procesando = true;
    this.cdr.detectChanges();

    const estadoActual = this.tramite.estatusActual as EstadoTitulacionFSM;
    let estadoDestino = EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA;

    if (estadoActual === EstadoTitulacionFSM.PASO_3_TRIAGE_DOCS) {
      estadoDestino = EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN;
    } else if (estadoActual === EstadoTitulacionFSM.PASO_4_PAGO_EXAMEN) {
      estadoDestino = EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA;
    } else if (estadoActual === EstadoTitulacionFSM.PASO_5_CARTA_NO_INCONVENIENCIA) {
      estadoDestino = EstadoTitulacionFSM.PASO_6_EXAMEN_PROGRAMADO;
    }

    this.titulacionService
      .avanzarFaseFSM(this.tramite.idTramite, estadoDestino, {
        modalidadTitulacion: this.formFase2.modalidadTitulacion,
        tituloProyecto: this.formFase2.tituloProyecto.trim(),
        claveInformeTecnico: this.formFase2.claveInformeTecnico.trim(),
        promedioGeneral: Number(this.formFase2.promedioGeneral),
        egelSobresaliente: this.formFase2.egelSobresaliente,
        candidatoMencionHonorifica: this.esCandidatoMencionHonorifica,
        folioLiberacion006_04: this.formFase2.folioLiberacion006_04.trim(),
        folioSolicitud006_01: this.formFase2.folioSolicitud006_01.trim(),
        folioNoInconveniencia006_02: this.formFase2.folioNoInconveniencia006_02.trim(),
        derechosPagados: this.formFase2.derechosPagados
      })
      .subscribe({
        next: actualizado => {
          this.procesando = false;
          this.notificaciones.mostrar(
            'exito',
            'Constancia TecNM-AC-PO-006-02 Emitida',
            `Trámite promovido a ${actualizado.estatusActual} (${actualizado.progresoPorcentaje}%).`
          );
          this.previsualizarPdfNoInconveniencia006_02();
          this.dictaminacionCompletada.emit(actualizado);
          this.close.emit();
        },
        error: err => {
          this.procesando = false;
          this.notificaciones.mostrar(
            'error',
            'Transición FSM No Permitida',
            err?.error?.message || 'Asegúrate de haber completado primero la Fiscalización de la Fase 1.'
          );
          this.cdr.detectChanges();
        }
      });
  }

  solicitarVisor360(): void {
    if (this.tramite) {
      this.abrirVisor360.emit(this.tramite);
    }
  }

  cerrarModal(): void {
    if (!this.procesando) {
      this.close.emit();
    }
  }
}