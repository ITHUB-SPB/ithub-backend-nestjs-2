import {
  SignInService,
  Public,
  EmailVerificationService,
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
  Post,
  Put,
  Patch,
  Param,
  Query,
  HttpCode,
  InternalServerErrorException,
  UnauthorizedException,
  UnprocessableEntityException,
  ForbiddenException,
  SerializeOptions,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { extname } from 'node:path';

import { ValidationErrorMessage } from '../common/validation.enum.js';
import { AuthPolicy } from './auth.policy.js';
import { AuthService } from './auth.service.js';
import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { UserLoginRequestDto } from './dtos/user-login.dto.js';
import { UserUpdateRequestDto } from './dtos/user-update.dto.js';
import { UserResponseDto, UsersResponseDto } from './dtos/user.dto.js';
import { User } from './entities/user.entity.js';

@Controller('api')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
    private readonly jwtTokenService: TokenService,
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
  @UseInterceptors(
    FileInterceptor('image', {
      storage: diskStorage({
        destination: './uploads/avatars',
        filename: (_req, file, cb) => {
          const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          cb(null, `${unique}${extname(file.originalname)}`);
        },
      }),
      limits: { fileSize: 2 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!/^image\/(jpeg|png)$/.test(file.mimetype)) {
          return cb(new Error('Only JPEG and PNG are allowed'), false);
        }
        cb(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @SerializeOptions({ type: UserResponseDto })
  async register(
    @Body() userCreateDto: UserCreateRequestDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<UserResponseDto> {
    const userByEmail = await this.authService.getUserByEmail(
      userCreateDto.user.email,
    );

    if (userByEmail) {
      throw new UnprocessableEntityException({
        errors: { email: [ValidationErrorMessage.TAKEN] },
      });
    }

    const userByUsername = await this.authService.getUserByUsername(
      userCreateDto.user.username,
    );

    if (userByUsername) {
      throw new UnprocessableEntityException({
        errors: { username: [ValidationErrorMessage.TAKEN] },
      });
    }

    const imageUrl = file
      ? `${process.env.BASE_URL}/uploads/avatars/${file.filename}`
      : userCreateDto.user.image ?? 'default-avatar.png';

    try {
      const createdUser = await this.authService.register({
        ...userCreateDto,
        user: {
          ...userCreateDto.user,
          image: imageUrl,
        },
      });

      await this.signInService.signIn(createdUser.email, {
        method: 'password',
      });

      const { accessToken } = await this.jwtTokenService.issue(
        createdUser.id,
        { method: 'password', claims: { amr: ['pwd'] } },
      );

      return new UserResponseDto({
        ...createdUser,
        token: accessToken,
      });
    } catch (error) {
      if (error instanceof UnprocessableEntityException) throw error;
      console.error(error);
      throw new InternalServerErrorException();
    }
  }

  @Public()
  @HttpCode(200)
  @Get('/users/verify')
  async verify(@Query('token') token: string) {
    const verified = await this.emailVerificationService.verify(token);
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

    if (!user) throw new UnauthorizedException();
    if (user.is_banned) throw new ForbiddenException('забанен');
    if (!user.emailVerified) {
      throw new UnauthorizedException('email not verified');
    }

    const isPasswordCorrect = await this.authService.verifyPassword(
      userLoginDto.user.password,
      user.password,
    );

    if (!isPasswordCorrect) throw new UnauthorizedException();

    await this.signInService.signIn(user.email, { method: 'password' });

    const { accessToken } = await this.jwtTokenService.issue(user.id, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });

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
    const { accessToken } = await this.jwtTokenService.issue(user.id, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });

    return new UserResponseDto({ ...user, token: accessToken });
  }

  @ApiBearerAuth('JWT')
  @Authenticate({
    providers: [SessionCookieProvider, JwtBearerProvider],
    verifiedEmail: true,
  })
  @Can.Anyone()
  @Put('/user')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: diskStorage({
        destination: './uploads/avatars',
        filename: (_req, file, cb) => {
          const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          cb(null, `${unique}${extname(file.originalname)}`);
        },
      }),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  async updateMe(
    @CurrentUser() user: User,
    @Body() dto: UserUpdateRequestDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<UserResponseDto> {
    const imageUrl = file
      ? `${process.env.BASE_URL}/uploads/avatars/${file.filename}`
      : dto.user.image;

    const updated = await this.authService.updateUser(user.id, {
      ...dto.user,
      ...(imageUrl !== undefined ? { image: imageUrl } : {}),
    });

    const { accessToken } = await this.jwtTokenService.issue(updated.id, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });

    return new UserResponseDto({ ...updated, token: accessToken });
  }

  @Public()
  @HttpCode(200)
  @Post('/users/forgot-password')
  async forgotPassword(@Body('email') email: string) {
    return this.authService.forgotPassword(email);
  }

  @Public()
  @HttpCode(200)
  @Post('/users/reset-password')
  async resetPassword(
    @Body('token') token: string,
    @Body('password') password: string,
  ) {
    return this.authService.resetPassword(token, password);
  }

  @Public()
  @Post('/users/token')
  @HttpCode(200)
  async issue(@Body() userLoginDto: UserLoginRequestDto) {
    const user = await this.authService.getUserByEmail(
      userLoginDto.user.email,
    );

    if (!user) throw new UnauthorizedException();
    if (!user.emailVerified) throw new UnauthorizedException();

    const isPasswordCorrect = await this.authService.verifyPassword(
      userLoginDto.user.password,
      user.password,
    );

    if (!isPasswordCorrect) throw new UnauthorizedException();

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