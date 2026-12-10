import {
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User } from '../auth/entities/user.entity.js';
import { Follow } from './entities/follow.entity.js';
import { ProfileResult } from '../auth/dtos/profile.dto.js';

@Injectable()
export class ProfilesService {
    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,

        @InjectRepository(Follow)
        private readonly followRepository: Repository<Follow>,
    ) {}

    async getProfile(
        username: string,
        currentUserId?: string,
    ): Promise<ProfileResult> {

        const user = await this.userRepository.findOneBy({ username });

        if (!user) {
            throw new NotFoundException({
                errors: { profile: ['not found'] },
            });
        }

        let following = false;

        if (currentUserId) {         // проверка подписки, если пользователь авторизован
            const subscription = await this.followRepository.findOne({
                where: {
                    follower: { id: currentUserId },
                    following: { id: user.id },
                },
            });

            following = !!subscription;
        }

        return {
            username: user.username,
            bio: user.bio ?? null,
            image: null,
            following,
        };
    }

    async follow( // подписка на пользователя
        username: string,
        currentUserId: string,
    ): Promise<ProfileResult> {

        const targetUser = await this.userRepository.findOneBy({ username });

        if (!targetUser) {
            throw new NotFoundException({
                errors: { profile: ['not found'] },
            });
        }

        const existingFollow = await this.followRepository.findOne({
            where: {         // проверка, существует ли подписка
                follower: { id: currentUserId },
                following: { id: targetUser.id },
            },
        });

        if (!existingFollow) {
            const newFollow = this.followRepository.create({
                follower: { id: currentUserId },
                following: { id: targetUser.id },
            });

            await this.followRepository.save(newFollow);
        }

        return {
            username: targetUser.username,
            bio: targetUser.bio ?? null,
            image: null,
            following: true,
        };
    }

    async unfollow( //отписка
        username: string,
        currentUserId: string,
    ): Promise<ProfileResult> {

        const targetUser = await this.userRepository.findOneBy({ username });

        if (!targetUser) {
            throw new NotFoundException({
                errors: { profile: ['not found'] },
            });
        }

        await this.followRepository.delete({ // удаление подписки из бдшки
            follower: { id: currentUserId },
            following: { id: targetUser.id },
        });

        return {
            username: targetUser.username,
            bio: targetUser.bio ?? null,
            image: null,
            following: false,
        };
    }
}
