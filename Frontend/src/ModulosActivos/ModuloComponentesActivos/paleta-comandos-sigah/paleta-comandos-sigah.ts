import {
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from '../../../ServiciosActivos/auth.service';
import { TemaService } from '../../../ServiciosActivos/tema.service';
import { PreferenciasUxService } from '../../../ServiciosActivos/preferencias-ux.service';
import { ExpedienteService } from '../../../ServiciosActivos/expediente.service';
import { NotificacionesService } from '../../../ServiciosActivos/notificaciones.service';
import { Expediente } from '../../../ModelosActivos/ModelosAplicacion.model';
import { TutorialInteractivoService } from '../../../ServiciosActivos/tutorial-interactivo.service';

interface ComandoRapido {
  id: string;
  titulo: string;
  subtitulo: string;
  icono: string;
  categoria: 'NAVEGACION' | 'ACCION';
  ejecutar: () => void;
}

@Component({
  selector: 'app-paleta-comandos-sigah',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './paleta-comandos-sigah.html',
  styleUrl: './paleta-comandos-sigah.scss',
})
export class PaletaComandosSigah {
  @ViewChild('inputPaleta') inputPaleta?: ElementRef<HTMLInputElement>;

  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly temaService = inject(TemaService);
  private readonly uxPrefs = inject(PreferenciasUxService);
  private readonly expedienteService = inject(ExpedienteService);
  private readonly notificaciones = inject(NotificacionesService);

  public readonly abierta = signal(false);
  public readonly consulta = signal('');
  public readonly indiceActivo = signal(0);
  public readonly buscandoExpedientes = signal(false);
  public readonly expedientesEncontrados = signal<Expediente[]>([]);

  private readonly tutorialService = inject(TutorialInteractivoService);

  // Detector Zero-Mouse para lectores de código de barras / QR (ráfaga < 55ms por tecla)
  private bufferEscaner = '';
  private ultimaTeclaMs = 0;
  private debounceBusqueda?: ReturnType<typeof setTimeout>;

  private get prefijoRutaRol(): '/admin' | '/titulacion' | '/ventanilla' {
    const rol = String(this.authService.rolActual() || '').toUpperCase();
    if (rol.includes('ADMIN') || rol.includes('JEFATURA')) return '/admin';
    if (rol.includes('TITULACION')) return '/titulacion';
    return '/ventanilla';
  }

  public readonly comandosBase = computed<ComandoRapido[]>(() => {
    const base = this.prefijoRutaRol;
    const lista: ComandoRapido[] = [
      {
        id: 'nav-dashboard',
        titulo: 'Panel Principal',
        subtitulo: `Ir a ${base}/dashboard`,
        icono: 'bi-grid-1x2-fill',
        categoria: 'NAVEGACION',
        ejecutar: () => this.router.navigate([`${base}/dashboard`]),
      },
      {
        id: 'nav-expedientes',
        titulo: 'Acervo General de Expedientes',
        subtitulo: 'Consultar, buscar y gestionar expedientes',
        icono: 'bi-folder2-open',
        categoria: 'NAVEGACION',
        ejecutar: () => this.router.navigate([`${base}/expedientes`]),
      },
      {
        id: 'nav-prestamos',
        titulo: 'Custodia Física y Préstamos OTP',
        subtitulo: 'Préstamos activos, entregas y devoluciones',
        icono: 'bi-key-fill',
        categoria: 'NAVEGACION',
        ejecutar: () => this.router.navigate([`${base}/prestamos`]),
      },
      {
        id: 'nav-digitalizacion',
        titulo: 'Estación de Digitalización y OCR',
        subtitulo: 'Cargar PDFs con sellado SHA-256',
        icono: 'bi-upc-scan',
        categoria: 'NAVEGACION',
        ejecutar: () => this.router.navigate([`${base}/digitalizacion`]),
      },
      {
        id: 'acc-tutorial-interactivo',
        titulo: 'Abrir Tutoriales Interactivos',
        subtitulo: 'Guías guiadas paso a paso según tu rol y pantalla',
        icono: 'bi-mortarboard-fill',
        categoria: 'ACCION',
        ejecutar: () => this.tutorialService.abrirHub(),
      },
    ];

    if (base === '/admin') {
      lista.push(
        {
          id: 'nav-auditoria',
          titulo: 'Auditoría Criptográfica y Bóveda',
          subtitulo: 'Integridad SHA-256 y Bóveda Fría',
          icono: 'bi-shield-lock-fill',
          categoria: 'NAVEGACION',
          ejecutar: () => this.router.navigate(['/admin/auditoria-boveda']),
        },
        {
          id: 'nav-gobernanza',
          titulo: 'Gobernanza Operativa',
          subtitulo: 'Personal, Sinodales, FSM y B2B',
          icono: 'bi-people-fill',
          categoria: 'NAVEGACION',
          ejecutar: () => this.router.navigate(['/admin/gobernanza-operativa']),
        },
        {
          id: 'nav-torre',
          titulo: 'Torre de Soporte y FinOps RENAPO',
          subtitulo: 'Tickets WebSocket y cuota Verificamex',
          icono: 'bi-headset',
          categoria: 'NAVEGACION',
          ejecutar: () => this.router.navigate(['/admin/torre-soporte-finops']),
        },
        {
          id: 'nav-health',
          titulo: 'Salud de Infraestructura SRE & DLQ',
          subtitulo: 'PostgreSQL, Node V8, BullMQ y PDF SRE',
          icono: 'bi-activity',
          categoria: 'NAVEGACION',
          ejecutar: () => this.router.navigate(['/admin/health']),
        },
      );
    } else if (base === '/titulacion') {
      lista.push(
        {
          id: 'nav-fisc',
          titulo: 'Fase 1: Fiscalización y RENAPO',
          subtitulo: 'Revisión documental y CURP',
          icono: 'bi-person-vcard-fill',
          categoria: 'NAVEGACION',
          ejecutar: () => this.router.navigate(['/titulacion/fiscalizacion']),
        },
        {
          id: 'nav-dict',
          titulo: 'Fase 2: Constancia de No Inconveniencia',
          subtitulo: 'Dictaminación TecNM-AC-PO-006-02',
          icono: 'bi-file-earmark-check-fill',
          categoria: 'NAVEGACION',
          ejecutar: () => this.router.navigate(['/titulacion/dictaminacion']),
        },
        {
          id: 'nav-sinodo',
          titulo: 'Fase 3: Sínodo, Acto Protocolario y Libro',
          subtitulo: 'Asentamiento de actas',
          icono: 'bi-award-fill',
          categoria: 'NAVEGACION',
          ejecutar: () => this.router.navigate(['/titulacion/sinodo']),
        },
      );
    }

    lista.push(
      {
        id: 'act-densidad',
        titulo:
          this.uxPrefs.densidad() === 'compacta'
            ? 'Cambiar densidad a Confortable'
            : 'Cambiar densidad a Compacta (alto volumen)',
        subtitulo: 'Ajusta el espaciado de tablas y tarjetas',
        icono: 'bi-view-stacked',
        categoria: 'ACCION',
        ejecutar: () => this.uxPrefs.alternarDensidad(),
      },
      {
        id: 'act-tema',
        titulo: 'Alternar Tema Claro / Oscuro',
        subtitulo: 'Cambia la iluminación institucional',
        icono: 'bi-moon-stars-fill',
        categoria: 'ACCION',
        ejecutar: () => this.temaService.alternarTema(),
      },
    );

    return lista;
  });

  public readonly comandosFiltrados = computed<ComandoRapido[]>(() => {
    const q = this.consulta().trim().toLowerCase();
    const base = this.comandosBase();
    if (!q) return base;
    return base.filter(
      (c) =>
        c.titulo.toLowerCase().includes(q) ||
        c.subtitulo.toLowerCase().includes(q),
    );
  });

  @HostListener('window:keydown', ['$event'])
  manejarAtajosGlobales(event: KeyboardEvent): void {
    if (!this.authService.estaAutenticado()) return;

    // 1. Atajo maestro Ctrl+K / Cmd+K
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.abierta() ? this.cerrar() : this.abrir();
      return;
    }

    if (this.abierta()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.cerrar();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        const total = this.comandosFiltrados().length + this.expedientesEncontrados().length;
        if (total > 0) this.indiceActivo.update((i) => (i + 1) % total);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const total = this.comandosFiltrados().length + this.expedientesEncontrados().length;
        if (total > 0) this.indiceActivo.update((i) => (i - 1 + total) % total);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        this.ejecutarIndiceActual();
      }
      return;
    }

    // 2. Detección Zero-Mouse de lector físico de barras/QR cuando no hay un input enfocado
    const tag = (event.target as HTMLElement)?.tagName || '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;

    const ahora = Date.now();
    if (ahora - this.ultimaTeclaMs > 85) {
      this.bufferEscaner = '';
    }
    this.ultimaTeclaMs = ahora;

    if (event.key === 'Enter' && this.bufferEscaner.length >= 6) {
      const codigoEscaneado = this.bufferEscaner.trim().toUpperCase();
      this.bufferEscaner = '';
      this.procesarCodigoEscaneado(codigoEscaneado);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      this.bufferEscaner += event.key;
    }
  }

  abrir(terminoInicial = ''): void {
    this.abierta.set(true);
    this.consulta.set(terminoInicial);
    this.indiceActivo.set(0);
    this.expedientesEncontrados.set([]);
    setTimeout(() => this.inputPaleta?.nativeElement.focus(), 30);
    if (terminoInicial.trim().length >= 3) {
      this.buscarEnServidor(terminoInicial);
    }
  }

  cerrar(): void {
    this.abierta.set(false);
    this.consulta.set('');
    this.expedientesEncontrados.set([]);
  }

  alEscribirConsulta(valor: string): void {
    this.consulta.set(valor);
    this.indiceActivo.set(0);

    if (this.debounceBusqueda) clearTimeout(this.debounceBusqueda);
    const limpio = valor.trim();
    if (limpio.length < 3) {
      this.expedientesEncontrados.set([]);
      this.buscandoExpedientes.set(false);
      return;
    }

    this.buscandoExpedientes.set(true);
    this.debounceBusqueda = setTimeout(() => this.buscarEnServidor(limpio), 260);
  }

  private buscarEnServidor(termino: string): void {
    this.expedienteService.buscarExpedientes({ termino }).subscribe({
      next: (lista) => {
        this.expedientesEncontrados.set((lista || []).slice(0, 6));
        this.buscandoExpedientes.set(false);
      },
      error: () => {
        this.expedientesEncontrados.set([]);
        this.buscandoExpedientes.set(false);
      },
    });
  }

  ejecutarComando(cmd: ComandoRapido): void {
    this.cerrar();
    cmd.ejecutar();
  }

  irAExpediente(exp: Expediente): void {
    this.cerrar();
    this.router.navigate([`${this.prefijoRutaRol}/expedientes`], {
      queryParams: { q: exp.numControl },
    });
  }

  private ejecutarIndiceActual(): void {
    const cmds = this.comandosFiltrados();
    const idx = this.indiceActivo();
    if (idx < cmds.length) {
      this.ejecutarComando(cmds[idx]);
      return;
    }
    const exp = this.expedientesEncontrados()[idx - cmds.length];
    if (exp) this.irAExpediente(exp);
  }

  private procesarCodigoEscaneado(codigo: string): void {
    // Limpia URLs QR o prefijos de etiqueta de caja/expediente
    const matricula = codigo.replace(/^.*\/(VERIFICAR|EXP)\//i, '').replace(/^FD-/i, '');
    this.notificaciones.mostrar(
      'info',
      'Lectura Zero-Mouse Detectada',
      `Buscando matrícula escaneada: ${matricula}`,
    );
    this.router.navigate([`${this.prefijoRutaRol}/expedientes`], {
      queryParams: { q: matricula },
    });
  }
}