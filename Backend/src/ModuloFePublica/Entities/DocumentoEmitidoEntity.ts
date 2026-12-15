import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type EstatusDocumentoEmitido = 'VIGENTE' | 'REVOCADO';

@Entity({ schema: 'academico', name: 'documento_emitido' })
@Index('idx_doc_emitido_folio_unico', ['folio'], { unique: true })
@Index('idx_doc_emitido_hash', ['hashFirmaHmac'])
export class DocumentoEmitidoEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'id_documento_emitido' })
  idDocumentoEmitido: string;

  @Column({ name: 'folio', type: 'varchar', length: 80, unique: true })
  folio: string;

  @Column({ name: 'codigo_formato_iso', type: 'varchar', length: 40 })
  codigoFormatoIso: string; // Ej. ITD-SE-GOB-001, ITD-SE-AUD-001, ITD-SE-FIN-001

  @Column({ name: 'titulo_documento', type: 'varchar', length: 220 })
  tituloDocumento: string;

  @Column({ name: 'referencia_expediente', type: 'varchar', length: 40, nullable: true })
  referenciaExpediente: string | null; // Matrícula o 'GLOBAL'

  @Column({ name: 'hash_firma_hmac', type: 'varchar', length: 64 })
  hashFirmaHmac: string; // HMAC-SHA256 de 64 hex firmado en servidor

  @Column({ name: 'cadena_original', type: 'text' })
  cadenaOriginal: string;

  @Column({ name: 'resumen_publico', type: 'jsonb', default: () => "'{}'" })
  resumenPublico: Record<string, string | number | boolean>;

  @Column({
    name: 'estatus',
    type: 'varchar',
    length: 20,
    default: 'VIGENTE',
  })
  estatus: EstatusDocumentoEmitido;

  @Column({ name: 'emitido_por_id', type: 'varchar', length: 80 })
  emitidoPorId: string;

  @Column({ name: 'emitido_por_nombre', type: 'varchar', length: 160 })
  emitidoPorNombre: string;

  @Column({ name: 'ip_emision', type: 'varchar', length: 64, nullable: true })
  ipEmision: string | null;

  @CreateDateColumn({ name: 'fecha_emision', type: 'timestamptz' })
  fechaEmision: Date;

  @Column({ name: 'motivo_revocacion', type: 'text', nullable: true })
  motivoRevocacion: string | null;

  @Column({ name: 'revocado_por_nombre', type: 'varchar', length: 160, nullable: true })
  revocadoPorNombre: string | null;

  @Column({ name: 'fecha_revocacion', type: 'timestamptz', nullable: true })
  fechaRevocacion: Date | null;
}