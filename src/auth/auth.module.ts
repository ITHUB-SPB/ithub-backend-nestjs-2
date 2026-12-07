import { Module, OnModuleInit } from "@nestjs/common";
import { TypeOrmModule, InjectRepository } from "@nestjs/typeorm";
import { AuthenticationModule } from "@nestjs/authentication";
import { AuthorizationModule } from "@nestjs/authorization";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { type Repository } from "typeorm";

import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { AuthPolicy } from "./auth.policy.js";

import { AuthenticationStore } from "./providers/auth.store.js";
import { JwtAuth } from "./providers/jwt-auth.provider.js";
import { SessionAuth } from "./providers/session-auth.provider.js";

import { Role } from "./entities/role.entity.js";
import { User } from "./entities/user.entity.js";
import { Session } from "./entities/session.entity.js";
import { RefreshToken } from "./entities/refresh-token.entity.js";
import { EmailToken } from "./entities/email-token.entity.js";

import { ArticlesPolicy } from "../articles/articles.policy.js";

@Module({
    imports: [
        TypeOrmModule.forFeature([
            User,
            Session,
            RefreshToken,
            EmailToken,
            Role,
        ]),

        AuthenticationModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService],

            useFactory: (config: ConfigService) => ({
                session: {
                    absoluteTtl: "14d",
                    idleTtl: "3d",
                    cookieName: "realworld__session",
                },

                accessToken: {
                    key: config.getOrThrow("JWT_SECRET"),
                    ttl: "15m",
                    issuer: `http://${config.getOrThrow("BASE_URL")}`,
                    audience: "jwt",
                },

                emailVerification: {
                    url: `http://${config.getOrThrow("BASE_URL")}/api/users/verify`,
                },
                passwordReset: {
                    url: `http://${config.getOrThrow("BASE_URL")}/api/users/reset-password`,
                },
            }),
        }),

        AuthorizationModule.forRoot({
            policies: [AuthPolicy, ArticlesPolicy],
        }),
    ],

    controllers: [AuthController],

    providers: [AuthService, SessionAuth, JwtAuth, AuthenticationStore],

    exports: [AuthService],
})
export class AuthModule implements OnModuleInit {
    constructor(
        @InjectRepository(Role)
        private readonly roleRepository: Repository<Role>,
    ) {}

    async onModuleInit() {
        const roles = [
            { id: "author", title: "Автор" },
            { id: "moderator", title: "Модератор" },
            { id: "superadmin", title: "Администратор" },
        ] as const;

        for (const role of roles) {
            await this.roleRepository.upsert(role, {
                conflictPaths: ["id"],
            });
        }
    }
}
