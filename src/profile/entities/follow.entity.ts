import { Entity, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Unique,
} from 'typeorm';

import { User } from '../../auth/entities/user.entity.js';

@Entity()
@Unique(['follower', 'following'])
export class Follow {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    //тот кто подписался
    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'followerId' })
    follower: User;

    //на кого подписались
    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'followingId' })
    following: User;
}