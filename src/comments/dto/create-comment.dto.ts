import { Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  ValidateNested,
} from 'class-validator';

class CreateComment {
  @IsString({ message: 'Обязательное поле' })
  @IsNotEmpty({ message: 'комментарий не может быть пустым' })
  body: string;
}

export class CreateCommentDto {
  @ValidateNested()
  @Type(() => CreateComment)
  comment: CreateComment;
}
