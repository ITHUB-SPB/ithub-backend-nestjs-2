import {
  Module,
  OnModuleInit,
  NestModule,
  MiddlewareConsumer,
} from "@nestjs/common";
import { TypeOrmModule, InjectRepository } from "@nestjs/typeorm";
import { AuthenticationModule } from "@nestjs/authentication";
import { AuthorizationModule } from "@nestjs/authorization";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { type Repository } from "typeorm";

import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { AuthenticationStore } from "./providers/auth.store.js";
import { JwtAuth } from "./providers/jwt-auth.provider.js";
import { SessionAuth } from "./providers/session-auth.provider.js";
import { Role } from "./entities/role.entity.js";
import { User } from "./entities/user.entity.js";
import { Session } from "./entities/session.entity.js";
import { RefreshToken } from "./entities/refresh-token.entity.js";
import { EmailToken } from "./entities/email-token.entity.js";

import { AuthPolicy } from "./auth.policy.js";
import type { Request, Response, NextFunction } from "express";

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([User, Session, RefreshToken, EmailToken, Role]),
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
          issuer: `http://${config.getOrThrow<string>("BASE_URL")}`,
          audience: "jwt", // подумать, нужен ли
        },
        emailVerification: {
          url: `http://${config.getOrThrow<string>("BASE_URL")}/api/users/verify`,
        },
        passwordReset: {
          url: `http://${config.getOrThrow<string>("BASE_URL")}/reset-password`,
        },
      }),
    }),

    AuthorizationModule.forRoot({
      policies: [AuthPolicy],
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, SessionAuth, JwtAuth, AuthenticationStore],
  exports: [AuthService],
})
export class AuthModule implements OnModuleInit, NestModule {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
  ) {}

  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((req: Request, _res: Response, next: NextFunction) => {
        const header = req.headers.authorization;

        if (header?.startsWith("Token ")) {
          req.headers.authorization = `Bearer ${header.slice(6)}`;
        }

        next();
      })
      .forRoutes(AuthController);
  }

  async onModuleInit() {
    const roles = [
      { id: "author", title: "Автор" },
      { id: "moderator", title: "Модератор" },
      { id: "superadmin", title: "Администратор" },
    ] as const;

    for (const { id, title } of roles) {
      await this.roleRepository.upsert(
        {
          id,
          title,
        },
        { conflictPaths: ["id"] },
      );
    }
  }
}
