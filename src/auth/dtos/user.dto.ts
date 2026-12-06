import { Expose, Type } from 'class-transformer';
import { IsEmail, IsOptional, IsString, ValidateNested } from 'class-validator';

export class UserResult {
  @Expose() username: string;
  @Expose() email: string;
  @Expose() bio: string | null;
  @Expose() image: string | null;
  @Expose() token?: string;
  @Expose() refreshToken?: string;
  @Expose() expiresIn?: number;
  @Expose() verificationUrl?: string;

  constructor(data: Partial<UserResult>) { Object.assign(this, data); }
}

export class UserResponseDto {
  @Expose()
  @ValidateNested()
  @Type(() => UserResult)
  user: UserResult;

  constructor(data: Partial<UserResult>) { this.user = new UserResult(data); }
}

export class UserUpdate {
  @IsOptional() @IsEmail({}, { message: 'is invalid' }) email?: string;
  @IsOptional() @IsString() username?: string;
  @IsOptional() @IsString() password?: string;
  @IsOptional() @IsString() bio?: string;
  @IsOptional() @IsString() image?: string;
}

export class UserUpdateRequestDto {
  @ValidateNested()
  @Type(() => UserUpdate)
  user: UserUpdate;
}

export class UserAdminResult extends UserResult {
  @Expose() role?: string;
}

export class UsersResponseDto {
  @Expose()
  @ValidateNested({ each: true })
  @Type(() => UserAdminResult)
  users: UserAdminResult[];

  constructor(users: UserAdminResult[]) { this.users = users.map((user) => new UserAdminResult(user)); }
}
