import { describe, it, expect } from 'vitest';
import {
  clasificarFilaHistoricaExcel,
  CatalogoCarreraMin,
} from '../ModuloIngesta/ClasificadorHistoricoExcel.js';

const CATALOGO_MOCK: CatalogoCarreraMin[] = [
  { idCarrera: 1, clave: 'ISC', nombre: 'Ingeniería en Sistemas Computacionales' },
  { idCarrera: 5, clave: 'IBQ', nombre: 'Ingeniería en Bioquímica' },
  { idCarrera: 11, clave: 'IIND', nombre: 'Ingeniería en Industrial' },
  { idCarrera: 15, clave: 'IC', nombre: 'Ingeniería Civil' },
];

describe('Paso 4.4: Clasificador de Ingesta Histórica Excel (Hojas A/B/C)', () => {
  it('1. Clasifica una fila con Baja por Examen Especial como estatus 3 (Baja Definitiva) y conserva control de bachillerato', () => {
    const res = clasificarFilaHistoricaExcel(
      {
        'No. De Control': '89040125',
        'Apellido Paterno': 'ALVAREZ',
        'Apellido Materno': 'GOMEZ',
        'Nombre (s)': 'CARLOS ALBERTO',
        Especialidad: 'Ing. Industrial en Producción',
        'No. De Control Anterior (Bachillerato)': '86040099',
        'Datos Adicionales': 'Baja por examen especial en cálculo',
      },
      'A',
      2,
      CATALOGO_MOCK,
    );

    expect(res.errores).toHaveLength(0);
    expect(res.idCarreraResuelta).toBe(11);
    expect(res.idEstatus).toBe(3);
    expect(res.motivoClasificacion).toBe('BAJA_EXAMEN_ESPECIAL');
    expect(res.generacion).toBe('1989-1993');
    expect(res.numControlBachillerato).toBe('86040099');
    expect(res.observacionesConsolidadas).toContain('[BACHILLERATO:86040099]');
    expect(res.observacionesConsolidadas).toContain('[BAJA_EXAMEN_ESPECIAL]');
  });

  it('2. Detecta Traslado en Datos Adicionales sin marcarlo como Baja Definitiva', () => {
    const res = clasificarFilaHistoricaExcel(
      {
        'No. De Control': '95040810',
        'Apellido Paterno': 'BENITEZ',
        'Apellido Materno': '',
        'Nombre (s)': 'LAURA',
        Especialidad: 'Bioquímica',
        'No. De Control Anterior (Bachillerato)': '',
        'Datos Adicionales': 'Traslado procedente del Tec de Chihuahua',
      },
      'B',
      14,
      CATALOGO_MOCK,
    );

    expect(res.errores).toHaveLength(0);
    expect(res.idCarreraResuelta).toBe(5);
    expect(res.idEstatus).toBe(1);
    expect(res.motivoClasificacion).toBe('TRASLADO');
    expect(res.segundoApellido).toBeNull();
  });

  it('3. Rechaza filas sin número de control o nombre y avisa sobre especialidades no mapeadas', () => {
    const invalida = clasificarFilaHistoricaExcel(
      { 'No. De Control': '', 'Apellido Paterno': 'CRUZ', 'Nombre (s)': '' },
      'C',
      5,
      CATALOGO_MOCK,
    );
    expect(invalida.errores.length).toBeGreaterThanOrEqual(2);

    const rara = clasificarFilaHistoricaExcel(
      {
        'No. De Control': '78040011',
        'Apellido Paterno': 'CASTRO',
        'Nombre (s)': 'MIGUEL',
        Especialidad: 'Metalurgia Plan 74',
      },
      'C',
      6,
      CATALOGO_MOCK,
    );
    expect(rara.errores).toHaveLength(0);
    expect(rara.advertencias.length).toBe(1);
  });
});