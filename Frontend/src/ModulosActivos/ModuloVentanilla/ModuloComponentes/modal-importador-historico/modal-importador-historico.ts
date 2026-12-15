import {
  Component,
  DestroyRef,
  EventEmitter,
  HostListener,
  Output,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval, switchMap, takeWhile } from 'rxjs';

import { ExpedienteService } from '../../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { CATALOGO_CARRERAS_ITD } from '../../../../ModelosActivos/ModelosAplicacion.model';

export interface ResumenHojaDryRunUi {
  hoja: string;
  totalFilas: number;
  validas: number;
  duplicadas: number;
  rechazadas: number;
  bajasDetectadas: number;
  trasladosDetectados: number;
  conBachillerato: number;
}

export interface FilaMuestraDryRunUi {
  hoja: string;
  filaNumero: number;
  numControl: string;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  nombreCarreraResuelta: string | null;
  idEstatus: number;
  motivoClasificacion: 'ACTIVO' | 'BAJA_DEFINITIVA' | 'BAJA_EXAMEN_ESPECIAL' | 'TRASLADO';
  generacion: string | null;
  numControlBachillerato: string | null;
  datosAdicionalesRaw: string | null;
  advertencias: string[];
}

export interface IncidenciaDryRunUi {
  hoja: string;
  filaNumero: number;
  numControl: string;
  tipo: 'ERROR' | 'DUPLICADO_EXCEL' | 'YA_EXISTE_BD' | 'ADVERTENCIA';
  detalle: string;
}

export interface ReporteDryRunUi {
  tokenDryRun: string;
  nombreArchivo: string;
  expiraEn: string;
  resumenGlobal: {
    totalHojasLeidas: number;
    totalFilasEvaluadas: number;
    listasParaImportar: number;
    duplicadasEnExcel: number;
    yaExistentesEnBd: number;
    rechazadasPorError: number;
    conAdvertencias: number;
    bajasDetectadas: number;
    trasladosDetectados: number;
    conControlBachillerato: number;
  };
  resumenPorHoja: ResumenHojaDryRunUi[];
  muestraValidas: FilaMuestraDryRunUi[];
  incidencias: IncidenciaDryRunUi[];
}

export interface ProgresoIngestaUi {
  estado: 'ENCOLADO' | 'PROCESANDO' | 'COMPLETADO' | 'ERROR';
  porcentaje: number;
  procesados: number;
  total: number;
  insertados: number;
  omitidosDuplicado: number;
  errores: number;
  nombreArchivo?: string;
}

@Component({
  selector: 'app-modal-importador-historico',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modal-importador-historico.html',
  styleUrl: './modal-importador-historico.scss',
})
export class ModalImportadorHistorico {
  @Output() close = new EventEmitter<void>();
  @Output() importacionCompletada = new EventEmitter<void>();

  private readonly expedienteService = inject(ExpedienteService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly destroyRef = inject(DestroyRef);

  public readonly carreras = CATALOGO_CARRERAS_ITD;

  // Estado del Wizard (3 Pasos)
  public readonly paso = signal<1 | 2 | 3>(1);
  public readonly vistaPaso2 = signal<'VALIDOS' | 'INCIDENCIAS'>('VALIDOS');
  public readonly filtroHoja = signal<string>('TODAS');

  // Interacción de archivo
  public readonly cargandoDryRun = signal(false);
  public readonly confirmandoLote = signal(false);
  public readonly arrastrando = signal(false);
  public readonly idCarreraFallback = signal<number>(1);
  public readonly nombreArchivoSeleccionado = signal<string>('');

  // Datos devueltos por el Backend
  public readonly reporteDryRun = signal<ReporteDryRunUi | null>(null);
  public readonly progresoJob = signal<ProgresoIngestaUi | null>(null);

  // Muestra filtrada por hoja en Paso 2
  public readonly muestraFiltrada = computed<FilaMuestraDryRunUi[]>(() => {
    const rep = this.reporteDryRun();
    if (!rep) return [];
    const hoja = this.filtroHoja();
    if (hoja === 'TODAS') return rep.muestraValidas;
    return rep.muestraValidas.filter((f) => f.hoja === hoja);
  });

  public readonly incidenciasFiltradas = computed<IncidenciaDryRunUi[]>(() => {
    const rep = this.reporteDryRun();
    if (!rep) return [];
    const hoja = this.filtroHoja();
    if (hoja === 'TODAS') return rep.incidencias;
    return rep.incidencias.filter((inc) => inc.hoja === hoja);
  });

  public readonly bloqueadoCierre = computed<boolean>(() => {
    if (this.cargandoDryRun() || this.confirmandoLote()) return true;
    const est = this.progresoJob()?.estado;
    return this.paso() === 3 && (est === 'ENCOLADO' || est === 'PROCESANDO');
  });

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    if (!this.bloqueadoCierre()) {
      this.intentarCerrar();
    }
  }

  intentarCerrar(): void {
    if (this.bloqueadoCierre()) {
      this.notificaciones.mostrar(
        'info',
        'Proceso en Curso',
        'Espera a que termine el lote actual en BullMQ para evitar perder el seguimiento.',
      );
      return;
    }
    this.close.emit();
  }

  alSeleccionarArchivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (archivo) {
      this.procesarArchivoSeleccionado(archivo);
      input.value = '';
    }
  }

  alSoltarArchivo(event: DragEvent): void {
    event.preventDefault();
    this.arrastrando.set(false);
    const archivo = event.dataTransfer?.files?.[0];
    if (archivo) {
      this.procesarArchivoSeleccionado(archivo);
    }
  }

  private procesarArchivoSeleccionado(archivo: File): void {
    const ext = archivo.name.toLowerCase();
    if (!ext.endsWith('.xlsx') && !ext.endsWith('.xls') && !ext.endsWith('.csv')) {
      this.notificaciones.mostrar(
        'error',
        'Formato No Soportado',
        'Selecciona un libro de Excel (.xlsx, .xls) o un archivo CSV.',
      );
      return;
    }

    if (archivo.size > 15 * 1024 * 1024) {
      this.notificaciones.mostrar(
        'error',
        'Archivo Demasiado Grande',
        'El tamaño máximo permitido por archivo es de 15 MB.',
      );
      return;
    }

    this.nombreArchivoSeleccionado.set(archivo.name);
    this.cargandoDryRun.set(true);

    this.expedienteService
      .simularImportacionExcelDryRun(archivo, this.idCarreraFallback())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rep: ReporteDryRunUi) => {
          this.reporteDryRun.set(rep);
          this.filtroHoja.set('TODAS');
          this.vistaPaso2.set(
            rep.resumenGlobal.listasParaImportar > 0 ? 'VALIDOS' : 'INCIDENCIAS',
          );
          this.cargandoDryRun.set(false);
          this.paso.set(2);
        },
        error: () => {
          this.cargandoDryRun.set(false);
        },
      });
  }

  volverAlPaso1(): void {
    this.reporteDryRun.set(null);
    this.nombreArchivoSeleccionado.set('');
    this.filtroHoja.set('TODAS');
    this.paso.set(1);
  }

  descargarIncidenciasCsv(): void {
    const rep = this.reporteDryRun();
    if (!rep || rep.incidencias.length === 0) return;

    const filas = [
      'Hoja,Fila,No_Control,Tipo_Incidencia,Detalle',
      ...rep.incidencias.map(
        (i) =>
          `"${i.hoja}",${i.filaNumero},"${i.numControl}","${i.tipo}","${i.detalle.replace(/"/g, '""')}"`,
      ),
    ];

    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), filas.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Incidencias_DryRun_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  confirmarImportacionDefinitiva(): void {
    const rep = this.reporteDryRun();
    if (!rep?.tokenDryRun || this.confirmandoLote()) return;

    this.confirmandoLote.set(true);
    this.paso.set(3);
    this.progresoJob.set({
      estado: 'ENCOLADO',
      porcentaje: 5,
      procesados: 0,
      total: rep.resumenGlobal.listasParaImportar,
      insertados: 0,
      omitidosDuplicado: 0,
      errores: 0,
      nombreArchivo: rep.nombreArchivo,
    });

    this.expedienteService
      .confirmarImportacionExcel(rep.tokenDryRun)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ jobId }) => {
          this.confirmandoLote.set(false);
          this.monitorearJob(jobId);
        },
        error: () => {
          this.confirmandoLote.set(false);
          this.paso.set(2);
        },
      });
  }

  private monitorearJob(jobId: string): void {
    interval(900)
      .pipe(
        switchMap(() => this.expedienteService.consultarProgresoImportacion(jobId)),
        takeWhile((r) => r.estado !== 'completed' && r.estado !== 'failed', true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          const p = typeof res.progreso === 'object' && res.progreso ? res.progreso : null;

          if (res.estado === 'completed' && res.resultado) {
            this.progresoJob.set({
              estado: 'COMPLETADO',
              porcentaje: 100,
              procesados: res.resultado.total,
              total: res.resultado.total,
              insertados: res.resultado.insertados,
              omitidosDuplicado: res.resultado.omitidosDuplicado,
              errores: res.resultado.errores,
              nombreArchivo: res.resultado.nombreArchivo,
            });
            this.notificaciones.mostrar(
              'exito',
              'Ingesta Histórica Completada',
              `Se crearon ${res.resultado.insertados} expedientes nuevos desde "${res.resultado.nombreArchivo}".`,
            );
            this.importacionCompletada.emit();
          } else if (res.estado === 'failed') {
            this.progresoJob.update((prev) =>
              prev ? { ...prev, estado: 'ERROR' } : null,
            );
            this.notificaciones.mostrar(
              'error',
              'Fallo en Worker BullMQ',
              res.error || 'Ocurrió un error al procesar el lote histórico.',
            );
          } else if (p) {
            this.progresoJob.set({
              estado: 'PROCESANDO',
              porcentaje: p.porcentaje ?? 15,
              procesados: p.procesados ?? 0,
              total: p.total ?? this.progresoJob()?.total ?? 0,
              insertados: p.insertados ?? 0,
              omitidosDuplicado: p.omitidosDuplicado ?? 0,
              errores: p.errores ?? 0,
              nombreArchivo: this.progresoJob()?.nombreArchivo,
            });
          }
        },
        error: () => {
          this.progresoJob.update((prev) => (prev ? { ...prev, estado: 'ERROR' } : null));
        },
      });
  }

  etiquetaClasificacion(tipo: FilaMuestraDryRunUi['motivoClasificacion']): string {
    switch (tipo) {
      case 'BAJA_EXAMEN_ESPECIAL':
        return 'Baja (Ex. Especial)';
      case 'BAJA_DEFINITIVA':
        return 'Baja Definitiva';
      case 'TRASLADO':
        return 'Traslado / Movilidad';
      default:
        return 'Activo';
    }
  }
}