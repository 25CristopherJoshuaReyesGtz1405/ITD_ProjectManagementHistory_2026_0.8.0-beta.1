import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class IndicesEscalamientoService implements OnModuleInit {
  private readonly logger = new Logger(IndicesEscalamientoService.name);
  private ejecutado = false;

  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    if (this.ejecutado || !this.dataSource?.isInitialized) {
      return;
    }
    this.ejecutado = true;
    await this.aplicarExtensionesEIndices();
  }

  async aplicarExtensionesEIndices(): Promise<void> {
    // 1. Intentar habilitar extensiones (no bloquea si el rol no es superusuario o ya viven en otro esquema)
    for (const ext of ['pg_trgm', 'unaccent']) {
      try {
        await this.dataSource.query(`CREATE EXTENSION IF NOT EXISTS ${ext};`);
      } catch (err: any) {
        this.logger.warn(
          `[FASE 4.1 BD] Extensión ${ext} omitida o gestionada externamente: ${err?.message || String(err)}`,
        );
      }
    }

    // 2. Crear public.f_unaccent(text) de forma 100% garantizada (unaccent en cualquier esquema o fallback nativo translate)
    await this.dataSource.query(`
      DO $$
      DECLARE
        v_schema text;
      BEGIN
        SELECT n.nspname INTO v_schema
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE p.proname = 'unaccent'
          AND pg_get_function_identity_arguments(p.oid) = 'regdictionary, text'
        LIMIT 1;

        IF v_schema IS NOT NULL THEN
          EXECUTE format(
            'CREATE OR REPLACE FUNCTION public.f_unaccent(text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS $f$ SELECT %I.unaccent(%L, $1); $f$;',
            v_schema,
            v_schema || '.unaccent'
          );
        ELSE
          EXECUTE $body$
            CREATE OR REPLACE FUNCTION public.f_unaccent(text)
            RETURNS text
            LANGUAGE sql
            IMMUTABLE PARALLEL SAFE STRICT
            AS $f$
              SELECT translate(
                $1,
                'ÁÀÂÄÃÅáàâäãåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÖÕóòôöõÚÙÛÜúùûüÑñÇç',
                'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuNnCc'
              );
            $f$;
          $body$;
        END IF;
      END $$;
    `);

    // 3. Detectar esquema de gin_trgm_ops (public en Docker local, extensions en Supabase)
    let trgmOpClass: string | null = null;
    try {
      const res = await this.dataSource.query(`
        SELECT n.nspname AS schema_name
        FROM pg_opclass oc
        JOIN pg_namespace n ON n.oid = oc.opcnamespace
        WHERE oc.opcname = 'gin_trgm_ops'
        LIMIT 1;
      `);
      if (res?.[0]?.schema_name) {
        trgmOpClass = `${res[0].schema_name}.gin_trgm_ops`;
      }
    } catch {
      trgmOpClass = null;
    }

    const sentencias: Array<{ nombre: string; sql: string }> = [
      // 0. Sincronizar nulabilidad de auditoria.historial_expediente con academico.expediente
      {
        nombre: 'fix_auditoria_historial_folio_nullable',
        sql: `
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
        `,
      },
      // Limpiar restricción UNIQUE heredada en persona.curp (si existía de TypeORM)
      {
        nombre: 'drop_legacy_unique_persona_curp',
        sql: `
          DO $$
          DECLARE r record;
          BEGIN
            FOR r IN
              SELECT conname
              FROM pg_constraint c
              JOIN pg_class t ON t.oid = c.conrelid
              JOIN pg_namespace n ON n.oid = t.relnamespace
              WHERE n.nspname = 'identidad'
                AND t.relname = 'persona'
                AND c.contype = 'u'
                AND pg_get_constraintdef(c.oid) ILIKE '%(curp)%'
            LOOP
              EXECUTE format('ALTER TABLE identidad.persona DROP CONSTRAINT IF EXISTS %I', r.conname);
            END LOOP;
          END $$;
        `,
      },
      // Índice único parcial para CURP activa (permite NULL en históricos previos a 1996 / extranjeros)
      {
        nombre: 'uq_persona_curp_activa',
        sql: `
          CREATE UNIQUE INDEX IF NOT EXISTS uq_persona_curp_activa
          ON identidad.persona (curp)
          WHERE curp IS NOT NULL AND fecha_baja IS NULL;
        `,
      },
      // Índice único parcial para Número de Control activo
      {
        nombre: 'uq_expediente_num_control_activo',
        sql: `
          CREATE UNIQUE INDEX IF NOT EXISTS uq_expediente_num_control_activo
          ON academico.expediente (UPPER(num_control))
          WHERE fecha_baja IS NULL;
        `,
      },
      // Índice compuesto Keyset Pagination (+60,000 expedientes)
      {
        nombre: 'idx_expediente_keyset_activos',
        sql: `
          CREATE INDEX IF NOT EXISTS idx_expediente_keyset_activos
          ON academico.expediente (fecha_creacion DESC, id_expediente DESC)
          WHERE fecha_baja IS NULL;
        `,
      },
      {
        nombre: 'idx_expediente_carrera_estatus_activo',
        sql: `
          CREATE INDEX IF NOT EXISTS idx_expediente_carrera_estatus_activo
          ON academico.expediente (id_carrera, id_estatus, fecha_creacion DESC)
          WHERE fecha_baja IS NULL;
        `,
      },
      {
        nombre: 'idx_expediente_id_persona_activo',
        sql: `
          CREATE INDEX IF NOT EXISTS idx_expediente_id_persona_activo
          ON academico.expediente (id_persona)
          WHERE fecha_baja IS NULL;
        `,
      },
      // Índice Full-Text en español sobre texto OCR
      {
        nombre: 'idx_archivo_ocr_tsvector_es',
        sql: `
          CREATE INDEX IF NOT EXISTS idx_archivo_ocr_tsvector_es
          ON archivo_fisico.archivo_digital
          USING gin (to_tsvector('spanish', public.f_unaccent(coalesce(contenido_texto, ''))))
          WHERE fecha_baja IS NULL AND contenido_texto IS NOT NULL;
        `,
      },
      // Unicidad legal de Libro y Foja en Actas de Titulación
      {
        nombre: 'uq_tramite_libro_foja',
        sql: `
          CREATE UNIQUE INDEX IF NOT EXISTS uq_tramite_libro_foja
          ON academico.tramite_titulacion (libro_numero, foja_numero)
          WHERE libro_numero IS NOT NULL AND foja_numero IS NOT NULL;
        `,
      },
      // Índices para tablas de alto crecimiento
      {
        nombre: 'idx_auditoria_exp_fecha_desc',
        sql: `
          CREATE INDEX IF NOT EXISTS idx_auditoria_exp_fecha_desc
          ON academico.expediente_auditoria (id_expediente, fecha_accion DESC);
        `,
      },
      {
        nombre: 'idx_notificacion_usuario_leida_fecha',
        sql: `
          CREATE INDEX IF NOT EXISTS idx_notificacion_usuario_leida_fecha
          ON identidad.notificacion_usuario (id_usuario_destino, leida, fecha_emision DESC);
        `,
      },
    ];

    if (trgmOpClass) {
      sentencias.push(
        // Índices B-Tree completos para Foreign Keys (aceleran JOINs y validación referencial +60k)
        {
          nombre: 'idx_expediente_id_persona_fk',
          sql: `
          CREATE INDEX IF NOT EXISTS idx_expediente_id_persona_fk
          ON academico.expediente (id_persona);
        `,
        },
        {
          nombre: 'idx_archivo_digital_id_expediente_fk',
          sql: `
          CREATE INDEX IF NOT EXISTS idx_archivo_digital_id_expediente_fk
          ON archivo_fisico.archivo_digital (id_expediente);
        `,
        },
        {
          nombre: 'idx_prestamo_id_expediente_fk',
          sql: `
          CREATE INDEX IF NOT EXISTS idx_prestamo_id_expediente_fk
          ON archivo_fisico.prestamo (id_expediente);
        `,
        },
        {
          nombre: 'idx_tramite_titulacion_id_expediente_fk',
          sql: `
          CREATE INDEX IF NOT EXISTS idx_tramite_titulacion_id_expediente_fk
          ON academico.tramite_titulacion (id_expediente);
        `,
        },
        {
          nombre: 'idx_expediente_num_control_trgm',
          sql: `
            CREATE INDEX IF NOT EXISTS idx_expediente_num_control_trgm
            ON academico.expediente
            USING gin (public.f_unaccent(lower(num_control)) ${trgmOpClass})
            WHERE fecha_baja IS NULL;
          `,
        },
        {
          nombre: 'idx_persona_busqueda_trgm',
          sql: `
            CREATE INDEX IF NOT EXISTS idx_persona_busqueda_trgm
            ON identidad.persona
            USING gin (
              public.f_unaccent(
                lower(
                  coalesce(nombre, '') || ' ' ||
                  coalesce(primer_apellido, '') || ' ' ||
                  coalesce(segundo_apellido, '') || ' ' ||
                  coalesce(curp, '')
                )
              ) ${trgmOpClass}
            )
            WHERE fecha_baja IS NULL;
          `,
        },
        {
          nombre: 'idx_archivo_ocr_trgm',
          sql: `
            CREATE INDEX IF NOT EXISTS idx_archivo_ocr_trgm
            ON archivo_fisico.archivo_digital
            USING gin (public.f_unaccent(lower(coalesce(contenido_texto, ''))) ${trgmOpClass})
            WHERE fecha_baja IS NULL AND contenido_texto IS NOT NULL;
          `,
        },
      );
    }

    for (const paso of sentencias) {
      try {
        await this.dataSource.query(paso.sql);
      } catch (err: any) {
        this.logger.warn(
          `[FASE 4.1 BD] Aviso al aplicar ${paso.nombre}: ${err?.message || String(err)}`,
        );
      }
    }

    this.logger.log(
      `[FASE 4.1 BD] f_unaccent e índices +60k verificados (pg_trgm: ${trgmOpClass || 'no disponible'}).`,
    );
  }
}
