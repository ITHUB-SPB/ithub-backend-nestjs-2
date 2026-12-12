import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  ValidateNested,
  IsIn,
} from 'class-validator';

import { ValidationErrorMessage } from '../../common/validation.enum.js';
import type { RoleId } from '../entities/role.entity.js';

class UserCreate {
  @ApiProperty({ example: 'auth_1' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  // проверка на одно слово
  username: string;

  @ApiProperty({ example: 'password123' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  // @IsStrongPassword({ message: ValidationErrorMessage.INVALID })
  password: string;

  @ApiProperty({ example: 'auth_1@test.com' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  // @IsEmail({ message: ValidationErrorMessage.INVALID })
  email: string;

  @ApiProperty({ example: "author", default: "author" })
  @IsIn(['author', 'moderator', 'superadmin'])
  role?: RoleId;
}

export class UserCreateRequestDto {
  @ValidateNested()
  @Type(() => UserCreate)
  user: UserCreate;
}
