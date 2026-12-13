import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn({ name: 'id' })
  Id: number;

  @Column({ name: 'account', length: 50, unique: true })
  Account: string;

  @Column({ name: 'name', length: 50, nullable: true })
  Name?: string;

  @Column({ name: 'email', length: 50, nullable: true })
  Email?: string;

  @Column({ name: 'pwd', length: 200, select: false })
  Pwd: string;

  @Column({ name: 'isactive', type: 'boolean', nullable: true, default: true })
  IsActive?: boolean;

  @Column({
    name: 'roleid',
    type: 'bigint',
    nullable: true,
    transformer: {
      to: (value?: number | string | null) => value ?? null,
      from: (value?: string | null) =>
        value === null || value === undefined ? null : Number(value),
    },
  })
  RoleId?: number;

  @CreateDateColumn({ name: 'createddate', type: 'timestamp' })
  CreatedDate!: Date;

  @UpdateDateColumn({ name: 'updateddate', type: 'timestamp' })
  UpdatedDate!: Date;
}
