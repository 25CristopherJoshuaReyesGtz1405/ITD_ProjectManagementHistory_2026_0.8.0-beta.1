import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import {
  SolicitarPrestamoDTO,
  EntregarExpedienteDTO,
  RegenerarOtpDTO,
  DevolverExpedienteDTO,
  RespuestaApi,
  RespuestaSolicitudPrestamo,
  Prestamo
} from '../ModelosActivos/ModelosAplicacion.model';

export interface OperadorVentanillaDestinoDTO {
  idUsuario: string;
  nombreCompleto: string;
  email: string;
  departamento?: string;
}

export interface CesionUrgenteTitulacionDTO {
  numControl: string;
  folioTramiteTitulacion: string;
  idUsuarioVentanillaDestino: string;
  motivoUrgencia: string;
  observaciones?: string;
}

export interface RespuestaCesionUrgenteDTO {
  folioPrestamoTemporal: string;
  numControl: string;
  operadorDestino: string;
  otpGenerado: string;
  expira: string;
}

@Injectable({ providedIn: 'root' })
export class PrestamoService {
  private http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/api/v3/archivo-fisico/prestamos`;

  // 1. SOLICITAR PRÉSTAMO (Genera OTP de 6 dígitos y bloquea fila con Pessimistic Write)
  // POST /api/v3/archivo-fisico/prestamos/solicitar
  solicitarPrestamo(dto: SolicitarPrestamoDTO): Observable<RespuestaApi<RespuestaSolicitudPrestamo>> {
    return this.http.post<RespuestaApi<RespuestaSolicitudPrestamo>>(`${this.API_URL}/solicitar`, dto);
  }

  // 2. ENTREGAR EXPEDIENTE EN VENTANILLA (Valida OTP con bcrypt y pasa a estado 4 = EN CUSTODIA)
  // POST /api/v3/archivo-fisico/prestamos/entregar
  entregarExpediente(dto: EntregarExpedienteDTO): Observable<RespuestaApi<any>> {
    return this.http.post<RespuestaApi<any>>(`${this.API_URL}/entregar`, dto);
  }

  // 3. REGENERAR OTP (Para préstamos en estado 1 = SOLICITADO cuyo OTP expiró o se extravió)
  // POST /api/v3/archivo-fisico/prestamos/regenerar-otp
  regenerarOtp(dto: RegenerarOtpDTO): Observable<RespuestaApi<{ mensaje: string; folio: string; nuevoOtp: string; expira: string }>> {
    return this.http.post<RespuestaApi<any>>(`${this.API_URL}/regenerar-otp`, dto);
  }

  // 4. DEVOLVER EXPEDIENTE FÍSICO (Check-in forense, evalúa estado físico y pasa a 5 = DEVUELTO)
  // POST /api/v3/archivo-fisico/prestamos/devolver
  devolverExpediente(dto: DevolverExpedienteDTO): Observable<RespuestaApi<any>> {
    return this.http.post<RespuestaApi<any>>(`${this.API_URL}/devolver`, dto);
  }

  // 5. CONSULTAR MIS PRÉSTAMOS ACTIVOS (Para cada estación de Ventanilla, Titulación, etc.)
  // GET /api/v3/archivo-fisico/prestamos/mis-activos
  obtenerMisPrestamosActivos(): Observable<Prestamo[]> {
    return this.http.get<RespuestaApi<Prestamo[]>>(`${this.API_URL}/mis-activos`).pipe(
      map(res => res.data || [])
    );
  }

  // 6. LISTAR OPERADORES ACTIVOS DE VENTANILLA (Para cesión urgente desde Titulación)
  // GET /api/v3/archivo-fisico/prestamos/operadores-ventanilla
  listarOperadoresVentanillaDestino(): Observable<OperadorVentanillaDestinoDTO[]> {
    return this.http
      .get<RespuestaApi<OperadorVentanillaDestinoDTO[]>>(`${this.API_URL}/operadores-ventanilla`)
      .pipe(map((res) => res.data || []));
  }

  // 7. CESIÓN TEMPORAL POR URGENCIA (TITULACIÓN -> VENTANILLA CON NO REPUDIO OTP)
  // POST /api/v3/archivo-fisico/prestamos/cesion-urgente-titulacion
  cederExpedienteUrgenteAVentanilla(
    dto: CesionUrgenteTitulacionDTO,
  ): Observable<RespuestaApi<RespuestaCesionUrgenteDTO>> {
    return this.http.post<RespuestaApi<RespuestaCesionUrgenteDTO>>(
      `${this.API_URL}/cesion-urgente-titulacion`,
      dto,
    );
  }
}