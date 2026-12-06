import { ApiOkResponse } from '@nestjs/swagger';
import { Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, UnprocessableEntityException } from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { DataSource } from 'typeorm';
import { AuthPolicy } from '../auth/auth.policy.js';
import { AuthService } from '../auth/auth.service.js';
import { ProfileResponseDto } from '../auth/dtos/profile.dto.js';
import { User } from '../auth/entities/user.entity.js';
import { Notifications } from '../notifications/notifications.service.js';
import { Follow } from './entities/social.entity.js';

@Controller('api/profiles')
export class ProfilesController {
    constructor(private readonly users: AuthService, private readonly db: DataSource, private readonly notices: Notifications) {}

    private async find(username: string) {
        const user = await this.users.getUserByUsername(username)
        if (!user) throw new NotFoundException({ errors: { profile: ['not found'] } })
        return user
    }

    @ApiOkResponse({ type: ProfileResponseDto })
    @Get(':username') @Authenticate({ optional: true }) @Can.Anyone()
    async profile(@Param('username') name: string, @CurrentUser() viewer: User | null) {
        const user = await this.find(name)
        const following = !!viewer && await this.db.getRepository(Follow).existsBy({ followerId: viewer.id, authorId: user.id })
        return new ProfileResponseDto(user, following)
    }

    @ApiOkResponse({ type: ProfileResponseDto })
    @Post(':username/follow') @HttpCode(200) @Authenticate({ verifiedEmail: true }) @Can(AuthPolicy, 'signedIn')
    async follow(@Param('username') name: string, @CurrentUser() viewer: User) {
        const user = await this.find(name)
        if (user.id === viewer.id) throw new UnprocessableEntityException({ errors: { profile: ['cannot follow yourself'] } })
        await this.db.transaction(async tx => {
            const result = await tx.createQueryBuilder().insert().into(Follow).values({ followerId: viewer.id, authorId: user.id }).orIgnore().returning('*').execute()
            if (result.raw.length) await this.notices.enqueue(tx, user.id, viewer, 'follow')
        })
        void this.notices.flush()
        return new ProfileResponseDto(user, true)
    }

    @ApiOkResponse({ type: ProfileResponseDto })
    @Delete(':username/follow') @Authenticate({ verifiedEmail: true }) @Can(AuthPolicy, 'signedIn')
    async unfollow(@Param('username') name: string, @CurrentUser() viewer: User) {
        const user = await this.find(name)
        await this.db.getRepository(Follow).delete({ followerId: viewer.id, authorId: user.id })
        return new ProfileResponseDto(user, false)
    }
}
