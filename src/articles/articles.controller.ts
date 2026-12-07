import { Controller, Get, Post, Body, Param, Delete, ConflictException, NotFoundException, ForbiddenException, UnauthorizedException, HttpCode
} from '@nestjs/common';

import { ApiBearerAuth } from '@nestjs/swagger';
import AuthToken from '../common/auth-token.decorator.js';
import { ArticlesService } from './articles.service.js';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticleResponseDto } from './dto/article.dto.js';
import { AuthService } from '../auth/auth.service.js';

@Controller('api/articles')
export class ArticlesController {
    constructor(
        private readonly articlesService: ArticlesService,
        private readonly authService: AuthService
    ) {}

    @ApiBearerAuth('JWT')
    @Post()
    async create(
        @AuthToken() authorizationToken: string,
        @Body() createArticleDto: CreateArticleDto
    ) {
        const user = await this.authService.getUserByToken(
            authorizationToken
        );

        if (!user) {
            throw new UnauthorizedException();
        }

        const createdArticle = await this.articlesService.create({
            ...createArticleDto,
            userEmail: user.email
        });

        if (!createdArticle) {
            throw new ConflictException();
        }

        return new ArticleResponseDto(createdArticle);
    }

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
    @HttpCode(204)
    @Delete(':slug')
    async remove(
        @Param('slug') slug: string,
        @AuthToken() authorizationToken: string
    ): Promise<void> {
        const user = await this.authService.getUserByToken(
            authorizationToken
        );

        if (!user) {
            throw new UnauthorizedException();
        }

        const article = await this.articlesService.findOne(slug);

        if (!article) {
            throw new NotFoundException({
                errors: {
                    article: ['not found']
                }
            });
        }

        if (article.author.id !== user.id) {
            throw new ForbiddenException({
                errors: {
                    article: ['forbidden']
                }
            });
        }

        await this.articlesService.remove(user, slug);
    }
}