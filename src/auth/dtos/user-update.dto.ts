import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

import { ValidationErrorMessage } from '../../common/validation.enum.js';

class UserUpdateFields {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  username?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  @IsEmail({}, { message: ValidationErrorMessage.INVALID })
  email?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  password?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  image?: string | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  bio?: string | null;
}

export class UserUpdateRequestDto {
  @ValidateNested()
  @Type(() => UserUpdateFields)
  user: UserUpdateFields;
}