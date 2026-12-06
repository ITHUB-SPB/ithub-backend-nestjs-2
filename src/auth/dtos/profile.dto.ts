import { Expose, Type } from 'class-transformer'

export class ProfileResult {
    @Expose()
    username: string;

    @Expose()
    bio: string | null;

    @Expose()
    image: string | null;

    @Expose()
    following: boolean;

    constructor(data?: Pick<ProfileResult, 'username' | 'bio' | 'image'>, following = false) {
        if (data) {
            this.following = following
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

    constructor(profile: Pick<ProfileResult, 'username' | 'bio' | 'image'>, following = false) {
        this.profile = new ProfileResult(profile, following)
    }
}
