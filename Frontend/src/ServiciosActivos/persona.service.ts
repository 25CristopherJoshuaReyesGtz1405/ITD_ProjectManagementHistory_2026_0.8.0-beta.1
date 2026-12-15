import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../ConfiguracionesActivas/AmbienteTrabajo/enviroments';
import { Persona, CrearPersonaDTO, ActualizarPersonaDTO, RespuestaApi } from '../ModelosActivos/ModelosAplicacion.model';
import { SKIP_ERROR_TOAST } from '../ConfiguracionesActivas/InterceptorActivo/auth.interceptor';

@Injectable({ providedIn: 'root' })
export class PersonaService {
  private http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/api/identidad/personas`;

  // POST /api/identidad/personas
  crearPersona(datos: CrearPersonaDTO, silencioso: boolean = false): Observable<Persona> {
    const context = new HttpContext().set(SKIP_ERROR_TOAST, silencioso);
    return this.http.post<RespuestaApi<Persona>>(this.API_URL, datos, { context }).pipe(
      map(res => res.data)
    );
  }

  // GET /api/identidad/personas
  obtenerTodas(): Observable<Persona[]> {
    return this.http.get<RespuestaApi<Persona[]>>(this.API_URL).pipe(
      map(res => res.data || [])
    );
  }

  // GET /api/identidad/personas/:curp
  obtenerPorCurp(curp: string, silencioso: boolean = false): Observable<Persona> {
    const context = new HttpContext().set(SKIP_ERROR_TOAST, silencioso);
    return this.http.get<RespuestaApi<Persona>>(
      `${this.API_URL}/${curp.trim().toUpperCase()}`,
      { context }
    ).pipe(map(res => res.data));
  }

  // PATCH /api/identidad/personas/:curp
  actualizarPersona(curp: string, cambios: ActualizarPersonaDTO): Observable<Persona> {
    return this.http.patch<RespuestaApi<Persona>>(
      `${this.API_URL}/${curp.trim().toUpperCase()}`,
      cambios
    ).pipe(map(res => res.data));
  }

  // DELETE /api/identidad/personas/:curp
  bajaLogica(curp: string): Observable<RespuestaApi<void>> {
    return this.http.delete<RespuestaApi<void>>(`${this.API_URL}/${curp.trim().toUpperCase()}`);
  }

  /**
   * PATRÓN OPTIMISTA ZERO-404:
   * 1. Intenta CREAR directamente a la persona (POST /api/identidad/personas -> 201 Created).
   * 2. Solo si PostgreSQL devuelve 409 Conflict (porque la CURP ya estaba registrada),
   *    consulta silenciosamente su registro existente para vincularle el nuevo expediente.
   */
  asegurarIdentidadPorCurp(datos: CrearPersonaDTO): Observable<Persona> {
    return this.crearPersona(datos, true).pipe(
      catchError((err: HttpErrorResponse) => {
        if (err.status === 409) {
          return this.obtenerPorCurp(datos.curp, true);
        }
        return throwError(() => err);
      })
    );
  }

  buscarPorNombre(termino: string): Observable<Persona[]> {
    const q = termino.trim().toLowerCase();
    return this.obtenerTodas().pipe(
      map(personas =>
        personas.filter(p => {
          const nombreCompleto = `${p.nombre} ${p.primerApellido} ${p.segundoApellido || ''}`.toLowerCase();
          return nombreCompleto.includes(q) || p.curp.toLowerCase().includes(q);
        })
      )
    );
  }
}