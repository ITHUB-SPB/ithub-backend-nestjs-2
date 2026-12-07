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
} from "@nestjs/common";
import {
  Authenticate,
  CurrentUser,
  JwtBearerProvider,
  Public,
  SessionCookieProvider,
} from "@nestjs/authentication";
import { ApiBearerAuth } from "@nestjs/swagger";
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
  constructor(private readonly articlesService: ArticlesService) {}

  @Get(":slug")
  @Public()
  async findOne(@Param("slug") slug: string) {
    return this.toResponse(await this.articlesService.findOne(slug));
  }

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
    const article = await this.articlesService.create({
      ...dto,
      userEmail: user.email,
    });

    if (!article) {
      throw new Error("Authenticated user was not found");
    }

    return this.toResponse(article);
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
    return this.toResponse(await this.articlesService.update(user, slug, dto));
  }

  @ApiBearerAuth("JWT")
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
  })
  @Can.Anyone()
  @Delete(":slug")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: User, @Param("slug") slug: string) {
    await this.articlesService.remove(user, slug);
  }

  private toResponse(article: Awaited<ReturnType<ArticlesService["findOne"]>>) {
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
}
