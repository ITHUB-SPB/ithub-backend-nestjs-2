import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class ArticleFieldsDto {
  @IsString()
  @IsNotEmpty({ message: "can't be blank" })
  title: string;

  @IsString()
  @IsNotEmpty({ message: "can't be blank" })
  description: string;

  @IsString()
  @IsNotEmpty({ message: "can't be blank" })
  body: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsString({ each: true })
  tagList?: string[];
}

export class UpdateArticleFieldsDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "can't be blank" })
  title?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "can't be blank" })
  description?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "can't be blank" })
  body?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsString({ each: true })
  tagList?: string[];
}

export class UpdateArticleDto {
  @ValidateNested()
  @Type(() => UpdateArticleFieldsDto)
  article: UpdateArticleFieldsDto;
}

export class CreateArticleDto {
  @ValidateNested()
  @Type(() => ArticleFieldsDto)
  article: ArticleFieldsDto;
}

export class ModerateArticleFieldsDto {
  @IsBoolean()
  isPublished: boolean;
}

export class ModerateArticleDto {
  @ValidateNested()
  @Type(() => ModerateArticleFieldsDto)
  article: ModerateArticleFieldsDto;
}
