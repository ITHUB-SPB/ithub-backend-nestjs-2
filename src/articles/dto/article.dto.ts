import { Expose, Type } from 'class-transformer';
import { ValidateNested } from 'class-validator';

export class ArticleAuthorResult {
  @Expose()
  username: string;

  @Expose()
  bio: string | null;

  @Expose()
  image: string | null;

  @Expose()
  following: boolean;
}

export class ArticleResult {
  @Expose()
  title: string;

  @Expose()
  slug: string;

  @Expose()
  description: string;

  @Expose()
  body: string;

  @Expose()
  tagList: string[];

  @Expose()
  createdAt: Date;

  @Expose()
  updatedAt: Date;

  @Expose()
  isPublished: boolean;

  @Expose()
  favorited: boolean;

  @Expose()
  favoritesCount: number;

  @Expose()
  @ValidateNested()
  @Type(() => ArticleAuthorResult)
  author: ArticleAuthorResult;
}

export class ArticleResponseDto {
  @Expose()
  @ValidateNested()
  @Type(() => ArticleResult)
  article: ArticleResult;

  constructor(data: Partial<ArticleResult>) {
    this.article = data as ArticleResult;
  }
}

export class ArticleListItemDto {
  @Expose()
  title: string;

  @Expose()
  slug: string;

  @Expose()
  description: string;

  @Expose()
  tagList: string[];

  @Expose()
  createdAt: Date;

  @Expose()
  updatedAt: Date;

  @Expose()
  favorited: boolean;

  @Expose()
  favoritesCount: number;

  @Expose()
  @ValidateNested()
  @Type(() => ArticleAuthorResult)
  author: ArticleAuthorResult;

  constructor(data: Partial<ArticleListItemDto>) {
    Object.assign(this, data);
  }
}

export class ArticlesResponseDto {
  @Expose()
  @ValidateNested({ each: true })
  @Type(() => ArticleListItemDto)
  articles: ArticleListItemDto[];

  @Expose()
  articlesCount: number;

  constructor(articles: ArticleListItemDto[], articlesCount: number) {
    this.articles = articles;
    this.articlesCount = articlesCount;
  }
}
