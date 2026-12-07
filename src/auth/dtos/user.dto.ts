import { Exclude, Expose, Type } from 'class-transformer';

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
        this.users = users.map(user => new UserResult(user));
    }
}