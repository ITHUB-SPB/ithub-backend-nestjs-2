import {
  BadRequestException, Body, ConflictException, Controller, Get, HttpCode, NotFoundException,
  Optional,
  Param, Post, Put, Query, UnauthorizedException, UploadedFile, UseInterceptors,
  UnprocessableEntityException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Authenticate, CurrentUser, EmailVerificationService, Public, SignInService, TokenService } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { mkdirSync } from 'node:fs';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { AuthService } from './auth.service.js';
import { AuthPolicy } from './auth.policy.js';
import { ValidationErrorMessage, errorResponse } from '../common/validation.enum.js';
import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { UserLoginRequestDto } from './dtos/user-login.dto.js';
import { ProfileResponseDto } from './dtos/profile.dto.js';
import { UserResponseDto, UsersResponseDto, UserUpdateRequestDto } from './dtos/user.dto.js';
import { User } from './entities/user.entity.js';
import { MailService } from '../mail/mail.service.js';

const uploadDirectory = 'uploads/avatars';
mkdirSync(uploadDirectory, { recursive: true });

@Controller('api')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Optional() private readonly tokenService: TokenService,
    @Optional() private readonly emailVerificationService: EmailVerificationService,
    @Optional() private readonly mailService: MailService,
    @Optional() private readonly signInService?: SignInService,
  ) {}

  @ApiBearerAuth('JWT')
  @Authenticate({ verifiedEmail: true })
  @Can(AuthPolicy, 'viewAll')
  @Get('/users')
  async users(): Promise<UsersResponseDto> {
    const users = await this.authService.getUsers();
    return new UsersResponseDto(users.map((user) => ({
      username: user.username,
      email: user.email,
      bio: user.bio ?? null,
      image: toPublicImage(user.image),
      role: user.role?.id,
    })));
  }

  @Public()
  @Post('/users')
  @UseInterceptors(FileInterceptor('image', { storage: avatarStorage() }))
  async register(
    @Body() body: unknown,
    @UploadedFile() file?: UploadedAvatar,
  ): Promise<UserResponseDto> {
    const dto = normalizeCreateBody(body, file);
    await assertCreateDto(dto);
    const [emailUser, usernameUser] = await Promise.all([
      this.authService.getUserByEmail(dto.user.email),
      this.authService.getUserByUsername(dto.user.username),
    ]);
    if (usernameUser) throw new ConflictException(errorResponse('username', ValidationErrorMessage.CONFLICT));
    if (emailUser) throw new ConflictException(errorResponse('email', ValidationErrorMessage.CONFLICT));

    const user = await this.authService.register(dto);
    if (dto.user.image) await this.authService.updateUser(user, { image: dto.user.image });
    await this.emailVerificationService.send(user);
    return this.toUserResponse(user, true);
  }

  @Public()
  @Get('/users/verify')
  @HttpCode(200)
  async verify(@Query('token') token: string) {
    const result = await this.emailVerificationService.verify(token);
    if (!result) throw new UnauthorizedException(errorResponse('token', 'is invalid or expired'));
    return { email: result.email, emailVerified: true };
  }

  @Public()
  @Post('/users/verify')
  @HttpCode(200)
  async verifyPost(@Body('token') token: string) {
    return this.verify(token);
  }

  @Public()
  @Post('/users/login')
  @HttpCode(200)
  async login(@Body() dto: UserLoginRequestDto): Promise<UserResponseDto> {
    const user = await this.authService.getUserByEmail(dto.user.email);
    if (!user || !(await this.authService.verifyPassword(dto.user.password, user.password))) {
      throw new UnauthorizedException(errorResponse('credentials', 'invalid'));
    }
    if (!user.emailVerified) throw new UnauthorizedException(errorResponse('email', 'must be confirmed'));
    await this.signInService?.signIn(user.id, { method: 'password' });
    return this.toUserResponse(user);
  }

  @Public()
  @Post('/users/token/refresh')
  @HttpCode(200)
  async refresh(@Body('refreshToken') refreshToken: string) {
    if (!refreshToken) throw new UnauthorizedException(errorResponse('refreshToken', 'is missing'));
    try {
      return await this.tokenService.refresh(refreshToken);
    } catch {
      throw new UnauthorizedException(errorResponse('refreshToken', 'is invalid'));
    }
  }

  @ApiBearerAuth('JWT')
  @Authenticate({ verifiedEmail: true })
  @Can.Anyone()
  @Get('/user')
  async me(@CurrentUser() user: User): Promise<UserResponseDto> {
    return this.toUserResponse(user, false);
  }

  @ApiBearerAuth('JWT')
  @Authenticate({ verifiedEmail: true })
  @Can.Anyone()
  @Put('/user')
  @UseInterceptors(FileInterceptor('image', { storage: avatarStorage() }))
  async update(
    @CurrentUser() user: User,
    @Body() body: UserUpdateRequestDto | Record<string, unknown>,
    @UploadedFile() file?: UploadedAvatar,
  ): Promise<UserResponseDto> {
    const changes = normalizeUpdateBody(body, file);
    if (changes.email && changes.email !== user.email && await this.authService.getUserByEmail(changes.email)) {
      throw new ConflictException(errorResponse('email', ValidationErrorMessage.CONFLICT));
    }
    if (changes.username && changes.username !== user.username && await this.authService.getUserByUsername(changes.username)) {
      throw new ConflictException(errorResponse('username', ValidationErrorMessage.CONFLICT));
    }
    const oldEmail = user.email;
    const updated = await this.authService.updateUser(user, changes);
    if (updated.email !== oldEmail) await this.emailVerificationService.send(updated);
    return this.toUserResponse(updated, false);
  }

  @Public()
  @Post('/users/password-reset')
  @HttpCode(202)
  async requestPasswordReset(@Body() body: { email?: string; user?: { email?: string } }) {
    const email = body.email ?? body.user?.email;
    const result = email ? await this.authService.createPasswordResetToken(email) : null;
    if (result) await this.mailService.sendPasswordReset(result.user.email, this.mailService.passwordResetUrl(result.token));
    return { message: 'If the email exists, a reset link has been sent' };
  }

  @Public()
  @Post('/users/password-reset/confirm')
  @HttpCode(200)
  async confirmPasswordReset(@Body('token') token: string, @Body('password') password: string) {
    if (!token || !password) throw new BadRequestException(errorResponse('password', "can't be blank"));
    const user = await this.authService.resetPassword(token, password);
    if (!user) throw new UnauthorizedException(errorResponse('token', 'is invalid or expired'));
    await this.tokenService?.revokeAll(user.id);
    await this.signInService?.signOutEverywhere(user.id);
    return this.toUserResponse(user);
  }

  @Public()
  @Get('/profiles/:username')
  async profile(@Param('username') username: string): Promise<ProfileResponseDto> {
    const user = await this.authService.getUserByUsername(username);
    if (!user) throw new NotFoundException(errorResponse('profile', 'not found'));
    return new ProfileResponseDto({ username: user.username, bio: user.bio ?? null, image: toPublicImage(user.image) });
  }

  private async toUserResponse(user: User, includeVerificationUrl = false): Promise<UserResponseDto> {
    const tokens = await this.tokenService.issue(user.id, { method: 'password', claims: { amr: ['pwd'] } });
    const data = {
      username: user.username,
      email: user.email,
      bio: user.bio ?? null,
      image: toPublicImage(user.image),
      token: tokens.accessToken,
      refreshToken: 'refreshToken' in tokens ? tokens.refreshToken : undefined,
      expiresIn: tokens.expiresIn,
      verificationUrl: includeVerificationUrl ? this.mailService.verificationUrl(user.email) : undefined,
    };
    return new UserResponseDto(data);
  }
}

