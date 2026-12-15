import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

import {
  COLA_CORREO_TRANSACCIONAL,
  JobCorreoTransaccional,
  PayloadCorreoBienvenidaOperador,
  PayloadCorreoKitB2B,
} from './DTOs/CorreoTransaccionalDTOs.js';
import {
  construirPlantillaBienvenidaOperador,
  construirPlantillaKitIntegracionB2B,
} from './Templates/PlantillasCorreoItd.js';

@Injectable()
export class CorreoTransaccionalService {
  private readonly logger = new Logger(CorreoTransaccionalService.name);

  constructor(
    @InjectQueue(COLA_CORREO_TRANSACCIONAL)
    private readonly correoQueue: Queue<JobCorreoTransaccional>,
    private readonly configService: ConfigService,
  ) {}

  async encolarCorreoBienvenidaOperador(
    datos: Omit<PayloadCorreoBienvenidaOperador, 'urlAccesoSistema'>,
  ): Promise<{ encolado: boolean; jobId: string | null }> {
    const urlFrontend = (
      this.configService.get<string>('FRONTEND_PUBLIC_URL') ||
      'http://localhost:4200'
    ).replace(/\/$/, '');

    const plantilla = construirPlantillaBienvenidaOperador({
      ...datos,
      urlAccesoSistema: `${urlFrontend}/iniciar-sesion`,
    });

    return this.despacharEnCola({
      tipo: 'BIENVENIDA_OPERADOR_IAM',
      destinatario: datos.emailDestino.trim().toLowerCase(),
      asunto: plantilla.asunto,
      html: plantilla.html,
      textoPlano: plantilla.textoPlano,
      metadatosAuditoria: {
        rolAsignado: datos.rolAsignado,
        departamento: datos.departamento,
      },
    });
  }

  async encolarCorreoKitB2B(
    datos: Omit<PayloadCorreoKitB2B, 'urlBaseApi'>,
  ): Promise<{ encolado: boolean; jobId: string | null }> {
    const urlBaseApi = (
      this.configService.get<string>('BACKEND_PUBLIC_URL') ||
      'http://localhost:3000'
    ).replace(/\/$/, '');

    const plantilla = construirPlantillaKitIntegracionB2B({
      ...datos,
      urlBaseApi,
    });

    return this.despacharEnCola({
      tipo: datos.esRotacion ? 'ROTACION_API_KEY_B2B' : 'KIT_INTEGRACION_B2B',
      destinatario: datos.emailDestino.trim().toLowerCase(),
      asunto: plantilla.asunto,
      html: plantilla.html,
      textoPlano: plantilla.textoPlano,
      metadatosAuditoria: {
        folioConvenio: datos.folioConvenio,
        cuotaDiaria: datos.cuotaDiaria,
      },
    });
  }

  private async despacharEnCola(
    payload: JobCorreoTransaccional,
  ): Promise<{ encolado: boolean; jobId: string | null }> {
    try {
      const job = await this.correoQueue.add(payload.tipo, payload, {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 3000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      });

      return { encolado: true, jobId: String(job.id ?? '') };
    } catch (err: any) {
      this.logger.error(
        `No se pudo encolar el correo ${payload.tipo} para ${payload.destinatario}: ${err?.message || err}`,
      );
      return { encolado: false, jobId: null };
    }
  }
}