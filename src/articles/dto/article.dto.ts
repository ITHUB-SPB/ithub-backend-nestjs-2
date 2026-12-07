import { Expose, Type, Transform, Exclude
} from 'class-transformer';

import { ProfileResult } from '../../auth/dtos/profile.dto.js';

@Exclude()
export class ArticleResult {
    @Expose()
    title: string;

    @Expose()
    description: string;

    @Expose()
    body: string;

    @Expose()
    tagList: string[];

    @Expose()
    slug: string;

    @Expose()
    @Transform(({ value }) => value instanceof Date
        ? value.toISOString()
        : value
    )
    createdAt: Date;

    @Expose()
    @Type(() => ProfileResult)
    author: ProfileResult;
}

@Exclude()
export class ArticleResponseDto {
    @Expose()
    @Type(() => ArticleResult)
    article: ArticleResult;

    constructor(data: ArticleResult) {
        this.article = data;
    }
}