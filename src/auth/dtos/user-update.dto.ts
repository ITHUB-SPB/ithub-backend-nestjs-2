import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

class UserUpdate {
  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  image?: string;
}

export class UserUpdateRequestDto {
  @Transform(({ value }) => typeof value === 'string' ? JSON.parse(value) : value)
  @ValidateNested()
  @Type(() => UserUpdate)
  user: UserUpdate;
}
