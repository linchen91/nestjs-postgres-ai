import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToMany,
  JoinTable,
} from 'typeorm';

import { Device } from '../devices/device.entity';

@Entity('roles')
export class Role {
  @PrimaryGeneratedColumn({ name: 'id' })
  Id: number;

  @Column({ name: 'name', length: 50, nullable: true })
  Name?: string;

  @ManyToMany(() => Device)
  @JoinTable({
    name: 'roledevices',
    joinColumn: { name: 'roleid', referencedColumnName: 'Id' },
    inverseJoinColumn: { name: 'deviceid', referencedColumnName: 'Id' },
  })
  Devices?: Device[];

  @CreateDateColumn({ name: 'createddate', type: 'timestamp' })
  CreatedDate!: Date;

  @UpdateDateColumn({ name: 'updateddate', type: 'timestamp' })
  UpdatedDate!: Date;
}
