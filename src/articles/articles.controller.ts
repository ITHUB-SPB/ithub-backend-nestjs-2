import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { ArticleResponseDto } from './dto/article.dto.js';
import { applyDecorators, Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, UseFilters } from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { AuthPolicy } from '../auth/auth.policy.js';
import { User } from '../auth/entities/user.entity.js';
import { TokenErrorFilter } from '../common/token-error.filter.js';
import { ArticlesService } from './articles.service.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticleQuery, CreateComment, UpdateArticle } from './dto/social.dto.js';

const Member = () => applyDecorators(Authenticate({ verifiedEmail: true }), Can(AuthPolicy, 'signedIn'));
const Reader = () => applyDecorators(Authenticate({ optional: true }), Can.Anyone());

@UseFilters(TokenErrorFilter)
@Controller('api/articles')
export class ArticlesController {
    constructor(private readonly articles: ArticlesService) {}

    @ApiCreatedResponse({ type: ArticleResponseDto })
    @Post() @Member()
    create(@CurrentUser() user: User, @Body() dto: CreateArticleDto) {
        return this.articles.create(dto, user)
    }

    @Get() @Reader()
    list(@Query() query: ArticleQuery, @CurrentUser() viewer: User | null) {
        return this.articles.list(query, viewer)
    }

    @ApiOkResponse({ type: ArticleResponseDto })
    @Get(':slug') @Reader()
    async findOne(@Param('slug') slug: string, @CurrentUser() viewer: User | null) {
        return this.articles.single(await this.articles.findOne(slug), viewer)
    }

    @Get('feed') @Member()
    feed(@Query() query: ArticleQuery, @CurrentUser() viewer: User) {
        return this.articles.list(query, viewer, true)
    }

    @ApiOkResponse({ type: ArticleResponseDto })
    @Put(':slug') @Member()
    update(@Param('slug') slug: string, @CurrentUser() user: User, @Body() dto: UpdateArticle) {
        return this.articles.update(user, slug, dto)
    }

    @Delete(':slug') @HttpCode(204) @Member()
    remove(@CurrentUser() user: User, @Param('slug') slug: string) {
        return this.articles.remove(user, slug)
    }

    @ApiOkResponse({ type: ArticleResponseDto })
    @Post(':slug/favorite') @HttpCode(200) @Member()
    favorite(@Param('slug') slug: string, @CurrentUser() user: User) {
        return this.articles.favorite(slug, user, true)
    }

    @ApiOkResponse({ type: ArticleResponseDto })
    @Delete(':slug/favorite') @Member()
    unfavorite(@Param('slug') slug: string, @CurrentUser() user: User) {
        return this.articles.favorite(slug, user, false)
    }

    @Get(':slug/comments') @Reader()
    comments(@Param('slug') slug: string, @CurrentUser() viewer: User | null) {
        return this.articles.comments(slug, viewer)
    }

    @Post(':slug/comments') @Member()
    comment(@Param('slug') slug: string, @Body() dto: CreateComment, @CurrentUser() user: User) {
        return this.articles.comment(slug, dto.comment.body, user)
    }

    @Delete(':slug/comments/:id') @HttpCode(204) @Member()
    removeComment(@Param('slug') slug: string, @Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
        return this.articles.removeComment(slug, id, user)
    }
}
