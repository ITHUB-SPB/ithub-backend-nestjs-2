import { Controller, Get, Post, Body, Param, Delete, HttpCode, UseFilters } from '@nestjs/common';
import { CurrentUser, Public, Authenticate, SessionCookieProvider, JwtBearerProvider } from '@nestjs/authentication';
import { ApiBearerAuth } from '@nestjs/swagger'
import { Can } from '@nestjs/authorization';

import { TokenErrorFilter } from '../common/token-error.filter.js';
import { ArticlesService } from './articles.service.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticleResponseDto } from './dto/article.dto.js';

import { User } from '../auth/entities/user.entity.js';

@UseFilters(TokenErrorFilter)
@Controller('api/articles')
export class ArticlesController {
  constructor(
    private readonly articlesService: ArticlesService
  ) { }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider]
  })
  @Can.Anyone()
  @Post()
  async create(
    @CurrentUser() user: User,
    @Body() createArticleDto: CreateArticleDto
  ) {
    const article = await this.articlesService.create(createArticleDto, user)
    return new ArticleResponseDto(article)
  }

  @Get(':slug')
  @Public()
  async findOne(@Param('slug') slug: string) {
    return new ArticleResponseDto(await this.articlesService.findOne(slug))
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider]
  })
  @Can.Anyone()
  @HttpCode(204)
  @Delete(':slug')
  remove(
    @CurrentUser() user: User,
    @Param('slug') slug: string
  ) {
    return this.articlesService.remove(user, slug);
  }
}
