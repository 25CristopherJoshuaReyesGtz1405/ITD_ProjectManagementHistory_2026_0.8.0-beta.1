import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as fsPromises from 'fs/promises';

import { FilaExcelNormalizada } from './ClasificadorHistoricoExcel.js';

@Processor('ingesta-historica-queue')
export class IngestaHistoricaWorker extends WorkerHost {
  private readonly logger = new Logger(IngestaHistoricaWorker.name);
  private readonly TAMANO_LOTE = 250;

  constructor(private readonly dataSource: DataSource) {
    super();
  }

  async process(
    job: Job<{
      rutaStaging: string;
      nombreArchivo: string;
      totalRegistros: number;
      idUsuarioEjecuta: string;
    }>,
  ) {
    const { rutaStaging, nombreArchivo } = job.data;
    const raw = await fsPromises.readFile(rutaStaging, 'utf8');
    const { filasListas } = JSON.parse(raw) as { filasListas: FilaExcelNormalizada[] };

    let insertados = 0;
    let omitidosDuplicado = 0;
    let errores = 0;
    const total = filasListas.length;

    for (let i = 0; i < total; i += this.TAMANO_LOTE) {
      const lote = filasListas.slice(i, i + this.TAMANO_LOTE);
      const qr = this.dataSource.createQueryRunner();
      await qr.connect();
      await qr.startTransaction();

      try {
        for (const fila of lote) {
          await qr.query('SAVEPOINT sp_fila');
          try {
            // 1. Insertar Persona con origen HISTORICO_SIN_CURP (cero CURPs ficticias)
            const docAlterno = fila.numControlBachillerato
              ? `BACH-${fila.numControlBachillerato}`
              : `HIST-${fila.numControl}`;

            const personaRes = await qr.query(
              `
              INSERT INTO identidad.persona (
                curp, origen_identidad, documento_alterno, nombre, primer_apellido, segundo_apellido
              )
              VALUES (NULL, 'HISTORICO_SIN_CURP', $1, $2, $3, $4)
              RETURNING id_persona;
              `,
              [docAlterno, fila.nombre, fila.primerApellido, fila.segundoApellido],
            );
            const idPersona = personaRes[0].id_persona;

            // 2. Insertar Expediente (con estatus real: Activo o Baja Definitiva)
            const expRes = await qr.query(
              `
              INSERT INTO academico.expediente (
                num_control, id_persona, id_carrera, id_nivel, id_estatus,
                folio_digital, generacion, modalidad, observaciones
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, 'PRESENCIAL', $8)
              RETURNING id_expediente;
              `,
              [
                fila.numControl,
                idPersona,
                fila.idCarreraResuelta ?? 1,
                fila.idNivel,
                fila.idEstatus,
                `FD-${fila.numControl}`,
                fila.generacion,
                fila.observacionesConsolidadas,
              ],
            );

            // 3. Inicializar registro 1:1 de Titulación (checklist vacío listo para completar)
            await qr.query(
              `INSERT INTO academico.titulacion (id_expediente) VALUES ($1);`,
              [expRes[0].id_expediente],
            );

            await qr.query('RELEASE SAVEPOINT sp_fila');
            insertados += 1;
          } catch (rowErr: any) {
            await qr.query('ROLLBACK TO SAVEPOINT sp_fila');
            if (rowErr?.code === '23505') omitidosDuplicado += 1;
            else errores += 1;
          }
        }

        await qr.commitTransaction();
      } catch (batchErr) {
        await qr.rollbackTransaction();
        throw batchErr;
      } finally {
        await qr.release();
      }

      const procesados = Math.min(total, i + lote.length);
      await job.updateProgress({
        porcentaje: Math.round((procesados / total) * 100),
        procesados,
        total,
        insertados,
        omitidosDuplicado,
        errores,
      });
    }

    await fsPromises.unlink(rutaStaging).catch(() => undefined);

    this.logger.log(
      `[INGESTA_HISTORICA] Completada "${nombreArchivo}" | Insertados=${insertados} | Duplicados=${omitidosDuplicado} | Errores=${errores}`,
    );

    return { nombreArchivo, total, insertados, omitidosDuplicado, errores };
  }
}