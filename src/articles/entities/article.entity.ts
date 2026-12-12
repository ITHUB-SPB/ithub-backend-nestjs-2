import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

import { type User } from "../../auth/entities/user.entity.js";

@Entity()
export class Article {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  title: string;

  @Column()
  description: string;

  @Column("text")
  body: string;

  @Column({ unique: true })
  slug: string;

  @Column({ type: "simple-json", default: "[]" })
  tagList: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ default: false })
  isPublished: boolean;

  @ManyToOne("User", (user: User) => user.articles, {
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
