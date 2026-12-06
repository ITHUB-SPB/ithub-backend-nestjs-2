import { IsString, IsObject, IsNotEmpty, IsEmail, IsOptional, ValidateNested, IsUrl } from 'class-validator'
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

import { ValidationErrorMessage } from '../../common/validation.enum.js';

class UserCreate {
    @ApiProperty({ example: "auth_1" })
    @IsString({ message: ValidationErrorMessage.REQUIRED })
    @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
    // проверка на одно слово
    username: string;

    @ApiProperty({ example: "password123" })
    @IsString({ message: ValidationErrorMessage.REQUIRED })
    @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
    // @IsStrongPassword({ message: ValidationErrorMessage.INVALID })
    password: string;

    @ApiProperty({ example: "auth_1@test.com" })
    @IsString({ message: ValidationErrorMessage.REQUIRED })
    @IsNotEmpty({ message: ValidationErrorMessage.REQUIRED })
    @IsEmail({}, { message: ValidationErrorMessage.INVALID })
    email: string;

    @IsOptional()
    @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
    image?: string;
}

export class UserCreateRequestDto {
    @IsObject()
    @ValidateNested()
    @Type(() => UserCreate)
    user: UserCreate
}
