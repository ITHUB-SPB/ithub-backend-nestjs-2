import { ValidateNested, IsArray } from 'class-validator'
import { Expose, Type } from 'class-transformer'

export class UserResult {
    @Expose()
    username: string;

    @Expose()
    email: string;

    @Expose()
    bio: string | null;

    @Expose()
    image: string | null;

    @Expose()
    token: string;

    constructor(data: UserResult) {
        this.username = data.username;
        this.email = data.email;
        this.bio = data.bio;
        this.image = data.image;
        this.token = data.token;
}
    }


export class UserResultForAdmin {
    @Expose()
    username: string;

    @Expose()
    email: string;

    @Expose()
    bio: string | null;

    @Expose()
    image: string | null;

    @Expose()
    password: string;

    constructor(data: UserResultForAdmin) {
        Object.assign(this, data)
    }
}

export class UserResponseDto {
    @ValidateNested()
    @Expose()
    @Type(() => UserResult)
    user: UserResult

    constructor(data: UserResult) {
        this.user = new UserResult(data)
    }
}

export class UsersResponseDto {
    @Expose()
    @ValidateNested({ each: true })
    @IsArray()
    @Type(() => UserResultForAdmin)
    users: UserResultForAdmin[]

    constructor(data: UserResultForAdmin[]) {
        this.users = data.map(entry => new UserResultForAdmin(entry))
    }
}