import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  VersionColumn,
} from 'typeorm';

export type OrigenIdentidadSigah =
  | 'NACIONAL_CON_CURP'
  | 'HISTORICO_SIN_CURP'
  | 'EXTRANJERO';

@Entity({ schema: 'identidad', name: 'persona' })
export class PersonaEntity {
  
  @PrimaryGeneratedColumn('uuid', { name: 'id_persona' })
  idPersona: string;

  @Column({ type: 'varchar', length: 18, nullable: true, name: 'curp' })
  curp: string | null;

  @Column({
    type: 'varchar',
    length: 25,
    name: 'origen_identidad',
    default: 'NACIONAL_CON_CURP',
  })
  origenIdentidad: OrigenIdentidadSigah;

  @Column({ type: 'varchar', length: 40, nullable: true, name: 'documento_alterno' })
  documentoAlterno: string | null;

  @Column({ type: 'varchar', length: 13, nullable: true, name: 'rfc' })
  rfc: string | null;

  @Column({ type: 'varchar', length: 100, name: 'nombre', default: 'N/A' })
  nombre: string;

  @Column({ type: 'varchar', length: 50, name: 'primer_apellido', default: 'N/A' })
  primerApellido: string;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'segundo_apellido', default: 'N/A' })
  segundoApellido: string | null;

  @Column({ type: 'char', length: 1, name: 'genero', nullable: true })
  genero: string | null;

  @CreateDateColumn({ type: 'timestamp', name: 'fecha_creacion', default: () => 'CURRENT_TIMESTAMP' })
  fechaCreacion: Date;

  @UpdateDateColumn({ type: 'timestamp', name: 'fecha_actualizacion', default: () => 'CURRENT_TIMESTAMP' })
  fechaActualizacion: Date;

  @DeleteDateColumn({ type: 'timestamp', name: 'fecha_baja', nullable: true })
  fechaBaja: Date | null;

  @VersionColumn({ name: 'version', default: 1 })
  version: number;
}