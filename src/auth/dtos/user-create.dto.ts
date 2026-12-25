import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  ValidateNested,
  IsIn,
  IsEmail,
  IsOptional,
} from 'class-validator';

import { ValidationErrorMessage } from '../../common/validation.enum.js';
import type { RoleId } from '../entities/role.entity.js';

class UserCreate {
  @ApiProperty({ example: 'auth_1' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  // РїСЂРѕРІРµСЂРєР° РЅР° РѕРґРЅРѕ СЃР»РѕРІРѕ
  username: string;

  @ApiProperty({ example: 'password123' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  // @IsStrongPassword({ message: ValidationErrorMessage.INVALID })
  password: string;

  @ApiProperty({ example: 'auth_1@test.com' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  @IsEmail({}, { message: ValidationErrorMessage.INVALID })
  email: string;

  @IsOptional()
  @IsString()
  image?: string;

  @ApiProperty({ example: 'author', default: 'author' })
  @IsIn(['author', 'moderator', 'superadmin'])
  role?: RoleId;
}

export class UserCreateRequestDto {
  @Transform(({ value }) => typeof value === 'string' ? JSON.parse(value) : value)
  @ValidateNested()
  @Type(() => UserCreate)
  user: UserCreate;
}
