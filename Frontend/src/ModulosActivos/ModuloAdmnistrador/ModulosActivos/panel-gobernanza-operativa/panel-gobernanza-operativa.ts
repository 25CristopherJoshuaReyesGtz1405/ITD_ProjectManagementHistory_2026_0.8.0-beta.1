import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { TarjetaStadistic } from '../../../ModuloVentanilla/ModuloComponentes/tarjeta-stadistic/tarjeta-stadistic';
import { ModalAsignarCustodiaAdmin } from '../../ModuloComponentes/modal-asignar-custodia-admin/modal-asignar-custodia-admin';
import {
  ModalGobernanzaEntidadAdmin,
  ModoModalGobernanza
} from '../../ModuloComponentes/modal-gobernanza-entidad-admin/modal-gobernanza-entidad-admin';

import {
  AdminGobernanzaService,
  OperadorInstitucionalItem,
  SinodalCatAdminItem,
  ConvenioB2BItem,
  PrestamoGlobalAdminItem,
  EstadoSaludInfraestructuraAdmin
} from '../../../../ServiciosActivos/admin-gobernanza.service';
import { ImpresionService } from '../../../../ServiciosActivos/impresion.service';
import { AuthService } from '../../../../ServiciosActivos/auth.service';
import { NotificacionesService } from '../../../../ServiciosActivos/notificaciones.service';
import { copiarTextoCompatibleHttp } from '../../../../ConfiguracionesActivas/Utilidades/compatibilidad-http.util';

export type EstacionGobernanza =
  | 'OPERADORES_ZERO_TRUST'
  | 'CATALOGO_SINODALES'
  | 'CONVENIOS_B2B_API';

export interface SegmentoDonutRol {
  rol: string;
  total: number;
  porcentaje: number;
  colorHex: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

@Component({
  selector: 'app-panel-gobernanza-operativa',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TarjetaStadistic,
    ModalAsignarCustodiaAdmin,
    ModalGobernanzaEntidadAdmin
  ],
  templateUrl: './panel-gobernanza-operativa.html',
  styleUrl: './panel-gobernanza-operativa.scss',
  providers: [DatePipe]
})
export class PanelGobernanzaOperativa implements OnInit {
  private adminService = inject(AdminGobernanzaService);
  private impresionService = inject(ImpresionService);
  private authService = inject(AuthService);
  private notificaciones = inject(NotificacionesService);
  private cdr = inject(ChangeDetectorRef);

  // Perímetro del anillo radial SVG (2 * PI * 37 = 232.5)
  private readonly CIRCUNFERENCIA_RADIAL = 232.5;
  private readonly PALETA_ROLES: Record<string, string> = {
    ADMIN: '#5a121c',
    JEFATURA: '#c5a059',
    TITULACION: '#2563eb',
    VENTANILLA: '#059669',
    SERVICIO_SOCIAL: '#9333ea'
  };

  public today: Date = new Date();
  public cargandoDatos: boolean = true;
  public estacionActiva: EstacionGobernanza = 'OPERADORES_ZERO_TRUST';
  public animandoCambioVista: boolean = false;

  // Catálogos Maestros en Vivo
  public listaOperadores: OperadorInstitucionalItem[] = [];
  public listaSinodales: SinodalCatAdminItem[] = [];
  public listaConveniosB2B: ConvenioB2BItem[] = [];
  public prestamosGlobales: PrestamoGlobalAdminItem[] = [];
  public saludInfraestructura: EstadoSaludInfraestructuraAdmin | null = null;

  // Elemento Enfocado en la Barra Superior Dinámica
  public operadorEnfocadoBarra: OperadorInstitucionalItem | null = null;

  // Filtros por Estación
  public terminoBusqueda: string = '';
  public filtroRolOperador: string = 'TODOS';
  public filtroEstatusSinodal: 'TODOS' | 'ACTIVOS' | 'INACTIVOS' = 'TODOS';

