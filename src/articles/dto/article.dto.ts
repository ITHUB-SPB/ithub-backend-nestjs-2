import { Expose, Type } from "class-transformer";
import { ValidateNested } from "class-validator";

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

  constructor(data: any, currentUserEmail?: string) {
      // Вычисляем favoritesCount на основе массива favoritedBy из сущности
      const favoritesCount = data.favoritedBy ? data.favoritedBy.length : 0;
      
      // Вычисляем favorited: есть ли email текущего юзера в списке лайкнувших
      const favorited = currentUserEmail && data.favoritedBy
          ? data.favoritedBy.some((user: any) => user.email === currentUserEmail)
          : false;

      // Собираем объект для ArticleResult
      this.article = {
          ...data,
          favoritesCount,
          favorited
      };
  }
}
