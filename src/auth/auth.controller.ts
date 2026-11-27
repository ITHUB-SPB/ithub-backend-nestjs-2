<<<<<<< HEAD
import { Body, Controller, Get, Headers, HttpException, Post, InternalServerErrorException, UnauthorizedException, HttpCode, SerializeOptions, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SignInService, Public, EmailVerificationService, TokenService, type SessionRecord, type JwtClaims, Authenticate, CurrentSession, CurrentUser, SessionCookieProvider, JwtBearerProvider } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';

import { AuthService } from './auth.service.js';
import { AuthPolicy } from './auth.policy.js';
import { ValidationErrorMessage } from '../common/validation.enum.js';
import { UserResponseDto, UsersResponseDto } from './dtos/user.dto.js';
=======
import { Body, Controller, Get, HttpCode, Param, Post, SerializeOptions, UnauthorizedException, ConflictException, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';

import { AuthService } from './auth.service.js';
import { ValidationErrorMessage, errorResponse } from '../common/validation.enum.js';
import { UserResponseDto } from './dtos/user.dto.js';
>>>>>>> 476c346 (я_хочу_плакать)
import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { UserLoginRequestDto } from './dtos/user-login.dto.js';
import { ProfileResponseDto } from './dtos/profile.dto.js';
import AuthToken from '../common/auth-token.decorator.js';
import { User } from './entities/user.entity.js';

@Controller('api')
export class AuthController {
    constructor(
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
    @Get('/users')
    async users(): Promise<UsersResponseDto> {
        const users = await this.authService.getUsers()
        return new UsersResponseDto(users)
    }


    @Public()
    @Post('/users')
    @SerializeOptions({ type: UserResponseDto })
    async register(@Body() userCreateDto: UserCreateRequestDto): Promise<UserResponseDto> {
        const [emailUser, usernameUser] = await Promise.all([
            this.authService.getUserByEmail(userCreateDto.user.email),
            this.authService.getUserByUsername(userCreateDto.user.username),
        ])

        if (usernameUser) {
            throw new ConflictException(errorResponse('username', ValidationErrorMessage.CONFLICT))
        }

<<<<<<< HEAD
        try {
            const createdUser = await this.authService.register(userCreateDto)
            await this.signInService.signIn(createdUser.email, { method: 'password' })
            await this.emailVerificationService.send(createdUser)

            const { accessToken } = await this.jwtTokenService.issue(createdUser.id, {
                method: 'password',
                claims: { amr: ['pwd'] },
            })

            return new UserResponseDto({ ...createdUser, token: accessToken })
        } catch (error) {
            // подумать, может быть стоит разделить по типам ошибок
            console.error(error)
            throw new InternalServerErrorException()
=======
        if (emailUser) {
            throw new ConflictException(errorResponse('email', ValidationErrorMessage.CONFLICT))
>>>>>>> 476c346 (я_хочу_плакать)
        }

        const createdUser = await this.authService.register(userCreateDto)
        const token = await this.authService.createAccessToken(createdUser)
        return new UserResponseDto({
            username: createdUser.username,
            email: createdUser.email,
            bio: createdUser.bio ?? null,
            image: createdUser.image ?? null,
            token,
        })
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
    @Post('/users/login')
    async login(@Body() userLoginDto: UserLoginRequestDto): Promise<UserResponseDto> {
        const user = await this.authService.getUserByEmail(userLoginDto.user.email)

        if (!user) {
            throw new UnauthorizedException(errorResponse('credentials', 'invalid'))
        }

<<<<<<< HEAD
        if (!user.emailVerified) {
            throw new UnauthorizedException()
        }

        const isPasswordCorrect = this.authService.verifyPassword(userLoginDto.user.password, user.password)
=======
        const isPasswordCorrect = await this.authService.verifyPassword(userLoginDto.user.password, user.password)
>>>>>>> 476c346 (я_хочу_плакать)

        if (!isPasswordCorrect) {
            throw new UnauthorizedException(errorResponse('credentials', 'invalid'))
        }

        await this.signInService.signIn(user.email, { method: 'password' })

<<<<<<< HEAD
        // подумать, всегда ли требуется возвращать access-токены
        const { accessToken } = await this.jwtTokenService.issue(user.id, {
            method: 'password',
            claims: { amr: ['pwd'] },
        })

        return new UserResponseDto({ ...user, token: accessToken })
=======
        return new UserResponseDto({
            username: user.username,
            email: user.email,
            bio: user.bio ?? null,
            image: user.image ?? null,
            token,
        })
>>>>>>> 476c346 (я_хочу_плакать)
    }

    @ApiBearerAuth('JWT')
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true,
    })
    @Can.Anyone()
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

        if (!user) {
            throw new UnauthorizedException(errorResponse('token', 'is missing'))
        }

<<<<<<< HEAD
        if (!user.emailVerified) {
            throw new UnauthorizedException()
        }

        const isPasswordCorrect = this.authService.verifyPassword(userLoginDto.user.password, user.password)

        if (!isPasswordCorrect) {
            throw new UnauthorizedException()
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
=======
        return new UserResponseDto({
            username: user.username,
            email: user.email,
            bio: user.bio ?? null,
            image: user.image ?? null,
            token: authorizationToken.match(/^(Token|Bearer) (.+)$/)!.at(2)!
        })
>>>>>>> 476c346 (я_хочу_плакать)
    }

    @Get('/profiles/:username')
    async profile(@Param('username') username: string, @AuthToken() _authorizationToken?: string): Promise<ProfileResponseDto> {
        const user = await this.authService.getUserByUsername(username)
        if (!user) {
            throw new NotFoundException(errorResponse('profile', 'not found'))
        }

        return new ProfileResponseDto({
            username: user.username,
            bio: user.bio ?? null,
            image: user.image === 'default-avatar.png' ? null : user.image ?? null,
        })
    }
}
