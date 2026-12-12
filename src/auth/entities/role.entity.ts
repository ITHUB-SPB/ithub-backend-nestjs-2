import {  Entity, Column, PrimaryColumn, OneToMany } from 'typeorm'
import { User } from './user.entity.js';

import { User } from './user.entity.js';

export type RoleId = 'author' | 'moderator' | 'superadmin';

@Entity('roles')
export class Role {
  @PrimaryColumn('varchar')
  id: RoleId;

  @Column({ unique: true })
  title: string;

  @OneToMany(() => User, (user) => user.role)
  users: User[];
}
