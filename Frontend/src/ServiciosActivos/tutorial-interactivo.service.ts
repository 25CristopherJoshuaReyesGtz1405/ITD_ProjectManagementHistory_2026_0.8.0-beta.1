import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { NotificacionesService } from './notificaciones.service';

export type RolTutorial = 'VENTANILLA' | 'TITULACION' | 'ADMIN';
export type ExpresionPola = 'POLA' | 'BIEN' | 'TUTORIAL' | 'ASOMBRO' | 'GRACIAS';

export const RUTAS_MASCOTA_POLA: Record<ExpresionPola, string> = {
  POLA: '/mascotas/pola.png',
  BIEN: '/mascotas/bien.png',
  TUTORIAL: '/mascotas/tutorial.png',
  ASOMBRO: '/mascotas/asombro.png',
  GRACIAS: '/mascotas/gracias.png',
};

export interface PasoTutorialInteractivo {
  idPaso: string;
  titulo: string;
  descripcion: string;
  tipPro?: string;
  selectorCss?: string;
  rutaDestino?: string;
  posicionPreferida?: 'bottom' | 'top' | 'left' | 'right' | 'center';
  icono: string;
  expresionPola: ExpresionPola;
  etiquetaPola?: string;
}

export interface GuiaInteractivaConfig {
  idGuia: string;
  titulo: string;
  subtitulo: string;
  duracionEstimada: string;
  icono: string;
  etiquetaRol: string;
  expresionPortada: ExpresionPola;
  rolesPermitidos: RolTutorial[];
  pasos: PasoTutorialInteractivo[];
}

