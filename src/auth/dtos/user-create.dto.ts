import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ValidationErrorMessage } from '../../common/validation.enum.js';
import type { RoleId } from '../entities/role.entity.js';

export class UserCreate {
  @ApiProperty({ example: 'auth_1' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  username: string;

  @ApiProperty({ example: 'password123' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  password: string;

  @ApiProperty({ example: 'auth_1@test.com' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  @IsEmail({}, { message: ValidationErrorMessage.INVALID })
  email: string;

  @ApiProperty({ required: false, enum: ['author', 'moderator', 'superadmin'] })
  @IsOptional()
  @IsIn(['author', 'moderator', 'superadmin'])
  role?: RoleId;

  @IsOptional()
  @IsString()
  image?: string;
}

export class UserCreateRequestDto {
  @ValidateNested()
  @Type(() => UserCreate)
  user: UserCreate;
}