  // Contadores Animados para los 4 KPIs Superiores
  public kpisAnimados = {
    operadoresActivos: 0,
    promedioTrustScore: 100,
    sinodalesVigentes: 0,
    conveniosActivos: 0
  };

  // Gráfica Interactiva de Anillo SVG (Distribución de Roles RBAC)
  public segmentosDonutRoles: SegmentoDonutRol[] = [];
  public segmentoRolHover: SegmentoDonutRol | null = null;

  // Modales Independientes Desacoplados
  public mostrarModalGobernanza: boolean = false;
  public modoModalGobernanza: ModoModalGobernanza = 'OPERADOR';
  public operadorSeleccionadoModal: OperadorInstitucionalItem | null = null;
  public sinodalSeleccionadoModal: SinodalCatAdminItem | null = null;
  public convenioSeleccionadoModal: ConvenioB2BItem | null = null;

  public mostrarModalAsignarCustodia: boolean = false;
  public operadorCustodiaModal: OperadorInstitucionalItem | null = null;

  ngOnInit(): void {
    this.cargarEcosistemaGobernanza();
  }

  get nombreResponsableJefatura(): string {
    return (
      this.authService.usuarioActual()?.usuarioActual?.nombreCompleto ||
      'Jefatura del Departamento de Servicios Escolares'
    );
  }

  // ==========================================================================
  // 1. CARGA PARALELA Y CONSTRUCCIÓN DE GRÁFICA DE ANILLO SVG RBAC
  // ==========================================================================
  cargarEcosistemaGobernanza(): void {
    this.cargandoDatos = true;
    this.cdr.detectChanges();

    forkJoin({
      operadores: this.adminService.listarOperadoresInstitucionales(),
      sinodales: this.adminService.listarSinodalesAdmin(),
      convenios: this.adminService.listarConveniosB2B(),
      prestamos: this.adminService.listarPrestamosActivosGlobal(),
      salud: this.adminService.obtenerSaludInfraestructura()
    }).subscribe(({ operadores, sinodales, convenios, prestamos, salud }) => {
      this.listaOperadores = operadores || [];
      this.listaSinodales = sinodales || [];
      this.listaConveniosB2B = convenios || [];
      this.prestamosGlobales = prestamos || [];
      this.saludInfraestructura = salud;
      this.cargandoDatos = false;

      if (this.operadorEnfocadoBarra) {
        this.operadorEnfocadoBarra =
          this.listaOperadores.find(o => o.idUsuario === this.operadorEnfocadoBarra?.idUsuario) ||
          null;
      }

      const opActivos = this.listaOperadores.filter(o => o.activo);
      const promTrust =
        opActivos.length > 0
          ? Math.round(
              opActivos.reduce((acc, o) => acc + Number(o.trustScore ?? 100), 0) /
                opActivos.length
            )
          : 100;
      const sinActivos = this.listaSinodales.filter(s => s.activo).length;
      const convActivos = this.listaConveniosB2B.filter(c => c.activo).length;

      this.construirGraficaDonutRoles(this.listaOperadores);

      this.animarKpi('operadoresActivos', opActivos.length);
      this.animarKpi('promedioTrustScore', promTrust);
      this.animarKpi('sinodalesVigentes', sinActivos);
      this.animarKpi('conveniosActivos', convActivos);

      this.cdr.detectChanges();
    });
  }

  private construirGraficaDonutRoles(operadores: OperadorInstitucionalItem[]): void {
    const conteo = new Map<string, number>();
    for (const op of operadores) {
      const r = String(op.rol || 'VENTANILLA').toUpperCase();
      conteo.set(r, (conteo.get(r) || 0) + 1);
    }

    const total = Math.max(1, operadores.length);
    const circunferencia = 2 * Math.PI * 58;
    let offsetAcumulado = 0;

    this.segmentosDonutRoles = Array.from(conteo.entries()).map(([rol, cant]) => {
      const fraccion = cant / total;
      const arco = fraccion * circunferencia;
      const seg: SegmentoDonutRol = {
        rol,
        total: cant,
        porcentaje: Math.round(fraccion * 100),
        colorHex: this.PALETA_ROLES[rol] || '#5a121c',
        strokeDasharray: `${arco} ${circunferencia - arco}`,
        strokeDashoffset: -offsetAcumulado
      };
      offsetAcumulado += arco;
      return seg;
    });
  }

