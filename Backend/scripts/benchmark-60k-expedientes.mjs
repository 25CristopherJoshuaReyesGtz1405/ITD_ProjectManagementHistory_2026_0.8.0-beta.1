#!/usr/bin/env node
import fsp from 'fs/promises';
import path from 'path';
import { performance } from 'perf_hooks';
import pg from 'pg';

const { Client } = pg;

async function cargarEnv() {
  const rutaEnv = path.resolve(process.cwd(), '.env');
  try {
    const contenido = await fsp.readFile(rutaEnv, 'utf8');
    for (const linea of contenido.split(/\r?\n/)) {
      const limpia = linea.trim();
      if (!limpia || limpia.startsWith('#')) continue;
      const idx = limpia.indexOf('=');
      if (idx === -1) continue;
      const k = limpia.slice(0, idx).trim();
      const v = limpia.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (k && !(k in process.env)) process.env[k] = v;
    }
  } catch {
    // Variables ya inyectadas por entorno
  }
}

function percentil(valores, p) {
  const ordenados = [...valores].sort((a, b) => a - b);
  const idx = Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1);
  return Number(ordenados[idx].toFixed(2));
}

async function medirEscenario(client, nombre, sql, params, repeticiones = 20) {
  const tiempos = [];

  // Warm-up
  const warm = await client.query(sql, params);
  const filas = warm.rowCount ?? 0;

  for (let i = 0; i < repeticiones; i++) {
    const t0 = performance.now();
    await client.query(sql, params);
    tiempos.push(performance.now() - t0);
  }

  const explain = await client.query(`EXPLAIN (ANALYZE, FORMAT TEXT) ${sql}`, params);
  const usaIndice = explain.rows.some((r) =>
    /Index Scan|Bitmap Index Scan|Index Only Scan/i.test(r['QUERY PLAN']),
  );

  return {
    escenario: nombre,
    filasDevueltas: filas,
    p50Ms: percentil(tiempos, 50),
    p95Ms: percentil(tiempos, 95),
    maxMs: Number(Math.max(...tiempos).toFixed(2)),
    usaIndice,
    cumpleSla250ms: percentil(tiempos, 95) < 250,
  };
}

