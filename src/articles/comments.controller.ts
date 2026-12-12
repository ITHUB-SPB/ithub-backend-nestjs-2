import {
  Controller,
  Post,
  Body,
  Param,
  Delete,
  Get,
} from '@nestjs/common';
import {
  CurrentUser,
  Public,
  Authenticate,
  SessionCookieProvider,
  JwtBearerProvider,
} from '@nestjs/authentication';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Can } from '@nestjs/authorization';

import { CommentsService } from './comments.service.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';
import {
  CommentResponseDto,
  CommentsResponseDto,
} from './dto/comment-response.dto.js';
import { User } from '../auth/entities/user.entity.js';

@Controller('api/articles')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Post(':slug/comments')
  async create(
    @CurrentUser() user: User,
    @Param('slug') slug: string,
    @Body() dto: CreateCommentDto,
  ) {
    const result = await this.commentsService.create({
      ...dto,
      slug,
      userEmail: user.email,
    });
    return new CommentResponseDto(result);
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Delete(':slug/comments/:id')
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.commentsService.remove(user, id);
  }

  @Get(':slug/comments')
  @Public()
  async findAll(@Param('slug') slug: string) {
    const comments =
      await this.commentsService.findByArticleSlug(slug);
    return new CommentsResponseDto({
      comments: comments.map((comment) => ({
        ...comment,
        author: {
          ...comment.author,
          bio: comment.author.bio ?? '',
          image: comment.author.image ?? '',
        },
      })),
    });
  }
}