  private animarKpi(
    llave: 'operadoresActivos' | 'promedioTrustScore' | 'sinodalesVigentes' | 'conveniosActivos',
    objetivo: number
  ): void {
    if (!objetivo || objetivo <= 0) {
      this.kpisAnimados[llave] = 0;
      return;
    }
    let actual = 0;
    const paso = Math.max(1, Math.ceil(objetivo / 16));
    const timer = setInterval(() => {
      actual += paso;
      if (actual >= objetivo) {
        this.kpisAnimados[llave] = objetivo;
        clearInterval(timer);
      } else {
        this.kpisAnimados[llave] = actual;
      }
      this.cdr.detectChanges();
    }, 24);
  }

  cambiarEstacion(nuevaEstacion: EstacionGobernanza): void {
    if (this.estacionActiva === nuevaEstacion) return;
    this.animandoCambioVista = true;
    this.estacionActiva = nuevaEstacion;
    this.terminoBusqueda = '';
    this.cdr.detectChanges();

    setTimeout(() => {
      this.animandoCambioVista = false;
      this.cdr.detectChanges();
    }, 240);
  }

  enfocarOperadorEnBarra(op: OperadorInstitucionalItem, event?: Event): void {
    event?.stopPropagation();
    this.operadorEnfocadoBarra = op;
    this.cdr.detectChanges();
  }

  limpiarEnfoqueBarra(event: Event): void {
    event.stopPropagation();
    this.operadorEnfocadoBarra = null;
    this.cdr.detectChanges();
  }

  // ==========================================================================
  // 2. CÁLCULO DEL ANILLO RADIAL SVG DE TRUSTSCORE Y UTILIDADES VISUALES
  // ==========================================================================
  calcularOffsetRadialTrustScore(trustScore: number): number {
    const score = Math.max(0, Math.min(100, Number(trustScore ?? 100)));
    return this.CIRCUNFERENCIA_RADIAL - (score / 100) * this.CIRCUNFERENCIA_RADIAL;
  }

  obtenerInicialesTexto(nombre: string): string {
    const partes = (nombre || 'ITD').trim().split(/\s+/);
    const p1 = partes[0]?.charAt(0) || 'I';
    const p2 = partes[1]?.charAt(0) || 'T';
    return `${p1}${p2}`.toUpperCase();
  }

  obtenerClaseColorRol(rol: string): 'tone-guinda' | 'tone-gold' | 'tone-blue' | 'tone-green' {
    const r = (rol || '').toUpperCase();
    if (r.includes('ADMIN') || r.includes('JEFATURA')) return 'tone-guinda';
    if (r.includes('TITULACION')) return 'tone-blue';
    if (r.includes('VENTANILLA')) return 'tone-green';
    return 'tone-gold';
  }

  // ==========================================================================
  // 3. APERTURA DE MODALES Y ACCIONES CON CONFIRMACIÓN GLOBAL (NOTIFICACIONES)
  // ==========================================================================
  abrirModalCrearOEditarOperador(op?: OperadorInstitucionalItem, event?: Event): void {
    event?.stopPropagation();
    this.modoModalGobernanza = 'OPERADOR';
    this.operadorSeleccionadoModal = op || null;
    this.sinodalSeleccionadoModal = null;
    this.convenioSeleccionadoModal = null;
    this.mostrarModalGobernanza = true;
    this.cdr.detectChanges();
  }

