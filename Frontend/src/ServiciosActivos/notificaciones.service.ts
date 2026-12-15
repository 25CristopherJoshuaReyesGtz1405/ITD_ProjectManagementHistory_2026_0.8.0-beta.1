import { Injectable, signal } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';

// --- Interfaces ---

export interface Toast {
  id: number;
  tipo: 'exito' | 'error' | 'info';
  titulo: string;
  mensaje: string;
  cerrando?: boolean;
}

// ¡Esta es la interfaz que faltaba exportar!
export interface ModalConfirmacion {
  titulo: string;
  mensaje: string;
  textoBotonConfirmar: string;
  accion: () => void; // La función a ejecutar al confirmar
}

export interface LoadingState {
  titulo: string;
  mensaje: string;
}

export interface AccionUndoItem {
  id: number;
  titulo: string;
  mensaje: string;
  duracionMs: number;
  creadoEn: number;
  onConfirmar?: () => void;
  onDeshacer: () => void;
  timerId?: ReturnType<typeof setTimeout>;
}

@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  // ==========================================
  // 1. LÓGICA DE TOASTS (Ya la tenías)
  // ==========================================
  notificaciones = signal<Toast[]>([]);
  accionesUndo = signal<AccionUndoItem[]>([]);
  private contador = 0;

  mostrar(tipo: 'exito' | 'error' | 'info', titulo: string, mensaje: string) {
    const id = this.contador++;
    const nuevoToast: Toast = { id, tipo, titulo, mensaje };

    this.notificaciones.update((actuales) => [...actuales, nuevoToast]);

    setTimeout(() => this.cerrar(id), 5000);
  }

  cerrar(id: number) {
    this.notificaciones.update((actuales) =>
      actuales.map((t) => (t.id === id ? { ...t, cerrando: true } : t)),
    );

    setTimeout(() => {
      this.notificaciones.update((actuales) => actuales.filter((t) => t.id !== id));
    }, 400);
  }

  /**
   * Programa una acción reversible con ventana de 8 segundos para deshacer.
   * Si se proporciona onConfirmar, se ejecuta al vencer los 8s; si no, onDeshacer revierte el estado optimista.
   */
  programarConDeshacer(config: {
    titulo: string;
    mensaje: string;
    duracionMs?: number;
    onConfirmar?: () => void;
    onDeshacer: () => void;
  }): number {
    const id = this.contador++;
    const duracionMs = config.duracionMs ?? 8000;

    const timerId = setTimeout(() => {
      const actual = this.accionesUndo().find((a) => a.id === id);
      if (!actual) return;
      this.accionesUndo.update((lista) => lista.filter((a) => a.id !== id));
      actual.onConfirmar?.();
    }, duracionMs);

    const item: AccionUndoItem = {
      id,
      titulo: config.titulo,
      mensaje: config.mensaje,
      duracionMs,
      creadoEn: Date.now(),
      onConfirmar: config.onConfirmar,
      onDeshacer: config.onDeshacer,
      timerId,
    };

    this.accionesUndo.update((lista) => [...lista, item]);
    return id;
  }

  deshacerAccion(id: number): void {
    const item = this.accionesUndo().find((a) => a.id === id);
    if (!item) return;
    if (item.timerId) clearTimeout(item.timerId);
    this.accionesUndo.update((lista) => lista.filter((a) => a.id !== id));
    item.onDeshacer();
    this.mostrar('info', 'Acción revertida', `Se deshizo: ${item.titulo}`);
  }

  confirmarAccionUndoAhora(id: number): void {
    const item = this.accionesUndo().find((a) => a.id === id);
    if (!item) return;
    if (item.timerId) clearTimeout(item.timerId);
    this.accionesUndo.update((lista) => lista.filter((a) => a.id !== id));
    item.onConfirmar?.();
  }

  // ==========================================
  // 2. LÓGICA DE MODAL (¡ESTO FALTABA!)
  // ==========================================

  // Subject privado para emitir eventos del modal
  private modalSubject = new Subject<ModalConfirmacion | null>();

  // Observable público (modalState$) que escucha el componente
  public modalState$ = this.modalSubject.asObservable();

  /**
   * Abre el modal de confirmación.
   * @param titulo Título del modal
   * @param mensaje Mensaje del cuerpo
   * @param accion Función que se ejecutará si el usuario acepta
   * @param textoBotonConfirmar Texto del botón (ej: 'Sí, eliminar')
   */
  confirmar(
    titulo: string,
    mensaje: string,
    accion: () => void,
    textoBotonConfirmar: string = 'Confirmar',
  ) {
    this.modalSubject.next({ titulo, mensaje, accion, textoBotonConfirmar });
  }

  /**
   * Cierra el modal (se llama al cancelar o al confirmar)
   */
  cerrarConfirmacion() {
    this.modalSubject.next(null);
  }

  private loadingSubject = new BehaviorSubject<LoadingState | null>(null);
  public loadingState$ = this.loadingSubject.asObservable();

  // Método para invocar el láser
  mostrarLoading(titulo: string, mensaje: string): void {
    this.loadingSubject.next({ titulo, mensaje });
  }

  // Método para apagar el láser cuando termine el proceso
  ocultarLoading(): void {
    this.loadingSubject.next(null);
  }

  // Para la campanita del panel-superior-ventanilla.ts
  public alertasNoLeidas$ = new BehaviorSubject<number>(0);

  // Para el panel-expedientes-generales.ts (las tarjetas procesándose)
  public tareasOcrActivas$ = new BehaviorSubject<Set<string>>(new Set());

  private conectarWebSockets() {

  }

  // --- MODAL DE CARGA (ESCÁNER ÓPTICO FORENSE) ---
  iniciarCarga(
    titulo: string = 'Procesando en Servidor...',
    mensaje: string = 'Verificando integridad transaccional en PostgreSQL...'
  ): void {
    this.loadingSubject.next({ titulo, mensaje });
  }

  detenerCarga(): void {
    this.loadingSubject.next(null);
  }
}
