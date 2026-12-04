import { Expose, Type } from 'class-transformer'

export class ProfileResult {
    @Expose()
    username: string;

    @Expose()
    bio: string | null;

    @Expose()
    image: string | null;

    constructor(data?: ProfileResult) {
        if (data) {
            this.username = data.username
            this.bio = data.bio ?? null
            this.image = data.image === 'default-avatar.png' ? null : data.image ?? null
        }
    }
}

export class ProfileResponseDto {
    @Expose()
    @Type(() => ProfileResult)
    profile: ProfileResult;

    constructor(profile: ProfileResult) {
        this.profile = new ProfileResult(profile)
    }
}
