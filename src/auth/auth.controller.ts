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
  Param,
  Patch,
  ParseIntPipe,
  ForbiddenException,
  ParseUUIDPipe,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiBearerAuth } from "@nestjs/swagger";
import {
  SignInService,
  Public,
  EmailVerificationService,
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
import { UserCreateRequestDto } from "./dtos/user-create.dto.js";
import { UserLoginRequestDto } from "./dtos/user-login.dto.js";
import AuthToken from "../common/auth-token.decorator.js";
import { User } from "./entities/user.entity.js";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

@Controller("api")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly jwtTokenService: TokenService,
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
      throw new HttpException(ValidationErrorMessage.CONFLICT, 422);
    }

    @Public()
    @Post('/users')
    @SerializeOptions({ type: UserResponseDto })
    async register(@Body() userCreateDto: UserCreateRequestDto): Promise<UserResponseDto> {
        const user = await this.authService.getUserByEmail(userCreateDto.user.email)

        if (user) {
            throw new HttpException(ValidationErrorMessage.CONFLICT, 422)
        }

        try {
            const createdUser = await this.authService.register(userCreateDto)
            await this.signInService.signIn(createdUser.email, { method: 'password' })

            const { accessToken } = await this.jwtTokenService.issue(createdUser.id, {
                method: 'password',
                claims: { amr: ['pwd'] },
            })

            return new UserResponseDto({ ...createdUser, token: accessToken })
        } catch (error) {
            // подумать, может быть стоит разделить по типам ошибок
            console.error(error)
            throw new InternalServerErrorException()
        }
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

    if (user.is_banned) {
      throw new ForbiddenException("забанен");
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

  @ApiBearerAuth("JWT")
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can(AuthPolicy, "banUser")
  @Patch("/users/:email/ban")
  banUser(@Param("email") email: string) {
    return this.authService.banUser(email);
  }

  @ApiBearerAuth("JWT")
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can(AuthPolicy, "banUser")
  @Patch("/users/:email/unban")
  unbanUser(@Param("email") email: string) {
    return this.authService.unbanUser(email);
  }
}
