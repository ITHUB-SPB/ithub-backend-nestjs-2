import {
  CurrentUser,
  Authenticate,
  JwtBearerProvider,
  SessionCookieProvider,
} from '@nestjs/authentication';

import { Can } from '@nestjs/authorization';
import { Controller, Get, Query} from '@nestjs/common'

import { ApiBearerAuth } from '@nestjs/swagger';
import { User } from '../../auth/entities/user.entity.js';
import { NotificationsService } from './notifications.service.js';

@Controller('api/notifications')
export class NotificationsController {
    constructor (
        private readonly notificationsService: NotificationsService,
    ) {}

    @ApiBearerAuth('JWT')
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
    })

    @Get()
    async findAll(
        @CurrentUser() user: User,
        @Query('unreadOnly') unreadOnly?: string,
    )
    {
        const onlyUnread = unreadOnly === 'true';
        const notifications = await this.notificationsService.findForUser(user.id, onlyUnread);
        return { notifications };

    }

}