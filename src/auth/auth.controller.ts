import {
  SignInService,
  Public,
  EmailVerificationService,
  TokenService,
  Authenticate,
  CurrentUser,
  SessionCookieProvider,
  JwtBearerProvider,
  PasswordResetService,
} from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  InternalServerErrorException,
  UnauthorizedException,
  HttpCode,
  SerializeOptions,
  Query,
  Param,
  Patch,
  ForbiddenException,
  UnprocessableEntityException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ValidationErrorMessage } from '../common/validation.enum.js';
import { AuthPolicy } from './auth.policy.js';
import { AuthService } from './auth.service.js';
import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { UserLoginRequestDto } from './dtos/user-login.dto.js';
import { UserUpdateRequestDto } from './dtos/user-update.dto.js';
import {
  ForgotPasswordRequestDto,
  ResetPasswordRequestDto,
} from './dtos/password-reset.dto.js';
import {
  UserResponseDto,
  UsersResponseDto,
} from './dtos/user.dto.js';
import { User } from './entities/user.entity.js';

const AUTH_THROTTLE = { auth: { limit: 10, ttl: 60_000 } };

@Controller('api')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly jwtTokenService: TokenService,
    private readonly passwordResetService: PasswordResetService,
  ) {}

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @SerializeOptions({ type: UsersResponseDto })
  @Can(AuthPolicy, 'viewAll')
  @Get('/users')
  async users(): Promise<UsersResponseDto> {
    const users = await this.authService.getUsers();
    return new UsersResponseDto(users);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('/users')
  @SerializeOptions({ type: UserResponseDto })
  async register(
    @Body() userCreateDto: UserCreateRequestDto,
  ): Promise<UserResponseDto> {
    const user = await this.authService.getUserByEmail(
      userCreateDto.user.email,
    );

    if (user) {
      throw new UnprocessableEntityException({
        errors: {
          email: [ValidationErrorMessage.CONFLICT],
        },
      });
    }

    try {
      const createdUser =
        await this.authService.register(userCreateDto);

      await this.emailVerificationService.send({
        id: createdUser.id,
        email: createdUser.email,
      });

      await this.signInService.signIn(createdUser.email, {
        method: 'password',
      });

      const { accessToken } = await this.jwtTokenService.issue(
        createdUser.id,
        {
          method: 'password',
          claims: { amr: ['pwd'] },
        },
      );

      return new UserResponseDto({
        ...createdUser,
        token: accessToken,
      });
    } catch (error) {
      console.error(error);
      throw new InternalServerErrorException();
    }
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Get('/users/verify')
  async verify(@Query('token') token: string) {
    const verified =
      await this.emailVerificationService.verify(token);

    if (!verified) {
      throw new UnauthorizedException('Invalid or expired link');
    }

    return { email: verified.email, emailVerified: true };
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('/users/login')
  async login(
    @Body() userLoginDto: UserLoginRequestDto,
  ): Promise<UserResponseDto> {
    const user = await this.authService.getUserByEmail(
      userLoginDto.user.email,
    );

    if (!user) {
      throw new UnauthorizedException();
    }

    if (user.is_banned) {
      throw new ForbiddenException('забанен');
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException(
        'Email is not verified. Please check your inbox.',
      );
    }

    const isPasswordCorrect = await this.authService.verifyPassword(
      userLoginDto.user.password,
      user.password,
    );

    if (!isPasswordCorrect) {
      throw new UnauthorizedException();
    }

    await this.signInService.signIn(user.email, {
      method: 'password',
    });

    const { accessToken } = await this.jwtTokenService.issue(
      user.id,
      {
        method: 'password',
        claims: { amr: ['pwd'] },
      },
    );

    return new UserResponseDto({ ...user, token: accessToken });
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Get('/user')
  async me(@CurrentUser() user: User): Promise<UserResponseDto> {
    const { accessToken } = await this.jwtTokenService.issue(
      user.id,
      {
        method: 'password',
        claims: { amr: ['pwd'] },
      },
    );

    return new UserResponseDto({
      ...user,
      token: accessToken,
    });
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Put('/user')
  async update(
    @CurrentUser() user: User,
    @Body() dto: UserUpdateRequestDto,
  ): Promise<UserResponseDto> {
    try {
      const updated = await this.authService.updateUser(user.id, dto);

      const { accessToken } = await this.jwtTokenService.issue(
        updated.id,
        {
          method: 'password',
          claims: { amr: ['pwd'] },
        },
      );

      return new UserResponseDto({
        ...updated,
        token: accessToken,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('already been taken')
      ) {
        throw new UnprocessableEntityException({
          errors: {
            [error.message.startsWith('email') ? 'email' : 'username']: [
              ValidationErrorMessage.CONFLICT,
            ],
          },
        });
      }
      throw error;
    }
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Post('/user/avatar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  async uploadAvatar(
    @CurrentUser() user: User,
    @UploadedFile() file: { filename: string } | undefined,
  ): Promise<UserResponseDto> {
    if (!file) {
      throw new UnprocessableEntityException({
        errors: { file: ["can't be blank"] },
      });
    }

    const image = `/uploads/avatars/${file.filename}`;
    const updated = await this.authService.setImage(user.id, image);

    return new UserResponseDto({ ...updated, token: '' });
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('/users/token')
  @HttpCode(200)
  async issue(@Body() userLoginDto: UserLoginRequestDto) {
    const user = await this.authService.getUserByEmail(
      userLoginDto.user.email,
    );

    if (!user) {
      throw new UnauthorizedException();
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException(
        'Email is not verified. Please check your inbox.',
      );
    }

    const isPasswordCorrect = await this.authService.verifyPassword(
      userLoginDto.user.password,
      user.password,
    );

    if (!isPasswordCorrect) {
      throw new UnauthorizedException();
    }

    return this.jwtTokenService.issue(user.id, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });
  }

  @ApiBearerAuth('JWT')
  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('/users/token/refresh')
  @HttpCode(200)
  refresh(@Body('refreshToken') refreshToken: string) {
    return this.jwtTokenService.refresh(refreshToken);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('/users/forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordRequestDto) {
    this.passwordResetService.request(dto.user.email);
    return { ok: true };
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('/users/reset-password')
  async resetPassword(@Body() dto: ResetPasswordRequestDto) {
    const result = await this.passwordResetService.reset(
      dto.user.token,
      dto.user.password,
    );
    if (!result) {
      throw new UnauthorizedException('Invalid or expired token');
    }
    return { ok: true };
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can(AuthPolicy, 'banUser')
  @Patch('/users/:email/ban')
  banUser(@Param('email') email: string) {
    return this.authService.banUser(email);
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can(AuthPolicy, 'banUser')
  @Patch('/users/:email/unban')
  unbanUser(@Param('email') email: string) {
    return this.authService.unbanUser(email);
  }
}