import {
  Component,
  HostListener,
  OnDestroy,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  TutorialInteractivoService,
  PasoTutorialInteractivo,
  RUTAS_MASCOTA_POLA,
} from '../../../ServiciosActivos/tutorial-interactivo.service';

export interface RectSpotlight {
  top: number;
  left: number;
  width: number;
  height: number;
}

@Component({
  selector: 'app-tutorial-interactivo-sigah',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tutorial-interactivo-sigah.html',
  styleUrl: './tutorial-interactivo-sigah.scss',
})
export class TutorialInteractivoSigah implements OnDestroy {
  public readonly tutorial = inject(TutorialInteractivoService);
  public readonly rutaPolaGracias = RUTAS_MASCOTA_POLA.GRACIAS;

  public readonly rectObjetivo = signal<RectSpotlight | null>(null);
  public readonly estiloTarjeta = signal<Record<string, string>>({});
  public readonly animandoTransicionPaso = signal<boolean>(false);

  public readonly confetiItems = Array.from({ length: 18 }, (_, i) => ({
    id: i,
    left: `${(i * 5.7 + 3) % 94}%`,
    delay: `${(i % 6) * 0.14}s`,
    duration: `${2.2 + (i % 4) * 0.35}s`,
    tono: i % 4 === 0 ? 'guinda' : i % 4 === 1 ? 'gold' : i % 4 === 2 ? 'green' : 'ivory',
  }));

  private timerReintento?: ReturnType<typeof setTimeout>;
  private timerAnim?: ReturnType<typeof setTimeout>;
  private rafId?: number;

  constructor() {
    effect(() => {
      const paso = this.tutorial.pasoActual();
      const navegando = this.tutorial.navegandoPaso();

      if (!paso) {
        this.limpiarTemporizadores();
        this.rectObjetivo.set(null);
        return;
      }

      // Dispara micro-rebote de Pola y de la tarjeta al cambiar de paso
      this.animandoTransicionPaso.set(false);
      if (this.timerAnim) clearTimeout(this.timerAnim);
      this.timerAnim = setTimeout(() => this.animandoTransicionPaso.set(true), 20);

      if (navegando) {
        this.rectObjetivo.set(null);
        this.posicionarCentrada();
        return;
      }

      this.localizarYPosicionar(paso, 0);
    });
  }

  ngOnDestroy(): void {
    this.limpiarTemporizadores();
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  alCambiarViewport(): void {
    const paso = this.tutorial.pasoActual();
    if (!paso || this.tutorial.navegandoPaso()) return;

    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => this.calcularPosicionExacta(paso));
  }

  @HostListener('document:keydown', ['$event'])
  alPresionarTecla(event: KeyboardEvent): void {
    if (this.tutorial.celebracionGuia()) {
      if (event.key === 'Escape' || event.key === 'Enter') {
        event.preventDefault();
        this.tutorial.cerrarCelebracion();
      }
      return;
    }

    if (this.tutorial.hubAbierto()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.tutorial.cerrarHub();
      }
      return;
    }

    if (!this.tutorial.estaEnRecorrido()) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      this.tutorial.cerrarRecorrido();
    } else if (event.key === 'ArrowRight' || event.key === 'Enter') {
      event.preventDefault();
      this.tutorial.siguientePaso();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.tutorial.pasoAnterior();
    }
  }

  private limpiarTemporizadores(): void {
    if (this.timerReintento) clearTimeout(this.timerReintento);
    if (this.timerAnim) clearTimeout(this.timerAnim);
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  private localizarYPosicionar(paso: PasoTutorialInteractivo, intento: number): void {
    if (this.timerReintento) clearTimeout(this.timerReintento);

    if (!paso.selectorCss || paso.posicionPreferida === 'center') {
      this.rectObjetivo.set(null);
      this.posicionarCentrada();
      return;
    }

    const el = document.querySelector(paso.selectorCss) as HTMLElement | null;
    if (!el) {
      if (intento < 8) {
        this.timerReintento = setTimeout(() => this.localizarYPosicionar(paso, intento + 1), 160);
      } else {
        this.rectObjetivo.set(null);
        this.posicionarCentrada();
      }
      return;
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });

    this.timerReintento = setTimeout(() => {
      this.calcularPosicionExacta(paso);
    }, intento === 0 ? 220 : 120);
  }

  private calcularPosicionExacta(paso: PasoTutorialInteractivo): void {
    if (!paso.selectorCss || paso.posicionPreferida === 'center') {
      this.rectObjetivo.set(null);
      this.posicionarCentrada();
      return;
    }

    const el = document.querySelector(paso.selectorCss) as HTMLElement | null;
    if (!el) {
      this.rectObjetivo.set(null);
      this.posicionarCentrada();
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      this.rectObjetivo.set(null);
      this.posicionarCentrada();
      return;
    }

    const pad = 8;
    const spotlight: RectSpotlight = {
      top: Math.max(6, r.top - pad),
      left: Math.max(6, r.left - pad),
      width: Math.min(window.innerWidth - 12, r.width + pad * 2),
      height: Math.min(window.innerHeight - 12, r.height + pad * 2),
    };
    this.rectObjetivo.set(spotlight);

    if (window.innerWidth < 760) {
      this.estiloTarjeta.set({
        left: '50%',
        bottom: '20px',
        top: 'auto',
        transform: 'translateX(-50%)',
      });
      return;
    }

    const cardW = 435;
    const cardH = 290;
    const gap = 20;
    const margin = 16;

    const pref = paso.posicionPreferida || 'bottom';
    let top = spotlight.top + spotlight.height + gap;
    let left = spotlight.left + spotlight.width / 2 - cardW / 2;

    if (pref === 'top' || (pref === 'bottom' && top + cardH > window.innerHeight - margin)) {
      const candidatoTop = spotlight.top - cardH - gap;
      if (candidatoTop >= margin) {
        top = candidatoTop;
      } else {
        top = Math.max(margin, window.innerHeight - cardH - margin);
      }
    } else if (pref === 'right') {
      const candidatoLeft = spotlight.left + spotlight.width + gap;
      if (candidatoLeft + cardW <= window.innerWidth - margin) {
        left = candidatoLeft;
        top = spotlight.top + spotlight.height / 2 - cardH / 2;
      }
    } else if (pref === 'left') {
      const candidatoLeft = spotlight.left - cardW - gap;
      if (candidatoLeft >= margin) {
        left = candidatoLeft;
        top = spotlight.top + spotlight.height / 2 - cardH / 2;
      }
    }

    left = Math.max(margin, Math.min(left, window.innerWidth - cardW - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - cardH - margin));

    this.estiloTarjeta.set({
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      bottom: 'auto',
      transform: 'none',
    });
  }

  private posicionarCentrada(): void {
    this.estiloTarjeta.set({
      top: '50%',
      left: '50%',
      bottom: 'auto',
      transform: 'translate(-50%, -50%)',
    });
  }
}