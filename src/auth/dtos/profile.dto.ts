import { Exclude, Expose, Type } from 'class-transformer'

export class ProfileResult {
    @Expose()
    username: string;

    @Expose()
    bio: string | null;

    @Expose()
    image: string | null;

    @Expose()
    following: boolean;

    constructor(data: Partial<ProfileResult>) {
        Object.assign(this, data)
    }
}

export class ProfileResponseDto {
    @Expose()
    @Type(() => ProfileResult)
    profile: ProfileResult;

    constructor(data: any) {
        this.profile = new ProfileResult(data);
    }
}