import { FileInterceptor } from '@nestjs/platform-express';
import { serveFile, Storage } from '@nestjs/storage';
import type { Request, Response } from 'express';
import { Avatars, MultipartUser } from './avatar.js';
import { ForgotPassword, ResetPassword, UserUpdateRequest } from './dtos/user-update.dto.js';
import { Put, Req, Res, Header, UseInterceptors, UploadedFile, Body, Controller, Get, Param, NotFoundException, Post, UnauthorizedException, HttpCode, SerializeOptions, Query, UseFilters } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { PasswordResetService, SessionService, SignInService, Public, EmailVerificationService, TokenService, Authenticate, CurrentUser, SessionCookieProvider, JwtBearerProvider } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';

import { AuthService } from './auth.service.js';
import { AuthPolicy } from './auth.policy.js';
import { UserResponseDto, UsersResponseDto } from './dtos/user.dto.js';
import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { UserLoginRequestDto } from './dtos/user-login.dto.js';
import { TokenErrorFilter } from '../common/token-error.filter.js';
import { User } from './entities/user.entity.js';

@Controller('api')
export class AuthController {
    constructor(
        private readonly avatars: Avatars,
        private readonly storage: Storage,
        private readonly passwords: PasswordResetService,
        private readonly sessions: SessionService,
        private readonly authService: AuthService,
        private readonly signInService: SignInService,
        private readonly emailVerificationService: EmailVerificationService,
        private readonly jwtTokenService: TokenService
    ) { }


    @ApiBearerAuth('JWT')
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true,
    })
    @SerializeOptions({ type: UsersResponseDto })
    @Can(AuthPolicy, 'viewAll')
    @ApiOkResponse({ type: UsersResponseDto })
    @Get('/users')
    async users(): Promise<UsersResponseDto> {
        const users = await this.authService.getUsers()
        return new UsersResponseDto(users)
    }


    @Public()
    @ApiCreatedResponse({ type: UserResponseDto })
    @Post('/users')
    @UseInterceptors(FileInterceptor('avatar', { limits: { fileSize: 2 * 1024 * 1024 } }), MultipartUser)
    @SerializeOptions({ type: UserResponseDto })
    async register(@Body() userCreateDto: UserCreateRequestDto, @UploadedFile() file?: Express.Multer.File): Promise<UserResponseDto> {
        const createdUser = await this.avatars.withUpload(file, url => {
            if (url) userCreateDto.user.image = url
            return this.authService.register(userCreateDto)
        })
        await this.emailVerificationService.send(createdUser)

        const { accessToken } = await this.jwtTokenService.issue(createdUser.id, {
            method: 'password',
            claims: { amr: ['pwd'] },
        })

        return new UserResponseDto({ ...createdUser, token: accessToken })
    }

    @Public()
    @HttpCode(200)
    @Get('/users/verify')
    async verify(@Query('token') token: string) {
        const verified = await this.emailVerificationService.verify(token)

        if (!verified) {
            throw new UnauthorizedException('Invalid or expired link')
        }

        return { email: verified.email, emailVerified: true }
    }

    @Public()
    @HttpCode(200)
    @ApiOkResponse({ type: UserResponseDto })
    @Post('/users/login')
    async login(@Body() userLoginDto: UserLoginRequestDto): Promise<UserResponseDto> {
        const user = await this.authService.getUserByEmail(userLoginDto.user.email)

        if (!user || !await this.authService.verifyPassword(userLoginDto.user.password, user.password)) {
            throw new UnauthorizedException({ errors: { credentials: ['invalid'] } })
        }

        if (!user.emailVerified) {
            throw new UnauthorizedException({ errors: { email: ['confirm your email before signing in'] } })
        }

        await this.signInService.signIn(user.id, { method: 'password' })

        // подумать, всегда ли требуется возвращать access-токены
        const { accessToken } = await this.jwtTokenService.issue(user.id, {
            method: 'password',
            claims: { amr: ['pwd'] },
        })

        return new UserResponseDto({ ...user, token: accessToken })
    }

    @ApiBearerAuth('JWT')
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true,
    })
    @Can(AuthPolicy, 'signedIn')
    @UseFilters(TokenErrorFilter)
    @ApiOkResponse({ type: UserResponseDto })
    @Get('/user')
    async me(
        @CurrentUser() user: User,
    ): Promise<UserResponseDto> {
        const { accessToken } = await this.jwtTokenService.issue(user.id, {
            method: 'password',
            claims: { amr: ['pwd'] },
        })

        return new UserResponseDto({
            ...user,
            token: accessToken
        })
    }


    @Public()
    @Post('/users/token')
    @HttpCode(200)
    async issue(@Body() userLoginDto: UserLoginRequestDto) {
        const user = await this.authService.getUserByEmail(userLoginDto.user.email)

        if (!user || !await this.authService.verifyPassword(userLoginDto.user.password, user.password)) {
            throw new UnauthorizedException({ errors: { credentials: ['invalid'] } })
        }

        if (!user.emailVerified) {
            throw new UnauthorizedException({ errors: { email: ['confirm your email before signing in'] } })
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

    @Public()
    @Get('/avatars/:key')
    avatar(@Param('key') key: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
        if (!/^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(key)) throw new NotFoundException()
        return serveFile(this.storage.disk('avatars'), key, { req, res })
    }

    @Authenticate({ verifiedEmail: true })
    @Can(AuthPolicy, 'signedIn')
    @ApiOkResponse({ type: UserResponseDto })
    @Put('/user')
    @UseInterceptors(FileInterceptor('avatar', { limits: { fileSize: 2 * 1024 * 1024 } }), MultipartUser)
    async update(@CurrentUser() user: User, @Body() dto: UserUpdateRequest, @UploadedFile() file?: Express.Multer.File) {
        const emailChanged = dto.user.email !== undefined && dto.user.email.toLowerCase() !== user.email
        const previousEmail = user.email
        const updated = await this.avatars.withUpload(file, url => {
            if (url) dto.user.image = url
            return this.authService.update(user, dto.user)
        })
        if (emailChanged || dto.user.password) {
            await this.sessions.revokeAll(previousEmail)
            await this.sessions.revokeAll(user.id)
            await this.jwtTokenService.revokeAll(user.id)
        }
        if (emailChanged) await this.emailVerificationService.send(updated)
        return this.me(updated)
    }

    @Public()
    @HttpCode(202)
    @Post('/users/password/forgot')
    forgot(@Body() dto: ForgotPassword) {
        this.passwords.request(dto.email)
    }

    @Public()
    @Header('Content-Type', 'text/html; charset=utf-8')
    @Header('Referrer-Policy', 'no-referrer')
    @Get('/users/password/reset')
    resetForm(@Query('token') token: string) {
        if (typeof token !== 'string' || !/^[A-Za-z0-9_-]+$/.test(token)) throw new UnauthorizedException()
        return '<form method="post" action="/api/users/password/reset"><input type="hidden" name="token" value="' +
            token + '"><label>Новый пароль <input type="password" name="password" required></label><button>Сохранить</button></form>'
    }

    @Public()
    @HttpCode(204)
    @Post('/users/password/reset')
    async reset(@Body() dto: ResetPassword) {
        if (!await this.passwords.reset(dto.token, dto.password)) throw new UnauthorizedException('Invalid or expired link')
    }
}