@Injectable({ providedIn: 'root' })
export class TutorialInteractivoService {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificacionesService);

  private readonly STORAGE_KEY = 'sigah_tutoriales_completados_v1';

  public readonly hubAbierto = signal<boolean>(false);
  public readonly guiaActiva = signal<GuiaInteractivaConfig | null>(null);
  public readonly indicePasoActual = signal<number>(0);
  public readonly navegandoPaso = signal<boolean>(false);
  public readonly completadas = signal<string[]>(this.cargarCompletadas());

  // Estado de celebración animada con Pola (gracias.png + confeti ITD)
  public readonly celebracionGuia = signal<GuiaInteractivaConfig | null>(null);

  public readonly estaEnRecorrido = computed(() => this.guiaActiva() !== null);

  public readonly pasoActual = computed<PasoTutorialInteractivo | null>(() => {
    const guia = this.guiaActiva();
    const idx = this.indicePasoActual();
    if (!guia) return null;
    return guia.pasos[idx] ?? null;
  });

  public readonly totalPasos = computed(() => this.guiaActiva()?.pasos.length ?? 0);

  public readonly porcentajeAvance = computed(() => {
    const total = this.totalPasos();
    if (total === 0) return 0;
    return Math.round(((this.indicePasoActual() + 1) / total) * 100);
  });

  public readonly rolActualNormalizado = computed<RolTutorial>(() => {
    const raw = String(
      this.authService.rolActual() ||
        this.authService.usuarioActual()?.usuarioActual?.rol ||
        'VENTANILLA',
    )
      .trim()
      .toUpperCase();

    if (raw.includes('ADMIN') || raw.includes('JEFATURA')) return 'ADMIN';
    if (raw.includes('TITULAC')) return 'TITULACION';
    return 'VENTANILLA';
  });

  public readonly prefijoRutaRol = computed<'/admin' | '/titulacion' | '/ventanilla'>(() => {
    const rol = this.rolActualNormalizado();
    if (rol === 'ADMIN') return '/admin';
    if (rol === 'TITULACION') return '/titulacion';
    return '/ventanilla';
  });

  public readonly guiasDisponibles = computed<GuiaInteractivaConfig[]>(() => {
    const rol = this.rolActualNormalizado();
    const base = this.prefijoRutaRol();

    const catalogo: GuiaInteractivaConfig[] = [
      {
        idGuia: `bienvenida-${rol.toLowerCase()}`,
        titulo: 'Recorrido Esencial de la Estación SIGAH',
        subtitulo: 'Domina la navegación, búsqueda rápida Ctrl + K, alertas OTP y preferencias UX.',
        duracionEstimada: '1 min',
        icono: 'bi-compass-fill',
        etiquetaRol:
          rol === 'ADMIN'
            ? 'Jefatura / Admin'
            : rol === 'TITULACION'
              ? 'Titulación'
              : 'Ventanilla',
        expresionPortada: 'POLA',
        rolesPermitidos: ['VENTANILLA', 'TITULACION', 'ADMIN'],
        pasos: [
          {
            idPaso: 'intro-bienvenida',
            titulo: '¡Hola! Soy Pola, tu guía en SIGAH v3.0',
            descripcion:
              'Te acompañaré paso a paso por los puntos clave de tu estación para que operes con máxima agilidad, precisión y trazabilidad Zero-Trust.',
            tipPro: 'Usa las flechas ← / → de tu teclado para avanzar o presiona Esc cuando quieras salir.',
            posicionPreferida: 'center',
            icono: 'bi-stars',
            expresionPola: 'POLA',
            etiquetaPola: '¡Bienvenid@ al ITD!',
          },
          {
            idPaso: 'topbar-identidad',
            titulo: 'Identidad Activa y Sesión Zero-Trust',
            descripcion:
              'Aquí verificas tu perfil autenticado y el área institucional activa. Cada movimiento queda certificado bajo tu firma digital.',
            selectorCss: '.user-identity-module',
            rutaDestino: `${base}/dashboard`,
            posicionPreferida: 'bottom',
            icono: 'bi-shield-check',
            expresionPola: 'BIEN',
            etiquetaPola: 'Sesión verificada',
          },
          {
            idPaso: 'topbar-buscador',
            titulo: 'Buscador Global y Paleta Mágica Ctrl + K',
            descripcion:
              'Escribe un nombre, matrícula o folio y presiona Enter para ir directo al expediente. También reconoce lectores de código QR y abre la paleta global con Ctrl + K.',
            tipPro: '¡Pruébalo! Ctrl + K te deja navegar a cualquier módulo sin tocar el mouse.',
            selectorCss: '.search-display',
            posicionPreferida: 'bottom',
            icono: 'bi-search',
            expresionPola: 'ASOMBRO',
            etiquetaPola: '¡Atajo turbo!',
          },
          {
            idPaso: 'topbar-controles',
            titulo: 'Densidad, Modo Oscuro y Paseo Navideño',
            descripcion:
              'Ajusta la interfaz a tu ritmo: vista confortable o compacta, iluminación Clara/Oscura WCAG 2.1 AA y el control del Paseo Navideño en la barra superior.',
            selectorCss: '.hardware-controls',
            posicionPreferida: 'bottom',
            icono: 'bi-sliders',
            expresionPola: 'BIEN',
            etiquetaPola: 'A tu medida',
          },
          {
            idPaso: 'topbar-campana',
            titulo: 'Alertas en Vivo y Firma de No Repudio OTP',
            descripcion:
              'Aquí aterrizan tus asignaciones de carpetas físicas, códigos OTP de 6 dígitos y mensajes en tiempo real desde soporte técnico.',
            tipPro: 'Con un clic en la alerta copias el OTP y abres las 6 casillas de firma al instante.',
            selectorCss: '.control-btn.notification',
            posicionPreferida: 'bottom',
            icono: 'bi-bell-fill',
            expresionPola: 'TUTORIAL',
            etiquetaPola: '¿Cómo funciona?',
          },
          {
            idPaso: 'sidebar-menu',
            titulo: 'Menú Operativo Lateral',
            descripcion:
              'Alterna entre tu tablero principal y los módulos transversales (Expedientes, Préstamos, Digitalización OCR y Soporte) o contrae la barra para ganar espacio.',
            selectorCss: '.nav-menu',
            posicionPreferida: 'right',
            icono: 'bi-layout-sidebar-inset',
            expresionPola: 'TUTORIAL',
            etiquetaPola: 'Mapa de módulos',
          },
          {
            idPaso: 'dashboard-kpis',
            titulo: 'Tarjetas KPI Interactivas',
            descripcion:
              'No son solo números: haz clic en cualquier tarjeta superior para filtrar resultados, enfocar áreas clave o disparar accesos directos.',
            selectorCss: '.kpi-grid',
            posicionPreferida: 'bottom',
            icono: 'bi-speedometer2',
            expresionPola: 'GRACIAS',
            etiquetaPola: '¡Todo listo!',
          },
        ],
      },
      {
        idGuia: 'digitalizacion-ocr',
        titulo: 'Digitalización Óptica y Escaneo OCR Automático',
        subtitulo: 'Vincula expedientes, escanea hojas o sube PDFs con extracción automática de caracteres.',
        duracionEstimada: '1 min',
        icono: 'bi-upc-scan',
        etiquetaRol: 'Módulo Transversal',
        expresionPortada: 'ASOMBRO',
        rolesPermitidos: ['VENTANILLA', 'TITULACION', 'ADMIN'],
        pasos: [
          {
            idPaso: 'dig-stepper',
            titulo: 'Flujo Guiado de 3 Pasos',
            descripcion:
              'El indicador vivo te confirma qué falta en todo momento: 1) Vincular expediente, 2) Capturar hojas o subir PDF y 3) Resguardar en Bóveda con OCR.',
            selectorCss: '.workflow-stepper-pill',
            rutaDestino: `${base}/digitalizacion`,
            posicionPreferida: 'bottom',
            icono: 'bi-list-check',
            expresionPola: 'TUTORIAL',
            etiquetaPola: 'Paso a paso',
          },
          {
            idPaso: 'dig-toolbar',
            titulo: 'Escáner Óptico y Subida PDF con OCR Automático',
            descripcion:
              'Vincula por matrícula o nombre y elige entre capturar con cámara/celular o soltar un PDF directo. El motor OCR lee el documento al instante.',
            tipPro: '¡Sorpresa! Si el PDF trae Matrícula o CURP, Pola te muestra chips clicables para vincular el expediente en 1 clic.',
            selectorCss: '.toolbar-section',
            rutaDestino: `${base}/digitalizacion`,
            posicionPreferida: 'bottom',
            icono: 'bi-camera-fill',
            expresionPola: 'ASOMBRO',
            etiquetaPola: '¡Magia OCR!',
          },
          {
            idPaso: 'dig-pipeline',
            titulo: 'Bóveda Caliente y Cola BullMQ',
            descripcion:
              'Consulta los PDFs sellados con SHA-256, inspecciona el texto OCR indexado en PostgreSQL con el botón "OCR" y vigila el progreso asíncrono de BullMQ.',
            selectorCss: '.col-secondary',
            rutaDestino: `${base}/digitalizacion`,
            posicionPreferida: 'left',
            icono: 'bi-cpu-fill',
            expresionPola: 'GRACIAS',
            etiquetaPola: 'Bóveda protegida',
          },
        ],
      },
      {
        idGuia: 'prestamos-custodia',
        titulo: 'Custodia Física, Lector QR y Protocolo OTP',
        subtitulo: 'Administra préstamos activos, vistas duales y devoluciones rápidas sin errores.',
        duracionEstimada: '1 min',
        icono: 'bi-key-fill',
        etiquetaRol: 'Custodia Física',
        expresionPortada: 'TUTORIAL',
        rolesPermitidos: ['VENTANILLA', 'TITULACION', 'ADMIN'],
        pasos: [
          {
            idPaso: 'prest-kpis',
            titulo: 'Filtros Instantáneos desde KPIs',
            descripcion:
              'Haz clic en las 4 tarjetas superiores para aislar carpetas en custodia, OTPs pendientes o alertas SLA que requieren atención prioritaria.',
            selectorCss: '.kpi-grid',
            rutaDestino: `${base}/prestamos`,
            posicionPreferida: 'bottom',
            icono: 'bi-journal-arrow-up',
            expresionPola: 'BIEN',
            etiquetaPola: 'Control total',
          },
          {
            idPaso: 'prest-toolbar',
            titulo: 'Escáner QR, Auditoría SLA y Vistas Duales',
            descripcion:
              'Busca por folio o escanea etiquetas QR, activa el Modo Auditoría SLA y alterna entre Lista Forense, Tarjetas 2×2 o Pantalla Ancha.',
            tipPro: 'Haz clic sobre cualquier fila para encender la barra rápida contextual en la parte superior.',
            selectorCss: '.toolbar-section',
            rutaDestino: `${base}/prestamos`,
            posicionPreferida: 'bottom',
            icono: 'bi-funnel-fill',
            expresionPola: 'ASOMBRO',
            etiquetaPola: '¡Súper ágil!',
          },
          {
            idPaso: 'prest-lateral',
            titulo: 'Entrega de Guardia y Gráfica SLA',
            descripcion:
              'Revisa en vivo la salud de tus tiempos de custodia con la gráfica Donut y genera tu acuse de entrega de guardia en segundos.',
            selectorCss: '.col-secondary',
            rutaDestino: `${base}/prestamos`,
            posicionPreferida: 'left',
            icono: 'bi-pie-chart-fill',
            expresionPola: 'GRACIAS',
            etiquetaPola: '¡Excelente trabajo!',
          },
        ],
      },
      {
        idGuia: 'titulacion-fsm',
        titulo: 'Protocolo de Titulación Integral (3 Fases FSM)',
        subtitulo: 'Recorre Fiscalización RENAPO, Constancia 006-02 y Libro de Actas sin contratiempos.',
        duracionEstimada: '45 seg',
        icono: 'bi-mortarboard-fill',
        etiquetaRol: 'Exclusivo Titulación',
        expresionPortada: 'BIEN',
        rolesPermitidos: ['TITULACION'],
        pasos: [
          {
            idPaso: 'tit-fisc',
            titulo: 'Fase 1: Fiscalización 10/10 y CURP RENAPO',
            descripcion:
              'Valida el expediente documental y verifica la CURP oficial cuidando el candado diario FinOps de Verificamex.',
            selectorCss: '.toolbar-section',
            rutaDestino: '/titulacion/fiscalizacion',
            posicionPreferida: 'bottom',
            icono: 'bi-shield-check',
            expresionPola: 'TUTORIAL',
            etiquetaPola: 'Fase 1 FSM',
          },
          {
            idPaso: 'tit-dict',
            titulo: 'Fase 2: Constancia de No Inconveniencia (006-02)',
            descripcion:
              'Dictamina la modalidad y emite el oficio oficial TecNM-AC-PO-006-02 con formato membretado listo para firma.',
            selectorCss: '.kpi-grid',
            rutaDestino: '/titulacion/dictaminacion',
            posicionPreferida: 'bottom',
            icono: 'bi-file-earmark-check-fill',
            expresionPola: 'BIEN',
            etiquetaPola: 'Fase 2 FSM',
          },
          {
            idPaso: 'tit-sinodo',
            titulo: 'Fase 3: Jurado Sinodal y Libro de Actas',
            descripcion:
              'Asigna el jurado completo, asienta fojas en el Libro de Actas y consulta el historial de participación de cada docente sinodal.',
            selectorCss: '.toolbar-section',
            rutaDestino: '/titulacion/sinodo',
            posicionPreferida: 'bottom',
            icono: 'bi-award-fill',
            expresionPola: 'GRACIAS',
            etiquetaPola: '¡Titulación completa!',
          },
        ],
      },
      {
        idGuia: 'admin-torre-finops',
        titulo: 'Centro de Mando Ejecutivo, Chat WS y FinOps',
        subtitulo: 'Domina el Córtex SHA-256, atiende tickets con burbuja flotante y vigila la bolsa RENAPO.',
        duracionEstimada: '1 min',
        icono: 'bi-broadcast-pin',
        etiquetaRol: 'Exclusivo Administración',
        expresionPortada: 'ASOMBRO',
        rolesPermitidos: ['ADMIN'],
        pasos: [
          {
            idPaso: 'adm-cortex',
            titulo: 'Córtex de Infraestructura de 4 Nodos',
            descripcion:
              'Ejecuta barridos SHA-256, supervisa Bóveda Fría (.ZIP nivel 9), sincroniza Workers BullMQ y purga la caché LRU con confirmación preventiva.',
            selectorCss: '.admin-cortex-nodes-grid',
            rutaDestino: '/admin/dashboard',
            posicionPreferida: 'top',
            icono: 'bi-cpu-fill',
            expresionPola: 'ASOMBRO',
            etiquetaPola: '¡Poder ejecutivo!',
          },
          {
            idPaso: 'adm-torre-chat',
            titulo: 'Chat en Vivo Auto-Expansible y Burbuja Flotante',
            descripcion:
              'Al abrir un ticket el chat se expande automáticamente. Usa el botón "Burbuja" para seguir conversando desde la esquina inferior derecha mientras auditas FinOps.',
            tipPro: 'Usa las respuestas rápidas de 1 clic para notificar liberaciones de folio o desbloqueos RENAPO.',
            selectorCss: '.support-live-split-console',
            rutaDestino: '/admin/torre-soporte-finops',
            posicionPreferida: 'top',
            icono: 'bi-chat-dots-fill',
            expresionPola: 'TUTORIAL',
            etiquetaPola: 'Soporte en vivo',
          },
          {
            idPaso: 'adm-finops',
            titulo: 'Control Presupuestal FinOps RENAPO (100 Tokens)',
            descripcion:
              'Supervisa el saldo real de tokens Verificamex, libera candados diarios con justificación y emite el Acta Oficial FinOps en PDF con sello QR.',
            selectorCss: '.col-secondary',
            rutaDestino: '/admin/torre-soporte-finops',
            posicionPreferida: 'left',
            icono: 'bi-coin',
            expresionPola: 'GRACIAS',
            etiquetaPola: '¡Gobernanza ITD!',
          },
        ],
      },
    ];

    return catalogo.filter((g) => g.rolesPermitidos.includes(rol));
  });

  public readonly totalCompletadasRol = computed(() => {
    const idsDisponibles = new Set(this.guiasDisponibles().map((g) => g.idGuia));
    return this.completadas().filter((id) => idsDisponibles.has(id)).length;
  });

  public readonly porcentajeProgresoHub = computed(() => {
    const total = this.guiasDisponibles().length;
    if (total === 0) return 0;
    return Math.round((this.totalCompletadasRol() / total) * 100);
  });

  public readonly tieneGuiasPendientes = computed(
    () => this.totalCompletadasRol() < this.guiasDisponibles().length,
  );

  public readonly saludoPolaHub = computed(() => {
    const comp = this.totalCompletadasRol();
    const total = this.guiasDisponibles().length;
    if (comp === 0) return '¡Hola! Elige una guía y recorremos SIGAH juntos.';
    if (comp < total) return `¡Vas genial! Llevas ${comp} de ${total} guías dominadas.`;
    return '¡Eres expert@ SIGAH ITD! Puedes repasar cualquier guía cuando gustes.';
  });

  public readonly rutaPolaHub = computed(() => {
    const comp = this.totalCompletadasRol();
    const total = this.guiasDisponibles().length;
    if (comp > 0 && comp >= total) return RUTAS_MASCOTA_POLA.GRACIAS;
    return RUTAS_MASCOTA_POLA.POLA;
  });

  obtenerRutaMascota(expresion: ExpresionPola): string {
    return RUTAS_MASCOTA_POLA[expresion] || RUTAS_MASCOTA_POLA.POLA;
  }

  abrirHub(): void {
    this.celebracionGuia.set(null);
    this.hubAbierto.set(true);
  }

  cerrarHub(): void {
    this.hubAbierto.set(false);
  }

  alternarHub(): void {
    if (this.celebracionGuia()) {
      this.cerrarCelebracion();
      return;
    }
    if (this.estaEnRecorrido()) {
      this.cerrarRecorrido();
      return;
    }
    this.hubAbierto.set(!this.hubAbierto());
  }

  async iniciarGuia(idGuia?: string): Promise<void> {
    const disponibles = this.guiasDisponibles();
    if (disponibles.length === 0) return;

    const guia =
      (idGuia ? disponibles.find((g) => g.idGuia === idGuia) : null) ||
      this.detectarGuiaContextual() ||
      disponibles[0];

    this.hubAbierto.set(false);
    this.celebracionGuia.set(null);
    this.guiaActiva.set(guia);
    this.indicePasoActual.set(0);
    await this.asegurarRutaDelPaso(guia.pasos[0]);
  }

  async siguientePaso(): Promise<void> {
    const guia = this.guiaActiva();
    if (!guia) return;

    const siguienteIdx = this.indicePasoActual() + 1;
    if (siguienteIdx >= guia.pasos.length) {
      this.completarGuiaActual();
      return;
    }

    this.indicePasoActual.set(siguienteIdx);
    await this.asegurarRutaDelPaso(guia.pasos[siguienteIdx]);
  }

  async pasoAnterior(): Promise<void> {
    const guia = this.guiaActiva();
    if (!guia) return;

    const anteriorIdx = this.indicePasoActual() - 1;
    if (anteriorIdx < 0) return;

    this.indicePasoActual.set(anteriorIdx);
    await this.asegurarRutaDelPaso(guia.pasos[anteriorIdx]);
  }

  async irAPaso(indice: number): Promise<void> {
    const guia = this.guiaActiva();
    if (!guia || indice < 0 || indice >= guia.pasos.length) return;
    this.indicePasoActual.set(indice);
    await this.asegurarRutaDelPaso(guia.pasos[indice]);
  }

  cerrarRecorrido(): void {
    this.guiaActiva.set(null);
    this.indicePasoActual.set(0);
    this.navegandoPaso.set(false);
  }

  cerrarCelebracion(): void {
    this.celebracionGuia.set(null);
  }

  estaCompletada(idGuia: string): boolean {
    return this.completadas().includes(idGuia);
  }

  reiniciarProgreso(): void {
    this.completadas.set([]);
    localStorage.removeItem(this.STORAGE_KEY);
    this.notificaciones.mostrar(
      'info',
      'Progreso Reiniciado',
      'Todas las guías interactivas con Pola volvieron a estado pendiente.',
    );
  }

  private detectarGuiaContextual(): GuiaInteractivaConfig | null {
    const url = (this.router.url || '').toLowerCase();
    const lista = this.guiasDisponibles();
    if (url.includes('/digitalizacion')) {
      return lista.find((g) => g.idGuia === 'digitalizacion-ocr') || null;
    }
    if (url.includes('/prestamos')) {
      return lista.find((g) => g.idGuia === 'prestamos-custodia') || null;
    }
    if (url.includes('/torre-soporte-finops')) {
      return lista.find((g) => g.idGuia === 'admin-torre-finops') || null;
    }
    if (url.includes('/fiscalizacion') || url.includes('/dictaminacion') || url.includes('/sinodo')) {
      return lista.find((g) => g.idGuia === 'titulacion-fsm') || null;
    }
    return lista[0] || null;
  }

  private async asegurarRutaDelPaso(paso?: PasoTutorialInteractivo): Promise<void> {
    if (!paso?.rutaDestino) return;
    const actual = (this.router.url || '').split('?')[0];
    if (actual === paso.rutaDestino) return;

    this.navegandoPaso.set(true);
    try {
      await this.router.navigateByUrl(paso.rutaDestino);
    } finally {
      setTimeout(() => this.navegandoPaso.set(false), 320);
    }
  }

  private completarGuiaActual(): void {
    const guia = this.guiaActiva();
    if (!guia) return;

    const actuales = new Set(this.completadas());
    actuales.add(guia.idGuia);
    const arreglo = Array.from(actuales);
    this.completadas.set(arreglo);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(arreglo));

    this.cerrarRecorrido();
    this.celebracionGuia.set(guia);
  }

  private cargarCompletadas(): string[] {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}