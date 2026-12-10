import { Entity, Column, PrimaryGeneratedColumn, OneToMany, ManyToOne } from 'typeorm'
import { Article } from '../../articles/entities/article.entity.js';
import type { Role } from './role.entity.js';
import { JoinColumn } from 'typeorm';

import { Comment } from '../../articles/entities/comment.entity.js';

@Entity()
export class User {
    @PrimaryGeneratedColumn("uuid")
    id: string;

    @Column({ unique: true })
    username: string;

    @Column()
    password: string;

    @Column({ unique: true })
    email: string;

    @Column({ type: 'varchar', nullable: true })
    bio: string | null;
    
    @Column({ type: 'varchar', nullable: true, default: null })
    image: string | null;

    @Column({ default: false })
    emailVerified: boolean;

    @OneToMany(() => Article, article => article.author)
    articles: Article[]

    @ManyToOne('Role', (role: Role) => role.users, { cascade: true })
    @JoinColumn({ name: 'roleId' })
    role: Role

    @OneToMany(() => Comment, comment => comment.author)
    comments: Comment[]
}
