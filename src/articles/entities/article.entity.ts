import {
    Entity,
    Column,
    PrimaryGeneratedColumn,
    ManyToOne,
    BeforeInsert
} from 'typeorm';

import { randomUUID } from 'node:crypto';
import { type User } from '../../auth/entities/user.entity.js';

@Entity()
export class Article {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    title: string;

    @Column({ type: 'text', default: '' })
    description: string;

    @Column({ type: 'text', default: '' })
    body: string;

    @Column('simple-array', { default: '' })
    tagList: string[];

    @ManyToOne('User', (user: User) => user.articles)
    author: User;

    @Column({ nullable: true })
    slug: string;

    @Column({ nullable: true })
    createdAt: Date;

    @BeforeInsert()
    setCreatedAt() {
        this.createdAt = new Date();
    }

    @BeforeInsert()
    setSlug() {
        const words = this.title
            .replaceAll(/[^\w]/g, ' ')
            .trim()
            .split(/\s+/);

        this.slug = words.join('-').toLowerCase()
            + '-' + randomUUID();
    }
}