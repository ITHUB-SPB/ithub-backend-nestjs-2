import { Type } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsObject, IsString, IsUrl, ValidateIf, ValidateNested } from 'class-validator';

const supplied = (_: unknown, value: unknown) => value !== undefined;

export class UserUpdate {
    @ValidateIf(supplied) @IsString() @IsNotEmpty() username?: string;
    @ValidateIf(supplied) @IsEmail() email?: string;
    @ValidateIf(supplied) @IsString() @IsNotEmpty() password?: string;
    @ValidateIf(supplied) @IsString() bio?: string;
    @ValidateIf(supplied) @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) image?: string;
}
export class UserUpdateRequest {
    @IsObject() @ValidateNested() @Type(() => UserUpdate)
    user: UserUpdate;
}
export class ForgotPassword {
    @IsEmail() email: string;
}
export class ResetPassword {
    @IsString() @IsNotEmpty() token: string;
    @IsString() @IsNotEmpty() password: string;
}
