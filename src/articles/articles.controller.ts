import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Authenticate, CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';

import { ArticlesService } from './articles.service.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticleResponseDto } from './dto/article.dto.js';
import { User } from '../auth/entities/user.entity.js';

@Controller('api/articles')
export class ArticlesController {
  constructor(private readonly articlesService: ArticlesService) {}

  @ApiBearerAuth('JWT')
  @Authenticate({ verifiedEmail: true })
  @Can.Anyone()
  @Post()
  async create(@CurrentUser() user: User, @Body() dto: CreateArticleDto) {
    const article = await this.articlesService.create({ article: dto.article, userId: user.id });
    return new ArticleResponseDto(this.toResponse(article));
  }

  @Public()
  @Get(':slug')
  async findOne(@Param('slug') slug: string) {
    const article = await this.articlesService.findOne(slug);
    return new ArticleResponseDto(this.toResponse(article));
  }

  @ApiBearerAuth('JWT')
  @Authenticate({ verifiedEmail: true })
  @Can.Anyone()
  @Delete(':slug')
  @HttpCode(204)
  async remove(@Param('slug') slug: string, @CurrentUser() user: User): Promise<void> {
    await this.articlesService.remove(slug, user);
  }

  private toResponse(article: Awaited<ReturnType<ArticlesService['findOne']>>) {
    return {
      title: article.title,
      slug: article.slug,
      description: article.description,
      body: article.body,
      tagList: article.tagList ?? [],
      createdAt: article.createdAt,
      author: {
        username: article.author.username,
        bio: article.author.bio ?? null,
        image: article.author.image === 'default-avatar.png' ? null : article.author.image ?? null,
      },
    };
  }
}
