import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  OneToMany,
  ManyToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  JoinTable,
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

  @ManyToOne("User", (user: User) => user.articles, {
    nullable: false,
  })
  author: User;

  // НОВОЕ: Связь для избранного
  @ManyToMany("User")
  @JoinTable()
  favoritedBy: User[];

  // НОВОЕ: Вычисляемое поле (не хранится в БД)
  favoritesCount?: number;

  @BeforeInsert()
  setCreatedAt() {
    this.createdAt = new Date();
  }

  @BeforeInsert()
  setSlug() {
    const words = this.title.replaceAll(/[^\w]/g, " ").trim().split(/\s+/);
    this.slug = words.join("-").toLowerCase();
  }
}
