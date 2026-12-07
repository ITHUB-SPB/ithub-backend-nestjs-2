import {
  Body,
  Controller,
  Get,
  Headers,
  HttpException,
  Post,
  BadRequestException,
  InternalServerErrorException,
  UnauthorizedException,
  HttpCode,
  SerializeOptions,
  Query,
  UseInterceptors,
  UploadedFile,
  Param,
  Req,
  Res,
  Put,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiBearerAuth } from "@nestjs/swagger";
import {
  SignInService,
  Public,
  EmailVerificationService,
  PasswordResetService,
  TokenService,
  type SessionRecord,
  type JwtClaims,
  Authenticate,
  CurrentSession,
  CurrentUser,
  SessionCookieProvider,
  JwtBearerProvider,
} from "@nestjs/authentication";
import { Can } from "@nestjs/authorization";

import { AuthService } from "./auth.service.js";
import { AuthPolicy } from "./auth.policy.js";
import { ValidationErrorMessage } from "../common/validation.enum.js";
import { UserResponseDto, UsersResponseDto } from "./dtos/user.dto.js";
import {
  UserCreateRequestDto,
  UserUpdateRequestDto,
} from "./dtos/user-create.dto.js";
import {
  UserLoginRequestDto,
  PasswordResetRequestDto,
  PasswordResetConfirmDto,
} from "./dtos/user-login.dto.js";
import AuthToken from "../common/auth-token.decorator.js";
import { User } from "./entities/user.entity.js";
import { FileInterceptor } from "@nestjs/platform-express";
import { uploadToDisk, type StoredUpload } from "@nestjs/storage";

import { Storage, serveFile } from "@nestjs/storage";
import type { Request, Response } from "express";

