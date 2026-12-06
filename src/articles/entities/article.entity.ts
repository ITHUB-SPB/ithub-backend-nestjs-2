import { randomUUID } from 'node:crypto'
import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, UpdateDateColumn, BeforeInsert } from 'typeorm'
import { type User } from '../../auth/entities/user.entity.js';

@Entity()
export class Article {
    @PrimaryGeneratedColumn("uuid")
    id: string;

    @Column()
    title: string;

    @Column('text', { default: '' })
    description: string;

    @Column('text', { default: '' })
    body: string;

    @Column('text', { array: true, default: '{}' })
    tagList: string[];

    @ManyToOne('User', (user: User) => user.articles)
    author: User

    @Column({ unique: true, nullable: true })
    slug: string;

    @Column({ nullable: true })
    createdAt: Date

    @UpdateDateColumn() updatedAt: Date;

    @BeforeInsert()
    setCreatedAt() {
        this.createdAt = new Date()
    }

    @BeforeInsert()
    setSlug() {
        const words = this.title.toLowerCase().match(/[\p{L}\p{N}]+/gu)
        this.slug = (words?.join('-') ?? 'article') + '-' + randomUUID()
    }
}
