import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Delete,
    ConflictException,
    NotFoundException,
    HttpCode
} from '@nestjs/common';

import {
    CurrentUser,
    Public,
    Authenticate,
    SessionCookieProvider,
    JwtBearerProvider
} from '@nestjs/authentication';

import { Can } from '@nestjs/authorization';
import { ApiBearerAuth } from '@nestjs/swagger';

import { ArticlesService } from './articles.service.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticleResponseDto } from './dto/article.dto.js';
import { User } from '../auth/entities/user.entity.js';

@Controller('api/articles')
export class ArticlesController {
    constructor(
        private readonly articlesService: ArticlesService
    ) {}

    @ApiBearerAuth('JWT')
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true
    })
    @Can.Anyone()
    @Post()
    async create(
        @CurrentUser() user: User,
        @Body() createArticleDto: CreateArticleDto
    ) {
        const createdArticle = await this.articlesService.create({
            ...createArticleDto,
            userEmail: user.email
        });

        if (!createdArticle) {
            throw new ConflictException();
        }

        return new ArticleResponseDto(createdArticle);
    }

    @Public()
    @Get(':slug')
    async findOne(@Param('slug') slug: string) {
        const article = await this.articlesService.findOne(slug);

        if (!article) {
            throw new NotFoundException({
                errors: {
                    article: ['not found']
                }
            });
        }

        return new ArticleResponseDto(article);
    }

    @ApiBearerAuth('JWT')
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true
    })
    @Can.Anyone()
    @HttpCode(204)
    @Delete(':slug')
    async remove(
        @CurrentUser() user: User,
        @Param('slug') slug: string
    ): Promise<void> {
        await this.articlesService.remove(user, slug);
    }
}