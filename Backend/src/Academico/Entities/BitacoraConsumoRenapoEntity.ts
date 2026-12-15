import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type TipoEventoFinopsRenapo =
  | 'CONSULTA_VERIFICAMEX'
  | 'LIBERACION_CANDADO_ADMIN'
  | 'RECARGA_BOLSA_ADMIN';

export type ResultadoFinopsRenapo =
  | 'EXITOSO'
  | 'NO_ENCONTRADO'
  | 'ERROR_PROVEEDOR'
  | 'ADMIN_OVERRIDE';

@Entity({ schema: 'academico', name: 'bitacora_consumo_renapo' })
@Index('idx_finops_renapo_num_control', ['numControl'])
@Index('idx_finops_renapo_fecha', ['fechaRegistro'])
export class BitacoraConsumoRenapoEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'id_consumo' })
  idConsumo: string;

  @Column({ name: 'num_control', type: 'varchar', length: 40 })
  numControl: string;

  @Column({ name: 'curp_enmascarada', type: 'varchar', length: 24, nullable: true })
  curpEnmascarada: string | null;

  @Column({ name: 'curp_hash_sha256', type: 'varchar', length: 64, nullable: true })
  curpHashSha256: string | null;

  @Column({ name: 'tipo_evento', type: 'varchar', length: 32 })
  tipoEvento: TipoEventoFinopsRenapo;

  @Column({ name: 'costo_tokens', type: 'int', default: 1 })
  costoTokens: number;

  @Column({ name: 'tokens_recargados', type: 'int', default: 0 })
  tokensRecargados: number;

  @Column({ name: 'resultado_api', type: 'varchar', length: 24 })
  resultadoApi: ResultadoFinopsRenapo;

  @Column({ name: 'id_usuario_ejecutor', type: 'varchar', length: 80, nullable: true })
  idUsuarioEjecutor: string | null;

  @Column({ name: 'ejecutado_por_nombre', type: 'varchar', length: 160 })
  ejecutadoPorNombre: string;

  @Column({ name: 'observaciones', type: 'text', nullable: true })
  observaciones: string | null;

  @CreateDateColumn({ name: 'fecha_registro', type: 'timestamptz' })
  fechaRegistro: Date;
}