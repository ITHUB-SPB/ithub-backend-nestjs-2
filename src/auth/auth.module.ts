import { Module, OnModuleInit, forwardRef } from "@nestjs/common";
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
import { UsersRepository } from "./repositories/users.repository.js";
import {
  PasswordResetMail,
  PasswordResetMailer,
} from "./password-reset.mailer.js";
import { AuthPolicy } from "./auth.policy.js";
import { MailModule } from "../mail/mail.module.js";

@Module({
  imports: [
    ConfigModule,
    forwardRef(() => MailModule),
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
          issuer: `http://${config.getOrThrow("BASE_URL")}`,
          audience: "jwt",
        },
        emailVerification: {
          url: `http://${config.getOrThrow("BASE_URL")}/api/users/verify`,
        },
        passwordReset: {
          url: `http://${config.getOrThrow("BASE_URL")}/reset-password`,
          ttl: "1h",
        },
      }),
    }),
    AuthorizationModule.forRoot({ policies: [] }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionAuth,
    JwtAuth,
    AuthenticationStore,
    UsersRepository,
    PasswordResetMail,
    PasswordResetMailer,
    AuthPolicy,
  ],
  exports: [AuthService, UsersRepository],
})
export class AuthModule implements OnModuleInit {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
  ) {}

  onModuleInit() {
    const roles = [
      { id: "author", title: "Автор" },
      { id: "moderator", title: "Модератор" },
      { id: "superadmin", title: "Администратор" },
    ] as const;

    for (const { id, title } of roles) {
      this.roleRepository.upsert(
        {
          id,
          title,
        },
        { conflictPaths: ["id"] },
      );
    }
  }
}