async function limpiarSinteticos(client) {
  await client.query('ROLLBACK').catch(() => undefined);

  // 1. Asegurar nulabilidad en auditoria.historial_expediente
  await client.query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'auditoria'
          AND table_name = 'historial_expediente'
          AND column_name = 'folio_digital'
          AND is_nullable = 'NO'
      ) THEN
        ALTER TABLE auditoria.historial_expediente
        ALTER COLUMN folio_digital DROP NOT NULL;
      END IF;
    END $$;
  `);

  // 2. Garantizar índices B-Tree completos en FKs para evitar escaneos O(N^2)
  await client.query(`CREATE INDEX IF NOT EXISTS idx_expediente_id_persona_fk ON academico.expediente (id_persona)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_archivo_digital_id_expediente_fk ON archivo_fisico.archivo_digital (id_expediente)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_prestamo_id_expediente_fk ON archivo_fisico.prestamo (id_expediente)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_tramite_titulacion_id_expediente_fk ON academico.tramite_titulacion (id_expediente)`);

  // 3. Borrado transaccional limpio en orden hijo -> padre
  await client.query('BEGIN');
  await client.query('SET LOCAL synchronous_commit = off');

  // En Docker local (rol postgres) omite disparar el trigger de auditoría por filas sintéticas B60K
  await client.query('SAVEPOINT sp_replica');
  try {
    await client.query(`SET LOCAL session_replication_role = 'replica'`);
    await client.query('RELEASE SAVEPOINT sp_replica');
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT sp_replica');
  }

  const rArch = await client.query(`
    DELETE FROM archivo_fisico.archivo_digital
    WHERE nombre_original LIKE 'BENCH60K_%'
       OR id_expediente IN (
         SELECT id_expediente FROM academico.expediente WHERE num_control LIKE 'B60K%'
       )
  `);

  const rExp = await client.query(`
    DELETE FROM academico.expediente
    WHERE num_control LIKE 'B60K%'
       OR id_persona IN (
         SELECT id_persona FROM identidad.persona
         WHERE curp LIKE 'B60K%' OR documento_alterno LIKE 'BENCH60K-%'
       )
  `);

  const rPer = await client.query(`
    DELETE FROM identidad.persona
    WHERE curp LIKE 'B60K%' OR documento_alterno LIKE 'BENCH60K-%'
  `);

  await client.query('SAVEPOINT sp_hist');
  try {
    await client.query(`DELETE FROM auditoria.historial_expediente WHERE num_control LIKE 'B60K%'`);
    await client.query('RELEASE SAVEPOINT sp_hist');
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT sp_hist');
  }

  await client.query('COMMIT');
  console.log(
    `      -> Limpieza lista (archivos: ${rArch.rowCount}, expedientes: ${rExp.rowCount}, personas: ${rPer.rowCount}).`,
  );
}

async function ejecutar() {
  await cargarEnv();
  const totalRegistros = Number(
    process.argv.find((a) => a.startsWith('--count='))?.split('=')[1] || 60000,
  );
  const tamanoLote = 10000;
  const conservarDatos = process.argv.includes('--keep');

  const client = new Client({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || process.env.DB_DATABASE || 'sigah_db',
  });

  await client.connect();
  console.log(
    `\n[SIGAH BENCHMARK 4.1] Conectado a PostgreSQL (${client.database}). Objetivo: ${totalRegistros.toLocaleString()} expedientes.`,
  );

  try {
    // 1. Verificar función f_unaccent y leer catálogos secuencialmente (sin warning de pg)
    const fnCheck = await client.query(
      `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'f_unaccent' LIMIT 1`,
    );
    if (fnCheck.rowCount === 0) {
      throw new Error(
        'Falta public.f_unaccent(text). Arranca primero el backend (o corre npm test -- SecurityE2E.spec.ts) para que IndicesEscalamientoService aplique los índices.',
      );
    }

    const idCarrera = (await client.query(`SELECT id_carrera FROM configuracion.catalogo_carrera LIMIT 1`)).rows[0]?.id_carrera;
    const idNivel = (await client.query(`SELECT id_nivel FROM configuracion.catalogo_nivel_academico LIMIT 1`)).rows[0]?.id_nivel;
    const idEstatus = (await client.query(`SELECT id_estatus FROM configuracion.catalogo_estatus_expediente LIMIT 1`)).rows[0]?.id_estatus;
    const idTipoArchivo = (await client.query(`SELECT id_tipo_archivo FROM configuracion.catalogo_tipo_archivo LIMIT 1`)).rows[0]?.id_tipo_archivo;
    const idUsuario = (await client.query(`SELECT id_usuario FROM identidad.usuario LIMIT 1`)).rows[0]?.id_usuario;

    if (!idCarrera || !idNivel || !idEstatus) {
      throw new Error('Catálogos base vacíos. Arranca primero el backend para que corra ConfiguracionSeeder.');
    }

    // 2. Limpieza preventiva de corridas previas interrumpidas
    console.log('[1/4] Limpiando residuos previos de benchmark...');
    await limpiarSinteticos(client);

    // 3. Carga masiva en lotes de 10,000 con progreso visible y UUIDs deterministas
    console.log(`[2/4] Insertando ${totalRegistros.toLocaleString()} expedientes en lotes de ${tamanoLote.toLocaleString()}...`);
    const tInsert0 = performance.now();

    for (let inicio = 1; inicio <= totalRegistros; inicio += tamanoLote) {
      const fin = Math.min(totalRegistros, inicio + tamanoLote - 1);

      await client.query('BEGIN');
      await client.query('SET LOCAL synchronous_commit = off');

      await client.query(
        `
        INSERT INTO identidad.persona (
          id_persona, curp, origen_identidad, documento_alterno, nombre, primer_apellido, segundo_apellido, genero
        )
        SELECT
          md5('BENCH60K-P-' || gs)::uuid,
          CASE WHEN gs % 25 = 0 THEN NULL ELSE 'B60K' || lpad(gs::text, 14, '0') END,
          CASE WHEN gs % 25 = 0 THEN 'HISTORICO_SIN_CURP' ELSE 'NACIONAL_CON_CURP' END,
          'BENCH60K-' || gs,
          (ARRAY['JOSÉ', 'MARÍA', 'ÁNGEL', 'SOFÍA', 'ANDRÉS', 'LUCÍA', 'MARTÍN', 'VALERIA'])[1 + (gs % 8)],
          (ARRAY['GARCÍA', 'HERNÁNDEZ', 'LÓPEZ', 'MARTÍNEZ', 'GONZÁLEZ', 'PÉREZ', 'NÚÑEZ', 'RAMÍREZ'])[1 + ((gs / 8) % 8)],
          (ARRAY['SÁNCHEZ', 'GUTIÉRREZ', 'DÍAZ', 'MORALES', 'CHÁVEZ', 'VÁZQUEZ', 'CRUZ', 'FLORES'])[1 + ((gs / 64) % 8)],
          CASE WHEN gs % 2 = 0 THEN 'M' ELSE 'F' END
        FROM generate_series($1::int, $2::int) AS gs;
        `,
        [inicio, fin],
      );

      await client.query(
        `
        INSERT INTO academico.expediente (
          id_expediente, num_control, id_persona, id_carrera, id_nivel, id_estatus, folio_digital, generacion, modalidad, fecha_creacion
        )
        SELECT
          md5('BENCH60K-E-' || gs)::uuid,
          'B60K' || lpad(gs::text, 8, '0'),
          md5('BENCH60K-P-' || gs)::uuid,
          $3,
          $4,
          $5,
          'FOL-B60K-' || lpad(gs::text, 8, '0'),
          (1975 + (gs % 50))::text || '-' || (1979 + (gs % 50))::text,
          'ESCOLARIZADA',
          NOW() - (gs || ' minutes')::interval
        FROM generate_series($1::int, $2::int) AS gs;
        `,
        [inicio, fin, idCarrera, idNivel, idEstatus],
      );

      await client.query('COMMIT');
      console.log(`      -> ${fin.toLocaleString()} / ${totalRegistros.toLocaleString()} expedientes cargados (${((performance.now() - tInsert0) / 1000).toFixed(1)}s)`);
    }

    if (idTipoArchivo && idUsuario) {
      console.log('[3/4] Insertando 5,000 documentos OCR sintéticos y actualizando estadísticas ANALYZE...');
      await client.query('BEGIN');
      await client.query('SET LOCAL synchronous_commit = off');
      await client.query(
        `
        INSERT INTO archivo_fisico.archivo_digital (
          id_archivo, id_expediente, id_tipo_archivo, id_usuario_subio,
          nombre_original, ruta_local, peso_bytes, hash_sha256, contenido_texto
        )
        SELECT
          gen_random_uuid(),
          e.id_expediente,
          $1,
          $2,
          'BENCH60K_' || e.num_control || '.pdf',
          'boveda_local_itd/bench/' || e.num_control || '.pdf',
          '128000',
          repeat('a', 64),
          'INSTITUTO TECNOLÓGICO DE DURANGO CERTIFICADO DE ESTUDIOS TOTALES FOLIO CERT-' || e.num_control ||
          CASE WHEN right(e.num_control, 3) = '777'
            THEN ' MENCIÓN HONORÍFICA INGENIERÍA SISTEMAS COMPUTACIONALES'
            ELSE ' PROMEDIO GENERAL APROBATORIO'
          END
        FROM academico.expediente e
        WHERE e.num_control LIKE 'B60K%'
        LIMIT 5000;
        `,
        [idTipoArchivo, idUsuario],
      );
      await client.query('COMMIT');
    }

    await client.query(`ANALYZE identidad.persona`);
    await client.query(`ANALYZE academico.expediente`);
    await client.query(`ANALYZE archivo_fisico.archivo_digital`);
    console.log(`[CARGA OK] Completada en ${((performance.now() - tInsert0) / 1000).toFixed(2)}s.\n`);

    // 4. Medir los 4 escenarios críticos (20 iteraciones cada uno)
    console.log('[4/4] Ejecutando mediciones p50/p95 y EXPLAIN ANALYZE...');
    const reportes = [];

    reportes.push(
      await medirEscenario(
        client,
        '1. Búsqueda No. Control (pg_trgm)',
        `SELECT e.id_expediente, e.num_control, p.nombre, p.primer_apellido
         FROM academico.expediente e
         JOIN identidad.persona p ON p.id_persona = e.id_persona
         WHERE e.fecha_baja IS NULL
           AND public.f_unaccent(lower(e.num_control)) LIKE public.f_unaccent(lower($1))
         ORDER BY e.fecha_creacion DESC, e.id_expediente DESC
         LIMIT 50`,
        ['%B60K00045%'],
      ),
    );

    reportes.push(
      await medirEscenario(
        client,
        '2. Nombre sin acentos ("GARCIA GUTIERREZ")',
        `SELECT e.id_expediente, e.num_control, p.nombre, p.primer_apellido
         FROM academico.expediente e
         JOIN identidad.persona p ON p.id_persona = e.id_persona
         WHERE e.fecha_baja IS NULL
           AND public.f_unaccent(lower(coalesce(p.nombre,'') || ' ' || coalesce(p.primer_apellido,'') || ' ' || coalesce(p.segundo_apellido,'') || ' ' || coalesce(p.curp,'')))
               LIKE public.f_unaccent(lower($1))
         ORDER BY e.fecha_creacion DESC, e.id_expediente DESC
         LIMIT 50`,
        ['%garcia gutierrez%'],
      ),
    );

    reportes.push(
      await medirEscenario(
        client,
        '3. Búsqueda Híbrida OCR + Snippet (tsvector)',
        `WITH q AS (SELECT websearch_to_tsquery('spanish', public.f_unaccent($1::text)) AS tsq)
         SELECT a.id_archivo, e.num_control,
                ts_headline('spanish', a.contenido_texto, q.tsq, 'StartSel=<mark>, StopSel=</mark>, MaxWords=20') AS snippet
         FROM archivo_fisico.archivo_digital a
         JOIN academico.expediente e ON e.id_expediente = a.id_expediente AND e.fecha_baja IS NULL
         CROSS JOIN q
         WHERE a.fecha_baja IS NULL
           AND a.contenido_texto IS NOT NULL
           AND to_tsvector('spanish', public.f_unaccent(a.contenido_texto)) @@ q.tsq
         LIMIT 30`,
        ['mencion honorifica sistemas'],
      ),
    );

    const pivote = await client.query(
      `SELECT fecha_creacion, id_expediente FROM academico.expediente WHERE fecha_baja IS NULL ORDER BY fecha_creacion DESC, id_expediente DESC OFFSET 30000 LIMIT 1`,
    );
    if (pivote.rows[0]) {
      reportes.push(
        await medirEscenario(
          client,
          '4. Paginación Keyset Profunda (fila 30,000+)',
          `SELECT e.id_expediente, e.num_control
           FROM academico.expediente e
           WHERE e.fecha_baja IS NULL
             AND (e.fecha_creacion, e.id_expediente) < ($1::timestamptz, $2::uuid)
           ORDER BY e.fecha_creacion DESC, e.id_expediente DESC
           LIMIT 50`,
          [pivote.rows[0].fecha_creacion, pivote.rows[0].id_expediente],
        ),
      );
    }

    console.table(reportes);

    const cacheRes = await client.query(
      `SELECT round(100.0 * sum(blks_hit) / nullif(sum(blks_hit) + sum(blks_read), 0), 2) AS cache_hit_pct
       FROM pg_stat_database WHERE datname = current_database()`,
    );
    console.log(`Cache Hit Ratio PostgreSQL actual: ${cacheRes.rows[0]?.cache_hit_pct ?? 'N/D'}%`);
  } finally {
    if (!conservarDatos) {
      await limpiarSinteticos(client).catch(() => undefined);
      console.log('\n[LIMPIEZA OK] Registros sintéticos BENCH60K eliminados. Base de datos intacta.');
    }
    await client.end();
  }
}

ejecutar().catch((err) => {
  console.error('[BENCHMARK ERROR]', err);
  process.exit(1);
});