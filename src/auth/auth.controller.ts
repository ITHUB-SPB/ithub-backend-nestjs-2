import {
  Body,
  Controller,
  Get,
  Headers,
  HttpException,
  Post,
  InternalServerErrorException,
  UnauthorizedException,
  HttpCode,
  SerializeOptions,
  Query,
  ConflictException,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiBearerAuth } from "@nestjs/swagger";
import {
  SignInService,
  Public,
  Authenticate,
  CurrentSession,
  CurrentUser,
  SessionCookieProvider,
  JwtBearerProvider,
} from "@nestjs/authentication";
import {
  EmailVerificationService,
  TokenService,
  type SessionRecord,
  type JwtClaims,
} from "@nestjs/authentication";

import { AuthService } from "./auth.service.js";
import { ValidationErrorMessage } from "../common/validation.enum.js";
import { UserResponseDto, UserResult } from "./dtos/user.dto.js";
import { UserCreateRequestDto } from "./dtos/user-create.dto.js";
import { UserLoginRequestDto } from "./dtos/user-login.dto.js";
import AuthToken from "../common/auth-token.decorator.js";
import { User } from "./entities/user.entity.js";
import { Can } from "@nestjs/authorization";

@Controller("api")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly jwtTokenService: TokenService,
  ) {}

  @Public()
  @Post("/users")
  @SerializeOptions({ type: UserResponseDto })
  async register(
    @Body() userCreateDto: UserCreateRequestDto,
  ): Promise<UserResponseDto> {
    const user = await this.authService.getUserByEmail(
      userCreateDto.user.email,
    );

    if (user) {
      throw new ConflictException({
        errors: { email: ["has already been taken"] },
      });
    }

    const existingByUsername = await this.authService.getUserByUsername(
      userCreateDto.user.username,
    );

    if (existingByUsername) {
      throw new ConflictException({
        errors: { username: ["has already been taken"] },
      });
    }

    try {
      const createdUser = await this.authService.register(userCreateDto);
      await this.signInService.signIn(createdUser.email, {
        method: "password",
      });
      await this.emailVerificationService.send(createdUser);

      const { accessToken, refreshToken } = await this.jwtTokenService.issue(
        createdUser.id,
        {
          method: "password",
          claims: { amr: ["pwd"] },
        },
      );

      return new UserResponseDto({
        ...createdUser,
        token: accessToken,
        refreshToken,
      } as UserResult);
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
      throw new UnauthorizedException({
        errors: { credentials: ["invalid"] },
      });
    }

    // подумать, для чего может понадобиться {session}
    const { session } = await this.signInService.signIn(user.email, {
      method: "password",
    });

    const { accessToken, refreshToken } = await this.jwtTokenService.issue(
      user.id,
      {
        method: "password",
        claims: { amr: ["pwd"] },
      },
    );

    return new UserResponseDto({
      ...user,
      token: accessToken,
      refreshToken,
    } as UserResult);
  }

  @ApiBearerAuth("JWT")
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Get("/user")
  async me(
    @CurrentSession() session: SessionRecord | JwtClaims,
    @CurrentUser() user: User, // TODO: не требовать одновременной подачи хедера и кук
  ): Promise<UserResponseDto> {
    // решить проблему устаревания данных пэйлоада
    // например, при обновлении биографии пользователя
    // в действующем токене будет устаревшая информация

    console.log(session);

    return new UserResponseDto({
      ...user,
      token: "test",
      // token: authorizationToken.match(/^(Token|Bearer) (.+)$/)!.at(2)!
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

    const isPasswordCorrect = await this.authService.verifyPassword(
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

  @Public()
  @Post("/users/token/refresh")
  @HttpCode(200)
  refresh(@Body("refreshToken") refreshToken: string) {
    return this.jwtTokenService.refresh(refreshToken);
  }
}