  abrirModalCrearOEditarSinodal(sinodal?: SinodalCatAdminItem, event?: Event): void {
    event?.stopPropagation();
    this.modoModalGobernanza = 'SINODAL';
    this.sinodalSeleccionadoModal = sinodal || null;
    this.operadorSeleccionadoModal = null;
    this.convenioSeleccionadoModal = null;
    this.mostrarModalGobernanza = true;
    this.cdr.detectChanges();
  }

  abrirModalCrearOEditarConvenio(convenio?: ConvenioB2BItem, event?: Event): void {
    event?.stopPropagation();
    this.modoModalGobernanza = 'CONVENIO_B2B';
    this.convenioSeleccionadoModal = convenio || null;
    this.operadorSeleccionadoModal = null;
    this.sinodalSeleccionadoModal = null;
    this.mostrarModalGobernanza = true;
    this.cdr.detectChanges();
  }

  abrirModalSaneamientoIdentidad(): void {
    this.modoModalGobernanza = 'SANEAMIENTO_IDENTIDAD';
    this.operadorSeleccionadoModal = null;
    this.sinodalSeleccionadoModal = null;
    this.convenioSeleccionadoModal = null;
    this.mostrarModalGobernanza = true;
    this.cdr.detectChanges();
  }

  abrirAsignacionCustodiaParaOperador(op: OperadorInstitucionalItem, event?: Event): void {
    event?.stopPropagation();
    this.operadorCustodiaModal = op;
    this.mostrarModalAsignarCustodia = true;
    this.cdr.detectChanges();
  }

  /**
   * Baja lógica o reactivación de un operador con confirmación en NotificacionesShared y purga LRU
   */
  confirmarCambioEstatusOperador(op: OperadorInstitucionalItem, event: Event): void {
    event.stopPropagation();
    const nuevoEstado = !op.activo;
    const verbo = nuevoEstado ? 'Reactivar Acceso Operativo' : 'Suspender / Revocar Sesión';

    this.notificaciones.confirmar(
      `¿${verbo} de ${op.nombreCompleto}?`,
      nuevoEstado
        ? `Se restablecerán los privilegios de ${op.nombreCompleto} (${op.rol}) en PostgreSQL y en la caché Zero-Trust.`
        : `Se aplicará baja lógica a ${op.nombreCompleto} y se purgará inmediatamente su identidad de la caché LRU en memoria RAM.`,
      () => {
        this.notificaciones.iniciarCarga(
          'Actualizando Estatus Zero-Trust',
          `Aplicando cambio en UsuarioEntity y limpiando LruCacheService...`
        );

        this.adminService
          .cambiarEstadoORolOperador(op.idUsuario, { activo: nuevoEstado })
          .subscribe({
            next: res => {
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar('exito', 'Estatus Actualizado en RAM y BD', res.mensaje);
              this.cargarEcosistemaGobernanza();
            },
            error: () => {
              this.notificaciones.detenerCarga();
            }
          });
      },
      nuevoEstado ? 'Sí, Reactivar Operador' : 'Sí, Revocar Acceso'
    );
  }

  /**
   * Cambio rápido de vigencia de un Sinodal con confirmación
   */
  confirmarToggleVigenciaSinodal(sinodal: SinodalCatAdminItem, event: Event): void {
    event.stopPropagation();
    const nuevoEstado = !sinodal.activo;

    this.notificaciones.confirmar(
      `¿${nuevoEstado ? 'Habilitar' : 'Inhabilitar'} Sinodal en el Padrón?`,
      `El catedrático ${sinodal.gradoAcademico} ${sinodal.nombreCompleto} quedará ${nuevoEstado ? 'DISPONIBLE' : 'INACTIVO'} para la asignación de jurados en la Fase 3 de Titulación.`,
      () => {
        this.notificaciones.iniciarCarga(
          'Actualizando Padrón Sinodal',
          'Guardando vigencia docente en PostgreSQL...'
        );

        this.adminService
          .actualizarSinodalAdmin(sinodal.idSinodal, { activo: nuevoEstado })
          .subscribe({
            next: () => {
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar(
                'exito',
                'Padrón Sinodal Actualizado',
                `Estado de ${sinodal.gradoAcademico} ${sinodal.nombreCompleto} actualizado.`
              );
              this.cargarEcosistemaGobernanza();
            },
            error: () => {
              this.notificaciones.detenerCarga();
            }
          });
      },
      nuevoEstado ? 'Sí, Habilitar Docente' : 'Sí, Inhabilitar'
    );
  }

