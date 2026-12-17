import {
    Authenticate,
    CurrentUser,
    JwtBearerProvider,
    Public,
    SessionCookieProvider,
} from "@nestjs/authentication";
import { Can } from "@nestjs/authorization";
import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Post,
    Put,
    Query,
    Patch,
    NotFoundException,
    UnauthorizedException,
} from "@nestjs/common";
import { ApiBearerAuth } from "@nestjs/swagger";

import { User } from "../auth/entities/user.entity.js";
import { ArticlesService } from "./articles.service.js";
import {
    ArticleListItemDto,
    ArticleResponseDto,
    ArticlesResponseDto,
} from "./dto/article.dto.js";
import {
    CreateArticleDto,
    UpdateArticleDto,
    ModerateArticleDto,
} from "./dto/create-article.dto.js";

@Controller("api/articles")
export class ArticlesController {
    constructor(private readonly articlesService: ArticlesService) {}

    @Get()
    @Public()
    async findAll(
        @Query("tag") tag?: string,
        @Query("author") author?: string,
        @Query("limit") limit?: string,
        @Query("offset") offset?: string,
    ) {
        const result = await this.articlesService.findAll({
            tag,
            author,
            limit,
            offset,
        });

        return new ArticlesResponseDto(
            result.articles.map((article) => this.toListResponse(article)),
            result.articlesCount,
        );
    }
    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
    })
    @Can.Anyone()
    @Get("feed")
    async findFeed(
        @CurrentUser() user: User,
        @Query("limit") limit?: string,
        @Query("offset") offset?: string,
    ) {
        const result = await this.articlesService.findFeed(user, {
            limit,
            offset,
        });

        return new ArticlesResponseDto(
            result.articles.map((article) =>
                this.toListResponse(article, true),
            ),
            result.articlesCount,
        );
    }
    @Get(":slug")
    @Public()
    async findOne(@Param("slug") slug: string) {
        const article = await this.articlesService.findOne(slug);

        if (!article || !article.isPublished) {
            throw new NotFoundException({
                errors: {
                    article: ["not found"],
                },
            });
        }

        return this.toResponse(article);
    }
    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
    })
    @Can.Anyone()
    @Get(":slug/moderation")
    async findOneForModeration(
        @CurrentUser() user: User,
        @Param("slug") slug: string,
    ) {
        const article = await this.articlesService.findOneForModeration(
            user,
            slug,
        );

        if (!article) {
            throw new NotFoundException({
                statusCode: 404,
                message: "Article not found",
            });
        }

        return this.toResponse(article);
    }

    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
    })
    @Can.Anyone()
    @Post()
    async create(@CurrentUser() user: User, @Body() dto: CreateArticleDto) {
        const createdArticle = await this.articlesService.create({
            ...dto,
            userEmail: user.email,
        });

        if (!createdArticle) {
            throw new UnauthorizedException({
                statusCode: 401,
                message: "Authenticated user was not found",
            });
        }

        return new ArticleResponseDto({
            ...createdArticle,
            author: {
                ...createdArticle.author,
                following: false,
            },
            favorited: false,
            favoritesCount: 0,
        });
    }

    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
    })
    @Can.Anyone()
    @Put(":slug")
    async update(
        @CurrentUser() user: User,
        @Param("slug") slug: string,
        @Body() dto: UpdateArticleDto,
    ) {
        const article = await this.articlesService.findOne(slug);

        if (!article) {
            throw new NotFoundException({
                statusCode: 404,
                message: "Article not found",
            });
        }

        const result = await this.articlesService.update(user, article, dto);

        return this.toResponse(result);
    }

    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
    })
    @Can.Anyone()
    @Patch(":slug/moderation")
    async moderate(
        @CurrentUser() user: User,
        @Param("slug") slug: string,
        @Body() dto: ModerateArticleDto,
    ) {
        const article = await this.articlesService.findOne(slug);

        if (!article) {
            throw new NotFoundException({
                statusCode: 404,
                message: "Article not found",
            });
        }

        const result = await this.articlesService.moderate(
            user,
            article,
            dto.article.isPublished,
        );

        return this.toResponse(result);
    }

    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
    })
    @Can.Anyone()
    @Delete(":slug")
    @HttpCode(HttpStatus.NO_CONTENT)
    async remove(@CurrentUser() user: User, @Param("slug") slug: string) {
        const articleToRemove = await this.articlesService.findOne(slug);

        if (!articleToRemove) {
            throw new NotFoundException({
                statusCode: 404,
                message: "Article not found",
            });
        }

        await this.articlesService.remove(user, slug);
    }

    private toResponse(
        article: NonNullable<Awaited<ReturnType<ArticlesService["findOne"]>>>,
    ) {
        return new ArticleResponseDto({
            title: article.title,
            slug: article.slug,
            description: article.description,
            body: article.body,
            tagList: article.tagList ?? [],
            createdAt: article.createdAt,
            updatedAt: article.updatedAt,
            isPublished: article.isPublished,
            favorited: false,
            favoritesCount: 0,
            author: {
                username: article.author.username,
                bio: article.author.bio,
                image: article.author.image,
                following: false,
            },
        });
    }

    private toListResponse(
        article: NonNullable<Awaited<ReturnType<ArticlesService["findOne"]>>>,
        following = false,
    ) {
        return new ArticleListItemDto({
            title: article.title,
            slug: article.slug,
            description: article.description,
            tagList: article.tagList ?? [],
            createdAt: article.createdAt,
            updatedAt: article.updatedAt,
            favorited: false,
            favoritesCount: 0,
            author: {
                username: article.author.username,
                bio: article.author.bio,
                image: article.author.image,
                following,
            },
        });
    }
}
