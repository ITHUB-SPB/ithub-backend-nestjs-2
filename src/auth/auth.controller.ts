import {
    Body,
    Controller,
    Get,
    Post,
    Put,
    Param,
    Query,
    HttpCode,
    ConflictException,
    UnauthorizedException,
    NotFoundException,
    BadRequestException,
    SerializeOptions,
} from "@nestjs/common";

import { ApiBearerAuth } from "@nestjs/swagger";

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
} from "@nestjs/authentication";

import { Can } from "@nestjs/authorization";

import { AuthService } from "./auth.service.js";
import { AuthPolicy } from "./auth.policy.js";
import { User } from "./entities/user.entity.js";
import { ValidationErrorMessage } from "../common/validation.enum.js";

import {
    UserResponseDto,
    UsersResponseDto,
    UserUpdateRequestDto,
} from "./dtos/user.dto.js";

import { UserCreateRequestDto } from "./dtos/user-create.dto.js";
import { UserLoginRequestDto } from "./dtos/user-login.dto.js";
import { ProfileResult, ProfileResponseDto } from "./dtos/profile.dto.js";

@Controller("api")
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        private readonly signInService: SignInService,
        private readonly emailVerificationService: EmailVerificationService,
        private readonly jwtTokenService: TokenService,
        private readonly passwordResetService: PasswordResetService,
    ) {}

    @Public()
    @Post("/users")
    @SerializeOptions({ type: UserResponseDto })
    async register(
        @Body() userCreateDto: UserCreateRequestDto,
    ): Promise<UserResponseDto> {
        const usernameTaken = await this.authService.getUserByUsername(
            userCreateDto.user.username,
        );

        if (usernameTaken) {
            throw new ConflictException({
                errors: {
                    username: [ValidationErrorMessage.CONFLICT],
                },
            });
        }

        const emailTaken = await this.authService.getUserByEmail(
            userCreateDto.user.email,
        );

        if (emailTaken) {
            throw new ConflictException({
                errors: {
                    email: [ValidationErrorMessage.CONFLICT],
                },
            });
        }

        const user = await this.authService.register(userCreateDto);

        await this.emailVerificationService.send(user);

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
    @HttpCode(200)
    @Get("/users/verify")
    async verify(@Query("token") token: string) {
        const verified = await this.emailVerificationService.verify(token);

        if (!verified) {
            throw new UnauthorizedException("Invalid or expired link");
        }

        return {
            email: verified.email,
            emailVerified: true,
        };
    }

    @Public()
    @HttpCode(200)
    @Post("/users/login")
    async login(
        @Body() userLoginDto: UserLoginRequestDto,
    ): Promise<UserResponseDto> {
        const user = await this.authService.getUserByEmail(
            userLoginDto.user.email,
        );

        if (!user) {
            throw new UnauthorizedException({
                errors: {
                    credentials: ["invalid"],
                },
            });
        }

        const isPasswordCorrect = await this.authService.verifyPassword(
            userLoginDto.user.password,
            user.password,
        );

        if (!isPasswordCorrect) {
            throw new UnauthorizedException({
                errors: {
                    credentials: ["invalid"],
                },
            });
        }

        if (!user.emailVerified) {
            throw new UnauthorizedException("Email is not verified");
        }

        await this.signInService.signIn(user.email, {
            method: "password",
        });

        const { accessToken } = await this.jwtTokenService.issue(user.id, {
            method: "password",
            claims: { amr: ["pwd"] },
        });

        return new UserResponseDto({
            ...user,
            token: accessToken,
        });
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

    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true,
    })
    @Can.Anyone()
    @Put("/user")
    async update(
        @CurrentUser() user: User,
        @Body() updateDto: UserUpdateRequestDto,
    ): Promise<UserResponseDto> {
        const data = updateDto.user;

        if (data.username !== undefined) {
            const existingUser = await this.authService.getUserByUsername(
                data.username,
            );

            if (existingUser && existingUser.id !== user.id) {
                throw new ConflictException({
                    errors: {
                        username: [ValidationErrorMessage.CONFLICT],
                    },
                });
            }
        }

        if (data.email !== undefined) {
            const existingUser = await this.authService.getUserByEmail(
                data.email,
            );

            if (existingUser && existingUser.id !== user.id) {
                throw new ConflictException({
                    errors: {
                        email: [ValidationErrorMessage.CONFLICT],
                    },
                });
            }
        }

        const emailChanged =
            data.email !== undefined && data.email !== user.email;

        const updatedUser = await this.authService.updateUser(user.id, data);

        if (!updatedUser) {
            throw new NotFoundException();
        }

        if (emailChanged) {
            await this.emailVerificationService.send(updatedUser);

            return new UserResponseDto(updatedUser);
        }

        const { accessToken } = await this.jwtTokenService.issue(
            updatedUser.id,
            {
                method: "password",
                claims: { amr: ["pwd"] },
            },
        );

        return new UserResponseDto({
            ...updatedUser,
            token: accessToken,
        });
    }

    @Public()
    @Get("/profiles/:username")
    async getProfile(
        @Param("username") username: string,
    ): Promise<ProfileResponseDto> {
        const user = await this.authService.getUserByUsername(username);

        if (!user) {
            throw new NotFoundException({
                errors: {
                    profile: ["not found"],
                },
            });
        }

        return new ProfileResponseDto(
            new ProfileResult({
                username: user.username,
                bio: user.bio ?? null,
                image: user.image === "default-avatar.png" ? null : user.image,
            }),
        );
    }

    @Public()
    @Post("/users/token")
    @HttpCode(200)
    async issue(@Body() userLoginDto: UserLoginRequestDto) {
        const user = await this.authService.getUserByEmail(
            userLoginDto.user.email,
        );

        if (!user || !user.emailVerified) {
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

    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true,
    })
    @Can(AuthPolicy, "viewAll")
    @Get("/users")
    async users(): Promise<UsersResponseDto> {
        const users = await this.authService.getUsers();

        return new UsersResponseDto(users);
    }

    @Public()
    @Post("/users/forgot-password")
    @HttpCode(200)
    forgotPassword(@Body("email") email: string) {
        if (typeof email !== "string" || !email.trim()) {
            throw new BadRequestException("Email is required");
        }

        this.passwordResetService.request(email);

        return {
            message: "Password reset requested",
        };
    }

    @Public()
    @Post("/users/reset-password")
    @HttpCode(200)
    async resetPassword(
        @Body("token") token: string,
        @Body("password") password: string,
    ) {
        if (typeof token !== "string" || !token.trim()) {
            throw new BadRequestException("Token is required");
        }

        if (typeof password !== "string" || !password.trim()) {
            throw new BadRequestException("Password is required");
        }

        const result = await this.passwordResetService.reset(token, password);

        if (!result) {
            throw new UnauthorizedException("Invalid or expired token");
        }

        return {
            message: "Password successfully changed",
        };
    }
}
