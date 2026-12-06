import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class Notice {
    @PrimaryGeneratedColumn('uuid') id: string;
    @Column('uuid') recipient: string;
    @Column() actor: string;
    @Column('text') kind: 'follow' | 'favorite' | 'comment';
    @Column('text', { nullable: true }) slug: string | null;
    @CreateDateColumn() createdAt: Date;
}
