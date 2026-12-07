import {  Entity, Column, PrimaryColumn, OneToMany } from 'typeorm'
import type { User } from './user.entity.js';

export type RoleId = "author" | "moderator" | "superadmin"

@Entity()
export class Role {
    @PrimaryColumn({ type: "varchar" })
    id: RoleId;

    @Column({ unique: true })
    title: string;

    @OneToMany('User', (user: User) => user.role)
    users: User[]
}