@Controller("api")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly passwordResetService: PasswordResetService,
    private readonly jwtTokenService: TokenService,
    private readonly storage: Storage,
  ) {}

  @ApiBearerAuth("JWT")
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @SerializeOptions({ type: UsersResponseDto })
  @Can(AuthPolicy, "viewAll")
  @Get("/users")
  async users(): Promise<UsersResponseDto> {
    const users = await this.authService.getUsers();
    return new UsersResponseDto(users);
  }

  @UseInterceptors(
    FileInterceptor("avatar", {
      storage: uploadToDisk({
        disk: "avatars",
        contentTypes: ["image/jpeg", "image/png", "image/webp"],
      }),
      limits: { fileSize: 5_000_000 },
    }),
  )
  @Public()
  @Post("/users")
  @SerializeOptions({ type: UserResponseDto })
  async register(
    @Body() userCreateDto: UserCreateRequestDto,
    @UploadedFile() avatar?: StoredUpload,
  ): Promise<UserResponseDto> {
    const user = await this.authService.getUserByEmail(
      userCreateDto.user.email,
    );

    if (user) {
      throw new HttpException(
        { errors: { email: ["has already been taken"] } },
        409,
      );
    }

    const existingUsername = await this.authService.getUserByUsername(
      userCreateDto.user.username,
    );

    if (existingUsername) {
      throw new HttpException(
        { errors: { username: ["has already been taken"] } },
        409,
      );
    }

    try {
      if (avatar) {
        userCreateDto.user.image = this.storage.disk("avatars").url(avatar.key);
      }

      const createdUser = await this.authService.register(userCreateDto);
      await this.signInService.signIn(createdUser.email, {
        method: "password",
      });
      await this.emailVerificationService.send(createdUser);

      const { accessToken } = await this.jwtTokenService.issue(createdUser.id, {
        method: "password",
        claims: { amr: ["pwd"] },
      });

      return new UserResponseDto({ ...createdUser, token: accessToken });
    } catch (error) {
      // подумать, может быть стоит разделить по типам ошибок
      console.error(error);
      throw new InternalServerErrorException();
    }
  }

  @Public()
  @HttpCode(200)
  @Get("/users/verify")
  async verify(@Query("token") token: string) {
    const verified = await this.emailVerificationService.verify(token);

    if (!verified) {
      throw new UnauthorizedException("Invalid or expired link");
    }

    return { email: verified.email, emailVerified: true };
  }

  @Public()
  @HttpCode(200)
  @Post("/users/login")
  async login(
    @Body() userLoginDto: UserLoginRequestDto,
  ): Promise<UserResponseDto> {
    const user = await this.authService.getUserByEmail(userLoginDto.user.email);

    if (!user) {
      throw new UnauthorizedException();
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException();
    }

    const isPasswordCorrect = await this.authService.verifyPassword(
      userLoginDto.user.password,
      user.password,
    );

    if (!isPasswordCorrect) {
      throw new UnauthorizedException();
    }

    await this.signInService.signIn(user.email, { method: "password" });

    // подумать, всегда ли требуется возвращать access-токены
    const { accessToken } = await this.jwtTokenService.issue(user.id, {
      method: "password",
      claims: { amr: ["pwd"] },
    });

    return new UserResponseDto({ ...user, token: accessToken });
  }

  @ApiBearerAuth("JWT")
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Get("/user")
  async me(@CurrentUser() user: User): Promise<UserResponseDto> {
    const { accessToken } = await this.jwtTokenService.issue(user.id, {
      method: "password",
      claims: { amr: ["pwd"] },
    });

    return new UserResponseDto({
      ...user,
      token: accessToken,
    });
  }

  @Public()
  @Post("/users/token")
  @HttpCode(200)
  async issue(@Body() userLoginDto: UserLoginRequestDto) {
    const user = await this.authService.getUserByEmail(userLoginDto.user.email);

    if (!user) {
      throw new UnauthorizedException();
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException();
    }

    const isPasswordCorrect = this.authService.verifyPassword(
      userLoginDto.user.password,
      user.password,
    );

    if (!isPasswordCorrect) {
      throw new UnauthorizedException();
    }

    return this.jwtTokenService.issue(user.id, {
      method: "password",
      claims: { amr: ["pwd"] },
    });
  }

  @ApiBearerAuth("JWT")
  @Public()
  @Post("/users/token/refresh")
  @HttpCode(200)
  refresh(@Body("refreshToken") refreshToken: string) {
    return this.jwtTokenService.refresh(refreshToken);
  }

  @Public()
  @Post("/users/password/forgot")
  @HttpCode(200)
  requestPasswordReset(@Body() dto: PasswordResetRequestDto) {
    this.passwordResetService.request(dto.email);

    return { message: "If the email exists, a reset link will be sent" };
  }

  @Public()
  @Post("/users/password/reset")
  @HttpCode(200)
  async resetPassword(@Body() dto: PasswordResetConfirmDto) {
    const result = await this.passwordResetService.reset(
      dto.token,
      dto.password,
    );

    if (!result) {
      throw new BadRequestException("Invalid or expired reset token");
    }

    return { message: "Password reset successfully" };
  }

  @Public()
  @Get("/avatars/:key")
  getAvatar(
    @Param("key") key: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return serveFile(this.storage.disk("avatars"), key, {
      req,
      res,
      disposition: "inline",
    });
  }

  @ApiBearerAuth("JWT")
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Put("/user")
  @SerializeOptions({ type: UserResponseDto })
  @UseInterceptors(
    FileInterceptor("avatar", {
      storage: uploadToDisk({
        disk: "avatars",
        contentTypes: ["image/jpeg", "image/png", "image/webp"],
      }),
      limits: { fileSize: 5_000_000 },
    }),
  )
  async updateUser(
    @CurrentUser() user: User,
    @Body() dto: UserUpdateRequestDto,
    @UploadedFile() avatar?: StoredUpload,
  ): Promise<UserResponseDto> {
    if (avatar) {
      dto.user.image = this.storage.disk("avatars").url(avatar.key);
    }

    const updatedUser = await this.authService.updateUser(user.id, dto);

    const { accessToken } = await this.jwtTokenService.issue(updatedUser.id, {
      method: "password",
      claims: { amr: ["pwd"] },
    });

    return new UserResponseDto({
      ...updatedUser,
      token: accessToken,
    });
  }
}
