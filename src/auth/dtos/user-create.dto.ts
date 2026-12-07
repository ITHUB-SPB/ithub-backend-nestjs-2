import { IsString, IsNotEmpty, IsEmail, IsDefined, ValidateNested
} from 'class-validator';

import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ValidationErrorMessage } from '../../common/validation.enum.js';

class UserCreate {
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
}

export class UserCreateRequestDto {
    @IsDefined()
    @ValidateNested()
    @Type(() => UserCreate)
    user: UserCreate;
}