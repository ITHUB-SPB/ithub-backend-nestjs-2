import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, ValidateNested } from 'class-validator';

import { ValidationErrorMessage } from '../../common/validation.enum.js';

class ForgotPasswordFields {
  @ApiProperty({ example: 'jake@jake.jake' })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  @IsEmail({}, { message: ValidationErrorMessage.INVALID })
  email: string;
}

export class ForgotPasswordRequestDto {
  @ValidateNested()
  @Type(() => ForgotPasswordFields)
  user: ForgotPasswordFields;
}

class ResetPasswordFields {
  @ApiProperty()
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  token: string;

  @ApiProperty()
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
  password: string;
}

export class ResetPasswordRequestDto {
  @ValidateNested()
  @Type(() => ResetPasswordFields)
  user: ResetPasswordFields;
}