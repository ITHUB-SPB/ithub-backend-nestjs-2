import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsString,
  IsNotEmpty,
  ValidateNested,
  IsIn,
  MinLength,
  IsOptional,
} from 'class-validator';

import { ValidationErrorMessage } from '../../common/validation.enum.js';
import type { RoleId } from '../entities/role.entity.js';

class UserCreate {
  @ApiProperty({ example: 'auth_1' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  username: string;

  @ApiProperty({ example: 'password123' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  @MinLength(6, { message: ValidationErrorMessage.INVALID })
  password: string;

  @ApiProperty({ example: 'auth_1@test.com' })
  @IsEmail({}, { message: ValidationErrorMessage.INVALID })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  email: string;

  @ApiProperty({ example: 'author', default: 'author', required: false })
  @IsOptional()
  @IsIn(['author', 'moderator', 'superadmin'])
  role?: RoleId;

  @ApiProperty({ example: 'https://example.com/avatar.png', required: false })
  @IsOptional()
  @IsString({ message: ValidationErrorMessage.INVALID })
  image?: string;
}

export class UserCreateRequestDto {
  @ValidateNested()
  @Type(() => UserCreate)
  user: UserCreate;
}