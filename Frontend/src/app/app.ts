import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificacionesShared } from '../ModulosActivos/ModuloComponentesActivos/notificaciones-shared/notificaciones-shared';
import { IndicadorConectividadSigah } from '../ModulosActivos/ModuloComponentesActivos/indicador-conectividad-sigah/indicador-conectividad-sigah';
import { PaletaComandosSigah } from '../ModulosActivos/ModuloComponentesActivos/paleta-comandos-sigah/paleta-comandos-sigah';
import { TutorialInteractivoSigah } from '../ModulosActivos/ModuloComponentesActivos/tutorial-interactivo-sigah/tutorial-interactivo-sigah';

@Component({
  selector: 'app-root',
  imports: 
  [
    RouterOutlet, 
    NotificacionesShared, 
    IndicadorConectividadSigah, 
    PaletaComandosSigah, 
    TutorialInteractivoSigah
  ],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('Frontend');
}