  /**
   * Reactivación o bloqueo de un Convenio B2B con confirmación
   */
  confirmarToggleConvenioB2B(conv: ConvenioB2BItem, event: Event): void {
    event.stopPropagation();
    const nuevoEstado = !conv.activo;

    this.notificaciones.confirmar(
      `¿${nuevoEstado ? 'Reactivar Pasarela API' : 'Suspender Llave x-api-key'} B2B?`,
      nuevoEstado
        ? `Se desbloqueará el convenio ${conv.folioOficioLegal} (${conv.nombreEmpresa}) restaurando sus consultas firmadas con RSA-SHA256.`
        : `Se bloqueará inmediatamente cualquier petición externa autenticada con el hash SHA-256 de ${conv.nombreEmpresa}.`,
      () => {
        this.notificaciones.iniciarCarga(
          'Actualizando Pasarela B2B',
          'Modificando estado del convenio interinstitucional en PostgreSQL...'
        );

        this.adminService
          .actualizarConvenioB2B(conv.idConvenio, { activo: nuevoEstado })
          .subscribe({
            next: res => {
              this.notificaciones.detenerCarga();
              this.notificaciones.mostrar('exito', 'Convenio B2B Actualizado', res.mensaje);
              this.cargarEcosistemaGobernanza();
            },
            error: () => {
              this.notificaciones.detenerCarga();
            }
          });
      },
      nuevoEstado ? 'Sí, Reactivar API' : 'Sí, Suspender API'
    );
  }

  solicitarPurgaGlobalCacheLru(): void {
    this.notificaciones.confirmar(
      '¿Purgar Toda la Caché Zero-Trust en RAM?',
      'Se eliminarán todas las sesiones almacenadas en LruCacheService para que cada operador recargue su rol y trustScore desde PostgreSQL en su siguiente petición.',
      () => {
        this.notificaciones.iniciarCarga(
          'Purgando Memoria RAM (LRU)',
          'Vaciando tabla hash de identidades en el servidor NestJS...'
        );

        this.adminService.purgarCacheRamLru().subscribe({
          next: res => {
            this.notificaciones.detenerCarga();
            this.notificaciones.mostrar('exito', 'Caché LRU Purgada (0ms)', res.mensaje);
            this.cargarEcosistemaGobernanza();
          },
          error: () => {
            this.notificaciones.detenerCarga();
          }
        });
      },
      'Sí, Purgar Memoria RAM'
    );
  }

  copiarHashConvenio(conv: ConvenioB2BItem, event: Event): void {
    event.stopPropagation();
    void copiarTextoCompatibleHttp(conv.apiKeyHash);
    this.notificaciones.mostrar(
      'info',
      'Huella SHA-256 Copiada',
      `Se copió el hash de auditoría del convenio ${conv.folioOficioLegal}.`
    );
  }

