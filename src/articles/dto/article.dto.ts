import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer'
import { ValidateNested } from 'class-validator';
import { ProfileResult } from '../../auth/dtos/profile.dto.js';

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

    @Expose() favorited: boolean;
    @Expose() favoritesCount: number;

    @Expose()
    @ValidateNested()
    @ApiProperty({ type: () => ProfileResult })
    @Type(() => ProfileResult)
    author: Readonly<ProfileResult>;
}

export class ArticleResponseDto {
    @Expose()
    @ValidateNested()
    @Type(() => ArticleResult)
    article: ArticleResult

    constructor(data: ArticleResult) {
        this.article = data
    }
}
