import {
  SignInService,
  Public,
  EmailVerificationService,
  PasswordResetService,
  TokenService,
  Authenticate,
  CurrentUser,
  SessionCookieProvider,
  JwtBearerProvider,
} from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  Body,
  Controller,
  Get,
  HttpException,
  Post,
  InternalServerErrorException,
  UnauthorizedException,
  HttpCode,
  SerializeOptions,
  Query,
  Param,
  Patch,
  ForbiddenException,
  Optional,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Storage } from '@nestjs/storage';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';

import { ValidationErrorMessage } from '../common/validation.enum.js';
import { AuthPolicy } from './auth.policy.js';
import { AuthService } from './auth.service.js';
import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { UserLoginRequestDto } from './dtos/user-login.dto.js';
import { UserUpdateRequestDto } from './dtos/user-update.dto.js';
import {
  UserResponseDto,
  UsersResponseDto,
} from './dtos/user.dto.js';
import { User } from './entities/user.entity.js';

@Controller('api')
@Throttle({ auth: { limit: 10, ttl: 60000 } })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
    @Optional() private readonly passwordResetService: PasswordResetService,
    private readonly jwtTokenService: TokenService,
    @Optional() private readonly storage?: Storage,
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
  @Post('/users')
  @UseInterceptors(FileInterceptor('image', {
    storage: diskStorage({
      destination: (_request, _file, callback) => {
        const directory = join(process.cwd(), 'uploads');
        mkdirSync(directory, { recursive: true });
        callback(null, directory);
      },
      filename: (_request, file, callback) => {
        callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`);
      },
    }),
  }))
  @SerializeOptions({ type: UserResponseDto })
  async register(
    @Body() rawUserCreateDto: UserCreateRequestDto,
    @UploadedFile() image?: Express.Multer.File,
  ): Promise<UserResponseDto> {
    const userCreateDto = rawUserCreateDto;
    const user = await this.authService.getUserByEmail(
      userCreateDto.user.email,
    );

    if (user) {
      throw new HttpException(ValidationErrorMessage.CONFLICT, 422);
    }

    try {
      const createdUser =
        image
          ? await this.authService.register(userCreateDto, this.getImageUrl(image.filename))
          : await this.authService.register(userCreateDto);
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
      // РїРѕРґСѓРјР°С‚СЊ, РјРѕР¶РµС‚ Р±С‹С‚СЊ СЃС‚РѕРёС‚ СЂР°Р·РґРµР»РёС‚СЊ РїРѕ С‚РёРїР°Рј РѕС€РёР±РѕРє
      console.error(error);
      throw new InternalServerErrorException();
    }
  }

  @Public()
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
      throw new ForbiddenException('Р·Р°Р±Р°РЅРµРЅ');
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

    await this.signInService.signIn(user.email, {
      method: 'password',
    });

    // РїРѕРґСѓРјР°С‚СЊ, РІСЃРµРіРґР° Р»Рё С‚СЂРµР±СѓРµС‚СЃСЏ РІРѕР·РІСЂР°С‰Р°С‚СЊ access-С‚РѕРєРµРЅС‹
    const { accessToken } = await this.jwtTokenService.issue(
      user.id,
      {
        method: 'password',
        claims: { amr: ['pwd'] },
      },
    );

    return new UserResponseDto({ ...user, token: accessToken });
  }

  @Public()
  @Post('/users/password-reset')
  @HttpCode(202)
  requestPasswordReset(@Body('email') email: string) {
    this.passwordResetService.request(email);
    return { accepted: true };
  }

  @Public()
  @Post('/users/reset-password')
  @HttpCode(200)
  async resetPassword(
    @Body('token') token: string,
    @Body('password') password: string,
  ) {
    const result = await this.passwordResetService.reset(token, password);
    if (!result) throw new UnauthorizedException('Invalid or expired reset token');
    return { reset: true };
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Put('/user')
  @UseInterceptors(FileInterceptor('image', {
    storage: diskStorage({
      destination: (_request, _file, callback) => {
        const directory = join(process.cwd(), 'uploads');
        mkdirSync(directory, { recursive: true });
        callback(null, directory);
      },
      filename: (_request, file, callback) => {
        callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extname(file.originalname)}`);
      },
    }),
  }))
  @SerializeOptions({ type: UserResponseDto })
  async update(
    @CurrentUser() user: User,
    @Body() dto: UserUpdateRequestDto,
    @UploadedFile() image?: Express.Multer.File,
  ): Promise<UserResponseDto> {
    const updated = await this.authService.updateUser(
      user.id,
      dto,
      image ? `/uploads/${image.filename}` : undefined,
    );
    return new UserResponseDto({ ...updated });
  }

  private getImageUrl(filename: string): string {
    return this.storage?.disk().url(filename) ?? `/uploads/${filename}`;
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
  @Public()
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
      method: 'password',
      claims: { amr: ['pwd'] },
    });
  }

  @ApiBearerAuth('JWT')
  @Public()
  @Post('/users/token/refresh')
  @HttpCode(200)
  refresh(@Body('refreshToken') refreshToken: string) {
    return this.jwtTokenService.refresh(refreshToken);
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
