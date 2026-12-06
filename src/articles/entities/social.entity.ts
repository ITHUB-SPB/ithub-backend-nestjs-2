import { Column, CreateDateColumn, Entity, ForeignKey, JoinColumn, ManyToOne, PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { User } from '../../auth/entities/user.entity.js';
import { Article } from './article.entity.js';

@Entity()
export class Follow {
    @PrimaryColumn('uuid') @ForeignKey(() => User, { onDelete: 'CASCADE' }) followerId: string;
    @PrimaryColumn('uuid') @ForeignKey(() => User, { onDelete: 'CASCADE' }) authorId: string;
}

@Entity()
export class Favorite {
    @PrimaryColumn('uuid') @ForeignKey(() => User, { onDelete: 'CASCADE' }) userId: string;
    @PrimaryColumn('uuid') @ForeignKey(() => Article, { onDelete: 'CASCADE' }) articleId: string;
}

@Entity()
export class Comment {
    @PrimaryGeneratedColumn() id: number;
    @Column('text') body: string;
    @Column('uuid') @ForeignKey(() => Article, { onDelete: 'CASCADE' }) articleId: string;
    @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
    @JoinColumn({ name: 'authorId' }) author: User;
    @CreateDateColumn() createdAt: Date;
    @UpdateDateColumn() updatedAt: Date;
}
