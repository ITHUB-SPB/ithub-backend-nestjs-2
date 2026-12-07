import {
  IsString,
  IsStrongPassword,
  IsNotEmpty,
  IsEmail,
  IsOptional,
  ValidateNested,
  IsIn,
  MinLength,
  ValidateIf,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";

import type { RoleId } from "../entities/role.entity.js";
import { ValidationErrorMessage } from "../../common/validation.enum.js";

class UserCreate {
  @ApiProperty({ example: "auth_1" })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: "$property.can't be blank" })
  // проверка на одно слово
  username: string;

  @ApiProperty({ example: "password123" })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: "$property.can't be blank" })
  // @IsStrongPassword({ message: ValidationErrorMessage.INVALID })
  password: string;

  @ApiProperty({ example: "auth_1@test.com" })
  @IsString({ message: ValidationErrorMessage.REQUIRED })
  @IsNotEmpty({ message: "$property.can't be blank" })
  @IsEmail({}, { message: "$property.is invalid" })
  email: string;

  @ApiProperty({ example: "author", required: false })
  @IsOptional()
  @IsIn(["author", "moderator", "superadmin"])
  role?: RoleId;

  @ApiProperty({
    example: "https://example.com/avatar.png",
    required: false,
  })
  @IsOptional()
  @IsString()
  image?: string;
}

export class UserCreateRequestDto {
  @ValidateNested()
  @Type(() => UserCreate)
  user: UserCreate;
}

class UserUpdate {
  @ApiProperty({ required: false })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty({ message: "$property.can't be blank" })
  username?: string;

  @ApiProperty({ required: false })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty({ message: "$property.can't be blank" })
  @IsEmail({}, { message: "$property.is invalid" })
  email?: string;

  @ApiProperty({ required: false })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty({ message: "$property.can't be blank" })
  @MinLength(8, { message: "$property.is invalid" })
  password?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  bio?: string | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  image?: string | null;
}

export class UserUpdateRequestDto {
  @ValidateNested()
  @Type(() => UserUpdate)
  user: UserUpdate;
}
