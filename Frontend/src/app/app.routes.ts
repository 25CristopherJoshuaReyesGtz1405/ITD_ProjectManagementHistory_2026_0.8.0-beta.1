import { Routes } from '@angular/router';
import { rolGuard } from '../ConfiguracionesActivas/GuardiaActivo/rol.guard';
import { cambiosSinGuardarGuard } from '../ConfiguracionesActivas/GuardiaActivo/cambios-sin-guardar.guard';

// ============================================================================
// RUTAS TRANSVERSALES COMPARTIDAS (ADMIN, TITULACIÓN Y VENTANILLA)
// ============================================================================
const RUTAS_TRANSVERSALES_ARCHIVO: Routes = [
  {
    path: 'expedientes',
    canDeactivate: [cambiosSinGuardarGuard],
    loadComponent: () =>
      import(
        './../ModulosActivos/ModuloVentanilla/ModulosActivos/panel-expedientes-generales/panel-expedientes-generales'
      ).then((m) => m.PanelExpedientesGenerales),
  },
  {
    path: 'prestamos',
    loadComponent: () =>
      import(
        '../ModulosActivos/ModuloVentanilla/ModulosActivos/panel-prestamos-activos/panel-prestamos-activos'
      ).then((m) => m.PanelPrestamosActivos),
  },
  {
    path: 'digitalizacion',
    canDeactivate: [cambiosSinGuardarGuard],
    loadComponent: () =>
      import(
        './../ModulosActivos/ModuloVentanilla/ModulosActivos/panel-digitalizacion-expediente/panel-digitalizacion-expediente'
      ).then((m) => m.PanelDigitalizacionExpediente),
  },
];

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },

  // ==========================================================================
  // ACCESO PÚBLICO Y FE PÚBLICA QR
  // ==========================================================================
  {
    path: 'login',
    loadComponent: () =>
      import('./../ModulosActivos/ModuloAutenticacion/iniciar-sesion/iniciar-sesion').then(
        (m) => m.IniciarSesion,
      ),
  },
  {
    path: 'recuperar-acceso',
    loadComponent: () =>
      import('./../ModulosActivos/ModuloAutenticacion/recuperar-acceso/recuperar-acceso').then(
        (m) => m.RecuperarAcceso,
      ),
  },
  {
    path: 'verificar',
    loadComponent: () =>
      import('../ModulosActivos/ModuloPublico/panel-verificacion-qr/panel-verificacion-qr').then(
        (m) => m.PanelVerificacionQr,
      ),
    title: 'Verificación Oficial QR • SIGAH ITD',
  },
  {
    path: 'verificar/:folio/:hash',
    loadComponent: () =>
      import('../ModulosActivos/ModuloPublico/panel-verificacion-qr/panel-verificacion-qr').then(
        (m) => m.PanelVerificacionQr,
      ),
    title: 'Verificación Oficial QR • SIGAH ITD',
  },

  // ==========================================================================
  // 1. MÓDULO DE ADMINISTRACIÓN GENERAL Y GOBERNANZA (JEFATURA)
  // ==========================================================================
  {
    path: 'admin',
    canActivate: [rolGuard],
    data: { rolRequerido: 'Administrador' },
    loadComponent: () =>
      import(
        './../ModulosActivos/ModuloAdmnistrador/ModulosActivos/panel-layout-admin/panel-layout-admin'
      ).then((m) => m.PanelLayoutAdmin),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import(
            './../ModulosActivos/ModuloAdmnistrador/ModulosActivos/panel-principal-administrador/panel-principal-administrador'
          ).then((m) => m.PanelPrincipalAdministrador),
      },
      {
        path: 'auditoria-boveda',
        loadComponent: () =>
          import(
            './../ModulosActivos/ModuloAdmnistrador/ModulosActivos/panel-auditoria-boveda/panel-auditoria-boveda'
          ).then((m) => m.PanelAuditoriaBoveda),
      },
      {
        path: 'gobernanza-operativa',
        loadComponent: () =>
          import(
            './../ModulosActivos/ModuloAdmnistrador/ModulosActivos/panel-gobernanza-operativa/panel-gobernanza-operativa'
          ).then((m) => m.PanelGobernanzaOperativa),
      },
      {
        path: 'torre-soporte-finops',
        loadComponent: () =>
          import(
            './../ModulosActivos/ModuloAdmnistrador/ModulosActivos/panel-torre-soporte-finops/panel-torre-soporte-finops'
          ).then((m) => m.PanelTorreSoporteFinops),
      },
      {
        path: 'prestamos',
        loadComponent: () =>
          import(
            './../ModulosActivos/ModuloAdmnistrador/ModulosActivos/panel-custodia-fisica-admin/panel-custodia-fisica-admin'
          ).then((m) => m.PanelCustodiaFisicaAdmin),
      },
      ...RUTAS_TRANSVERSALES_ARCHIVO,
      {
        path: 'health',
        loadComponent: () =>
          import(
            './../ModulosActivos/ModuloAdmnistrador/ModulosActivos/panel-salud-infraestructura-admin/panel-salud-infraestructura-admin'
          ).then((m) => m.PanelSaludInfraestructuraAdmin),
      },
    ],
  },

  // ==========================================================================
  // 2. MÓDULO DE TITULACIÓN INTEGRAL
  // ==========================================================================
  {
    path: 'titulacion',
    canActivate: [rolGuard],
    data: { rolRequerido: 'Titulacion' },
    loadComponent: () =>
      import('./../ModulosActivos/ModuloTitulacion/ModulosActivos/panel-layout/panel-layout').then(
        (m) => m.PanelLayout,
      ),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import(
            '../ModulosActivos/ModuloTitulacion/ModulosActivos/panel-principal-titulacion/panel-principal-titulacion'
          ).then((m) => m.PanelPrincipalTitulacion),
      },
      {
        path: 'fiscalizacion',
        canDeactivate: [cambiosSinGuardarGuard],
        loadComponent: () =>
          import(
            '../ModulosActivos/ModuloTitulacion/ModulosActivos/panel-fiscalizacion/panel-fiscalizacion'
          ).then((m) => m.PanelFiscalizacion),
      },
      {
        path: 'dictaminacion',
        canDeactivate: [cambiosSinGuardarGuard],
        loadComponent: () =>
          import(
            '../ModulosActivos/ModuloTitulacion/ModulosActivos/panel-no-inconveniencia/panel-no-inconveniencia'
          ).then((m) => m.PanelNoInconveniencia),
      },
      {
        path: 'sinodo',
        canDeactivate: [cambiosSinGuardarGuard],
        loadComponent: () =>
          import(
            '../ModulosActivos/ModuloTitulacion/ModulosActivos/panel-sinodal-actas/panel-sinodal-actas'
          ).then((m) => m.PanelSinodalActas),
      },
      ...RUTAS_TRANSVERSALES_ARCHIVO,
      {
        path: 'soporte',
        loadComponent: () =>
          import(
            './../ModulosActivos/ModuloTitulacion/ModulosActivos/panel-soporte-tecnico/panel-soporte-tecnico'
          ).then((m) => m.PanelSoporteTecnico),
      },
    ],
  },

  // ==========================================================================
  // 3. MÓDULO DE VENTANILLA Y ARCHIVO HISTÓRICO
  // ==========================================================================
  {
    path: 'ventanilla',
    canActivate: [rolGuard],
    data: { rolRequerido: 'Ventanilla' },
    loadComponent: () =>
      import('./../ModulosActivos/ModuloVentanilla/ModulosActivos/panel-layout/panel-layout').then(
        (m) => m.PanelLayout,
      ),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import(
            '../ModulosActivos/ModuloVentanilla/ModulosActivos/panel-principal/panel-principal'
          ).then((m) => m.PanelPrincipal),
      },
      ...RUTAS_TRANSVERSALES_ARCHIVO,
      {
        path: 'soporte',
        loadComponent: () =>
          import(
            '../ModulosActivos/ModuloVentanilla/ModulosActivos/panel-soporte-tecnico/panel-soporte-tecnico'
          ).then((m) => m.PanelSoporteTecnico),
      },
    ],
  },

  { path: '**', redirectTo: 'login' },
];