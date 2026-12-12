import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  OneToMany,
  ManyToOne,
} from 'typeorm';
import { Article } from '../../articles/entities/article.entity.js';
import { Comment } from '../../articles/entities/comment.entity.js';
import { Role } from './role.entity.js';
import { JoinColumn } from 'typeorm';

@Entity()
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column()
  password: string;

  @Column({ unique: true })
  email: string;

  @Column({ type: 'varchar', nullable: true })
  bio: string | null;

  @Column({ default: 'default-avatar.png' })
  image: string;

  @Column({ default: false })
  emailVerified: boolean;

  @OneToMany(() => Article, (article) => article.author)
  articles: Article[];

  @OneToMany(() => Comment, (comment) => comment.author)
  comments: Comment[];

  @ManyToOne(() => Role, (role) => role.users)
  role: Role;

  @Column({ default: false })
  is_banned: boolean;
}
