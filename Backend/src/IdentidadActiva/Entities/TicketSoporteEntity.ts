import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { UsuarioEntity } from './UsuarioEntity.js';
import { MensajeSoporteEntity } from './MensajeSoporteEntity.js';

export type CategoriaTicketSoporte =
  | 'ESCANER_OCR'
  | 'PRESTAMOS_OTP'
  | 'PADRON_EXPEDIENTES'
  | 'RED_BOVEDA'
  | 'SUGERENCIA_MEJORA';

export type PrioridadTicketSoporte = 'BAJA' | 'MEDIA' | 'ALTA' | 'URGENTE';
export type EstadoTicketSoporte = 'ABIERTO' | 'EN_ATENCION' | 'RESUELTO';

@Entity('tickets_soporte')
@Index('idx_tickets_soporte_estado_fecha', ['estado', 'fechaCreacion'])
export class TicketSoporteEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'id_ticket' })
  idTicket: string;

  @Column({ type: 'varchar', length: 30, unique: true })
  folio: string;

  @Column({ type: 'varchar', length: 40 })
  categoria: CategoriaTicketSoporte;

  @Column({ type: 'varchar', length: 20, default: 'MEDIA' })
  prioridad: PrioridadTicketSoporte;

  @Column({ type: 'varchar', length: 180 })
  asunto: string;

  @Column({ type: 'text' })
  descripcion: string;

  @Column({ type: 'varchar', length: 25, default: 'ABIERTO' })
  estado: EstadoTicketSoporte;

  @Column({ type: 'jsonb', name: 'telemetria_estacion', nullable: true })
  telemetriaEstacion: {
    navegador: string;
    resolucion: string;
    latenciaMs: number;
  } | null;

  @ManyToOne(() => UsuarioEntity, { eager: true })
  @JoinColumn({ name: 'id_usuario_reporta' })
  usuarioReporta: UsuarioEntity;

  @OneToMany(() => MensajeSoporteEntity, (mensaje) => mensaje.ticket, {
    cascade: true,
  })
  mensajes: MensajeSoporteEntity[];

  @CreateDateColumn({ name: 'fecha_creacion' })
  fechaCreacion: Date;

  @UpdateDateColumn({ name: 'fecha_actualizacion' })
  fechaActualizacion: Date;
}