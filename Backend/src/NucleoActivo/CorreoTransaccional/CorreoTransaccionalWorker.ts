import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import * as nodemailer from 'nodemailer';

import {
  COLA_CORREO_TRANSACCIONAL,
  JobCorreoTransaccional,
} from './DTOs/CorreoTransaccionalDTOs.js';
import { CircuitBreakerService } from '../Resiliencia/CircuitBreakerService.js';

@Processor(COLA_CORREO_TRANSACCIONAL)
export class CorreoTransaccionalWorker
  extends WorkerHost
  implements OnModuleInit
{
  private readonly logger = new Logger(CorreoTransaccionalWorker.name);
  private transporter: nodemailer.Transporter | null = null;
  private remitenteOficial =
    '"SIGAH ITD • Servicios Escolares" <sigah@itdurango.edu.mx>';

  @Optional() private readonly circuitBreaker?: CircuitBreakerService

  constructor(private readonly configService: ConfigService) {
    super();
    
  }

  onModuleInit(): void {
    const host = this.configService.get<string>('SMTP_HOST')?.trim();
    const port = Number(this.configService.get<string>('SMTP_PORT') || 587);
    const user = this.configService.get<string>('SMTP_USER')?.trim();
    const pass = this.configService.get<string>('SMTP_PASS')?.trim();
    const fromConfig = this.configService.get<string>('SMTP_FROM')?.trim();

    if (fromConfig) {
      this.remitenteOficial = fromConfig;
    }

    if (!host || !user || !pass) {
      this.logger.warn(
        'SMTP_HOST/SMTP_USER/SMTP_PASS no configurados en .env. Los correos se registrarán en modo SIMULADO_SIN_SMTP.',
      );
      this.transporter = null;
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    this.logger.log(`Transporte SMTP inicializado en ${host}:${port}`);
  }

  async process(
    job: Job<JobCorreoTransaccional>,
  ): Promise<{ enviado: boolean; modo: 'SMTP_REAL' | 'SIMULADO_SIN_SMTP'; messageId: string }> {
    const { tipo, destinatario, asunto, html, textoPlano } = job.data;

    if (!this.transporter) {
      this.logger.log(
        `[SIMULADO_SIN_SMTP] Job #${job.id} | Tipo: ${tipo} | Para: ${destinatario} | Asunto: "${asunto}"`,
      );
      return {
        enviado: true,
        modo: 'SIMULADO_SIN_SMTP',
        messageId: `sim-${job.id || Date.now()}`,
      };
    }

    const transporter = this.transporter;
    const enviarCorreo = () => transporter.sendMail({
      from: this.remitenteOficial,
      to: destinatario,
      subject: asunto,
      text: textoPlano,
      html,
    });
    const info = this.circuitBreaker
      ? await this.circuitBreaker.ejecutar('SMTP_CORREO', enviarCorreo)
      : await enviarCorreo();

    this.logger.log(
      `[SMTP_REAL] Correo ${tipo} entregado a ${destinatario} (messageId=${info.messageId})`,
    );

    return {
      enviado: true,
      modo: 'SMTP_REAL',
      messageId: info.messageId,
    };
  }
}