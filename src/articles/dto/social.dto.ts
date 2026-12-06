import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Min, ValidateIf, ValidateNested } from 'class-validator';

export class ArticleQuery {
    @IsOptional() @Type(() => Number) @IsInt() @Min(0) limit = 20;
    @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset = 0;
    @IsOptional() @IsString() tag?: string;
    @IsOptional() @IsString() author?: string;
    @IsOptional() @IsString() favorited?: string;
}
class ArticleChanges {
    @ValidateIf((_, v) => v !== undefined) @IsString() @IsNotEmpty() title?: string;
    @ValidateIf((_, v) => v !== undefined) @IsString() @IsNotEmpty() description?: string;
    @ValidateIf((_, v) => v !== undefined) @IsString() @IsNotEmpty() body?: string;
}
export class UpdateArticle {
    @IsObject() @ValidateNested() @Type(() => ArticleChanges) article: ArticleChanges;
}
class CommentBody {
    @IsString() @IsNotEmpty() body: string;
}
export class CreateComment {
    @IsObject() @ValidateNested() @Type(() => CommentBody) comment: CommentBody;
}
