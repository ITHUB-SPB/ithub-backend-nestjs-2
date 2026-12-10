import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';

import { CommentsService } from './comments.service.js';
import { CommentsController } from './comments.controller.js';
import { Comment } from './entities/comment.entity.js';
import { User } from '../auth/entities/user.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Comment, User]),
    AuthModule
  ],
  controllers: [CommentsController],
  providers: [CommentsService],
})
export class CommentsModule { }