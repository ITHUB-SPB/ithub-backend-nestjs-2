import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { type User } from '../../auth/entities/user.entity.js';

@Entity()
export class Article {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  title: string;

  @Column({ nullable: true })
  description: string;

  @Column('text', { nullable: true })
  body: string;

  @Column({ unique: true, nullable: true })
  slug: string;

  @Column({ type: 'simple-json', default: '[]' })
  tagList: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ default: false })
  isPublished: boolean;

  @ManyToOne('User', (user: User) => user.articles, {
    nullable: false,
  })
  author: User;

  @BeforeInsert()
  setInitialSlug() {
    if (!this.slug) {
      this.slug = this.title;
    }
  }
}
