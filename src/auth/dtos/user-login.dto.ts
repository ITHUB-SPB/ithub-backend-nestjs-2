import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsString,
  IsNotEmpty,
  ValidateNested,
} from 'class-validator';

import { ValidationErrorMessage } from '../../common/validation.enum.js';

class UserLogin {
  @ApiProperty({ example: 'password123' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  password: string;

  @ApiProperty({ example: 'auth_1@test.com' })
  @IsEmail({}, { message: ValidationErrorMessage.INVALID })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  email: string;
}

export class UserLoginRequestDto {
  @ValidateNested()
  @Type(() => UserLogin)
  user: UserLogin;
}