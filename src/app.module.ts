import {
  Module,
  ClassSerializerInterceptor,
  Catch,
  ArgumentsHost,
  ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import {
  APP_INTERCEPTOR,
  APP_GUARD,
  APP_FILTER,
  Reflector,
} from "@nestjs/core";
import { createObserveModule } from "@nestjs/observe";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ConfigModule, ConfigService } from "@nestjs/config";
import {
  ThrottlerGuard,
  ThrottlerModule,
  minutes,
  normalizeIp,
} from "@nestjs/throttler";

import { AppController } from "./app.controller.js";

import { AuthModule } from "./auth/auth.module.js";
import { ArticlesModule } from "./articles/articles.module.js";
import { MailModule } from "./mail/mail.module.js";

import { Role } from "./auth/entities/role.entity.js";
import { User } from "./auth/entities/user.entity.js";
import { Session } from "./auth/entities/session.entity.js";
import { RefreshToken } from "./auth/entities/refresh-token.entity.js";
import { EmailToken } from "./auth/entities/email-token.entity.js";
import { Article } from "./articles/entities/article.entity.js";

import { AuthController } from "./auth/auth.controller.js";

import { StorageModule, LocalDisk } from "@nestjs/storage";

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Catch(HttpException)
class ValidationExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();

    const status = exception.getStatus();

    if (status === 401) {
      const request = host.switchToHttp().getRequest();

      if (request.path === "/api/users/login") {
        response.status(401).json({
          errors: {
            credentials: ["invalid"],
          },
        });
        return;
      }

      const body = exception.getResponse() as {
        errorCode?: string;
      };

      response.status(401).json({
        errors: {
          token: [
            body.errorCode === "missing_credentials"
              ? "is missing"
              : "is invalid",
          ],
        },
      });
      return;
    }

    if (status !== 422) {
      response.status(status).json(exception.getResponse());
      return;
    }

    const body = exception.getResponse() as {
      message?: string[];
    };

    const errors: Record<string, string[]> = {};

    for (const message of body.message ?? []) {
      const match = message.match(/^user\.([^.]+)\.(.+)$/);

      if (match) {
        const field = match[1];
        const description = match[2];

        if (!errors[field]) {
          errors[field] = [];
        }

        if (description === "can't be blank") {
          errors[field].unshift(description);
        } else {
          errors[field].push(description);
        }
      }
    }

    if (Object.keys(errors).length === 0) {
      response.status(422).json(exception.getResponse());
      return;
    }

    response.status(422).json({ errors });
  }
}
@Module({
  imports: [
    ConfigModule.forRoot({ ignoreEnvFile: true }),

    StorageModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        default: "avatars",
        disks: {
          avatars: new LocalDisk({
            root: "storage/avatars",
            publicUrl: `http://${config.getOrThrow<string>("BASE_URL")}/api/avatars`,
          }),
        },
      }),
    }),

    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: "default",
          ttl: minutes(1),
          limit: 100,
          blockDuration: minutes(10),
        },
        {
          name: "auth",
          ttl: minutes(1),
          limit: 10,
          blockDuration: minutes(10),
          skipIf: (context) =>
            process.env.NODE_ENV === "test" ||
            context.getClass() !== AuthController,
        },
      ],
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? "YOUR_APP_KEY",
      appSecret: process.env.OBSERVE_APP_SECRET ?? "YOUR_APP_SECRET",
      serviceId: "ithub-backend-nestjs-2",
    }),
    AuthModule,
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: "postgres",
        host: config.getOrThrow("DATABASE_HOST"),
        port: Number(config.getOrThrow("DATABASE_PORT")),
        username: config.getOrThrow("DATABASE_USER"),
        password: config.getOrThrow("DATABASE_PASSWORD"),
        database: config.getOrThrow("DATABASE_DB"),
        synchronize: true, // не забыть выключить в проде
        entities: [User, Article, Role, Session, RefreshToken, EmailToken],
      }),
    }),
    ArticlesModule,
    MailModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      inject: [Reflector],
      useFactory: (reflector: Reflector) => {
        return new ClassSerializerInterceptor(reflector, {
          enableImplicitConversion: false,
          excludeExtraneousValues: true,
        });
      },
    },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    {
      provide: APP_FILTER,
      useClass: ValidationExceptionFilter,
    },
  ],
  controllers: [AppController],
})
export class AppModule {}
