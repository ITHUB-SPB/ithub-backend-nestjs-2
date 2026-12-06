import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { Follow, Favorite, Comment } from './entities/social.entity.js';
import { Notifications } from '../notifications/notifications.service.js';
import { Notice } from '../notifications/notice.entity.js';
import { ProfilesController } from './profiles.controller.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';

import { ArticlesPolicy } from './articles.policy.js';
import { ArticlesService } from './articles.service.js';
import { ArticlesController } from './articles.controller.js';
import { Article } from './entities/article.entity.js';
import { TagsController } from './tags.controller.js';
import { TagsService } from './tags.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Article, Follow, Favorite, Comment, Notice]),
    ConfigModule, ScheduleModule.forRoot(),
    AuthModule
  ],
  controllers: [ProfilesController, ArticlesController, TagsController],
  providers: [Notifications, ArticlesPolicy, ArticlesService, TagsService],
})
export class ArticlesModule {}
