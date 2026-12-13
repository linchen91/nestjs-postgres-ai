import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

const numericTransformer = {
  to: (value?: number | string | null) =>
    value === null || value === undefined || value === ''
      ? null
      : Number(value),
  from: (value?: string | number | null) =>
    value === null || value === undefined ? null : Number(value),
};

@Entity('devices')
export class Device {
  @PrimaryGeneratedColumn({ name: 'id' })
  Id: number;

  @Column({
    name: 'code',
    type: 'varchar',
    length: 50,
    unique: true,
    nullable: true,
  })
  Code?: string;

  @Column({ name: 'name', type: 'varchar', length: 50, nullable: true })
  Name?: string;

  @Column({ name: 'devicetype', type: 'varchar', length: 20, nullable: true })
  DeviceType?: string;

  @Column({ name: 'params', type: 'varchar', length: 200, nullable: true })
  Params?: string;

  @Column({
    name: 'lat',
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
    transformer: numericTransformer,
  })
  Lat?: number;

  @Column({
    name: 'lng',
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
    transformer: numericTransformer,
  })
  Lng?: number;

  @Column({ name: 'isactive', type: 'boolean', nullable: true, default: true })
  IsActive?: boolean;

  @Column({ name: 'status', type: 'varchar', length: 20, nullable: true })
  Status?: string;

  @CreateDateColumn({ name: 'createddate', type: 'timestamp' })
  CreatedDate!: Date;

  @UpdateDateColumn({ name: 'updateddate', type: 'timestamp' })
  UpdatedDate!: Date;
}
