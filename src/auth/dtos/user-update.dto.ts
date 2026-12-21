import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ValidateNested,
  IsOptional,
  IsEmail,
  IsString,
} from 'class-validator';

import { ValidationErrorMessage } from '../../common/validation.enum.js';

class UserUpdate {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsEmail({}, { message: ValidationErrorMessage.INVALID })
  email?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString({ message: ValidationErrorMessage.INVALID })
  username?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString({ message: ValidationErrorMessage.INVALID })
  password?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString({ message: ValidationErrorMessage.INVALID })
  image?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString({ message: ValidationErrorMessage.INVALID })
  bio?: string;
}

export class UserUpdateRequestDto {
  @ValidateNested()
  @Type(() => UserUpdate)
  user: UserUpdate;
}