  // ==========================================================================
  // 4. EMISIÓN DEL ACTA OFICIAL DE GOBERNANZA EN PDF (ITD-SE-GOB-001)
  // ==========================================================================
  emitirActaGobernanzaPdf(): void {
    const anio = new Date().getFullYear();
    const folioActa = `GOB-ITD-${anio}-${Math.floor(1000 + Math.random() * 9000)}`;

    this.impresionService.imprimirActaGobernanzaOperativaPdf({
      folioActa,
      responsableJefatura: this.nombreResponsableJefatura,
      totalOperadores: this.listaOperadores.length,
      operadoresActivos: this.kpisAnimados.operadoresActivos,
      promedioTrustScore: this.kpisAnimados.promedioTrustScore,
      totalSinodalesActivos: this.kpisAnimados.sinodalesVigentes,
      totalConveniosB2B: this.kpisAnimados.conveniosActivos,
      sesionesCacheLru: this.saludInfraestructura?.cacheLruRam?.sesionesVigentesCache || 1,
      padronOperadores: this.listaOperadores.map(op => ({
        nombreCompleto: op.nombreCompleto,
        email: op.email,
        rol: op.rol,
        departamento: op.departamento,
        trustScore: op.trustScore ?? 100,
        custodiaActual: op.carpetasEnCustodiaActual || 0,
        estatus: op.activo ? 'ACTIVO' : 'SUSPENDIDO'
      })),
      conveniosB2B: this.listaConveniosB2B.map(c => ({
        institucion: c.nombreEmpresa,
        folioLegal: c.folioOficioLegal,
        cuotaDiaria: c.limiteDiarioPeticiones,
        vencimiento: new Date(c.fechaVencimiento).toLocaleDateString('es-MX'),
        estatus: c.activo ? 'VIGENTE' : 'BLOQUEADO'
      }))
    });

    this.notificaciones.mostrar(
      'exito',
      'Acta Oficial de Gobernanza Emitida (PDF)',
      `Se generó el documento oficial ${folioActa} con el padrón Zero-Trust y sello QR.`
    );
  }

  // ==========================================================================
  // 5. LISTAS FILTRADAS POR ESTACIÓN
  // ==========================================================================
  get operadoresFiltrados(): OperadorInstitucionalItem[] {
    let lista = [...this.listaOperadores];
    if (this.filtroRolOperador !== 'TODOS') {
      lista = lista.filter(o => String(o.rol).toUpperCase() === this.filtroRolOperador);
    }
    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter(
        o =>
          o.nombreCompleto.toLowerCase().includes(q) ||
          o.email.toLowerCase().includes(q) ||
          o.rol.toLowerCase().includes(q) ||
          (o.departamento || '').toLowerCase().includes(q)
      );
    }
    return lista;
  }

  get sinodalesFiltrados(): SinodalCatAdminItem[] {
    let lista = [...this.listaSinodales];
    if (this.filtroEstatusSinodal === 'ACTIVOS') {
      lista = lista.filter(s => s.activo);
    } else if (this.filtroEstatusSinodal === 'INACTIVOS') {
      lista = lista.filter(s => !s.activo);
    }
    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter(
        s =>
          s.nombreCompleto.toLowerCase().includes(q) ||
          (s.departamento || '').toLowerCase().includes(q) ||
          (s.claveEmpleado || '').toLowerCase().includes(q)
      );
    }
    return lista;
  }

  get conveniosFiltrados(): ConvenioB2BItem[] {
    let lista = [...this.listaConveniosB2B];
    if (this.terminoBusqueda.trim()) {
      const q = this.terminoBusqueda.trim().toLowerCase();
      lista = lista.filter(
        c =>
          c.nombreEmpresa.toLowerCase().includes(q) ||
          c.folioOficioLegal.toLowerCase().includes(q)
      );
    }
    return lista;
  }

  abrirModalRotarKeyB2B(convenio: ConvenioB2BItem, event: Event): void {
    event.stopPropagation();
    this.notificaciones.confirmar(
      `¿Rotar x-api-key de ${convenio.nombreEmpresa}?`,
      `La llave actual del folio ${convenio.folioOficioLegal} quedará revocada en cuanto confirmes la nueva emisión.`,
      () => {
        this.modoModalGobernanza = 'ROTAR_KEY_B2B';
        this.convenioSeleccionadoModal = convenio;
        this.operadorSeleccionadoModal = null;
        this.sinodalSeleccionadoModal = null;
        this.mostrarModalGobernanza = true;
        this.cdr.detectChanges();
      },
      'Continuar a Rotación'
    );
  }
}