function avatarStorage() {
  mkdirSync(uploadDirectory, { recursive: true });
  return { dest: uploadDirectory };
}

function normalizeCreateBody(body: unknown, file?: UploadedAvatar): UserCreateRequestDto {
  const nested = (body as { user?: unknown }).user;
  const source = typeof nested === 'object' && nested !== null ? nested as Record<string, unknown> : body as Record<string, unknown>;
  return { user: {
    username: typeof source.username === 'string' ? source.username : '',
    email: typeof source.email === 'string' ? source.email : '',
    password: typeof source.password === 'string' ? source.password : '',
    role: source.role as never,
    image: file ? publicFileUrl(file.filename) : typeof source.image === 'string' ? source.image : undefined,
  } as never };
}

async function assertCreateDto(dto: UserCreateRequestDto): Promise<void> {
  const errors = await validate(plainToInstance(UserCreateRequestDto, dto));
  if (!errors.length) return;
  const mapped: Record<string, string[]> = {};
  const visit = (items: typeof errors) => {
    for (const item of items) {
      if (item.children?.length) { visit(item.children as typeof errors); continue; }
      const property = item.property;
      const message = item.value === '' || item.value === null || item.value === undefined ? "can't be blank" : Object.values(item.constraints ?? {})[0] ?? 'is invalid';
      mapped[property] ??= [];
      if (!mapped[property].includes(message)) mapped[property].push(message);
    }
  };
  visit(errors);
  throw new UnprocessableEntityException({ errors: mapped });
}

function normalizeUpdateBody(body: UserUpdateRequestDto | Record<string, unknown>, file?: UploadedAvatar) {
  const nested = (body as { user?: unknown }).user;
  const source = typeof nested === 'object' && nested !== null ? nested as Record<string, unknown> : body as Record<string, unknown>;
  const result: Record<string, string> = {};
  for (const key of ['email', 'username', 'password', 'bio', 'image']) if (typeof source[key] === 'string') result[key] = source[key] as string;
  if (file) result.image = publicFileUrl(file.filename);
  return result;
}

function publicFileUrl(filename: string): string {
  return `${baseUrl()}/uploads/avatars/${filename}`;
}

function toPublicImage(image?: string | null): string | null {
  if (!image || image === 'default-avatar.png') return null;
  if (/^https?:\/\//i.test(image)) return image;
  return `${baseUrl()}/${image.replace(/^\/+/, '')}`;
}

function baseUrl(): string {
  const configured = process.env.BASE_URL ?? 'localhost:3000';
  return /^https?:\/\//i.test(configured) ? configured.replace(/\/$/, '') : `http://${configured.replace(/\/$/, '')}`;
}

type UploadedAvatar = { filename: string; originalname: string };
