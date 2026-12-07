import { Exclude, Expose, Type } from "class-transformer";
import {
    IsOptional,
    IsString,
    IsEmail,
    IsNotEmpty,
    IsDefined,
    ValidateNested,
} from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

@Exclude()
export class UserResult {
    @Expose()
    username: string;

    @Expose()
    email: string;

    @Expose()
    bio: string;

    @Expose()
    image: string;

    @Expose()
    token: string;

    constructor(data: Partial<UserResult>) {
        Object.assign(this, data);
    }
}

@Exclude()
export class UserResponseDto {
    @Expose()
    @Type(() => UserResult)
    user: UserResult;

    constructor(data: Partial<UserResult>) {
        this.user = new UserResult(data);
    }
}

@Exclude()
export class UsersResponseDto {
    @Expose()
    @Type(() => UserResult)
    users: UserResult[];

    constructor(users: Partial<UserResult>[]) {
        this.users = users.map((user) => new UserResult(user));
    }
}

export class UserUpdate {
    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    username?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsEmail()
    email?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    password?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    bio?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    image?: string;
}

export class UserUpdateRequestDto {
    @IsDefined()
    @ValidateNested()
    @Type(() => UserUpdate)
    user: UserUpdate;
}
