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
  NotFoundException,
  ForbiddenException,
  ConflictException,
  HttpException
} from "@nestjs/common";
import {
  Authenticate,
  CurrentUser,
  JwtBearerProvider,
  Public,
  SessionCookieProvider,
} from "@nestjs/authentication";
import { ApiBearerAuth, ApiSecurity } from "@nestjs/swagger";
import { Can } from "@nestjs/authorization";

import { User } from "../auth/entities/user.entity.js";
import { ArticleResponseDto } from "./dto/article.dto.js";
import {
  CreateArticleDto,
  UpdateArticleDto,
} from "./dto/create-article.dto.js";
import { ArticlesService } from "./articles.service.js";

@Controller("api/articles")
export class ArticlesController {
  constructor(private readonly articlesService: ArticlesService) { }

  @ApiBearerAuth("JWT")
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
  })
  @Can.Anyone()
  @Post()
  async create(
    @CurrentUser() user: User,
    @Body() dto: CreateArticleDto,
  ) {
    const createdArticle = await this.articlesService.create({
      ...dto,
      userEmail: user.email,
    });

    if (!createdArticle) {
      throw new Error("Authenticated user was not found");
    }

    // return this.toResponse(article);

    return new ArticleResponseDto({
      ...createdArticle,
      author: { ...createdArticle.author }
    }, user.email); // Передаем email текущего пользователя
  }


  @Get(':slug')
  @Public()
  async findOne(@Param('slug') slug: string) {
    const article = await this.articlesService.findOne(slug);
    
    if (!article) {
      throw new NotFoundException('Article not found');
    }
    
    // Передаем undefined, так как это публичный роут
    return new ArticleResponseDto(article, undefined); 
  }

  @ApiBearerAuth('JWT')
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
      throw new NotFoundException({ errors: { article: ["not found"] } });
    }

    const result = await this.articlesService.update(user, article, dto)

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
    const articleToRemove = this.articlesService.findOne(slug)

    if (!articleToRemove) {
      throw new NotFoundException({ errors: { article: ["not found"] } });
    }

    const result = await this.articlesService.remove(user, slug);

    if (result === null) {
      throw new ForbiddenException()
    }
  }

  private toResponse(article: NonNullable<Awaited<ReturnType<ArticlesService["findOne"]>>>) {
    return new ArticleResponseDto({
      title: article.title,
      slug: article.slug,
      description: article.description,
      body: article.body,
      tagList: article.tagList ?? [],
      createdAt: article.createdAt,
      updatedAt: article.updatedAt,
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

  // НОВЫЙ ЭНДПОИНТ: Добавить в избранное
  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true
  })
  @Can.Anyone()
  @Post(':slug/favorite')
  async favorite(
    @CurrentUser() user: User,
    @Param('slug') slug: string
  ) {
    const article = await this.articlesService.favorite(user, slug);
    // Передаем email текущего пользователя
    return new ArticleResponseDto(article, user.email);
  }

  // НОВЫЙ ЭНДПОИНТ: Удалить из избранного
  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true
  })
  @Can.Anyone()
  @Delete(':slug/favorite')
  async unfavorite(
    @CurrentUser() user: User,
    @Param('slug') slug: string
  ) {
    const article = await this.articlesService.unfavorite(user, slug);
    // Передаем email текущего пользователя
    return new ArticleResponseDto(article, user.email);
  }
}