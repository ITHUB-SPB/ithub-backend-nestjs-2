import { Module, ClassSerializerInterceptor } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR, APP_GUARD, Reflector } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import {
  ThrottlerGuard,
  ThrottlerModule,
  minutes,
} from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule, LocalDisk } from '@nestjs/storage';
import { join } from 'node:path';

import { AppController } from './app.controller.js';
import { ArticlesModule } from './articles/articles.module.js';
import { Article } from './articles/entities/article.entity.js';
import { AuthModule } from './auth/auth.module.js';
import { EmailToken } from './auth/entities/email-token.entity.js';
import { RefreshToken } from './auth/entities/refresh-token.entity.js';
import { Role } from './auth/entities/role.entity.js';
import { Session } from './auth/entities/session.entity.js';
import { User } from './auth/entities/user.entity.js';
import { CommentsModule } from './comments/comments.module.js';
import { Comment } from './comments/entities/comment.entity.js';
import { BanGuard } from './common/ban.guard.js';
import { MailModule } from './mail/mail.module.js';
import { Follow } from './profile/entities/follow.entity.js';
import { ProfilesModule } from './profile/profiles.module.js';
import { Tag } from './tags/entities/tag.entity.js';
import { TagsModule } from './tags/tags.module.js';

const configuredBaseUrl = process.env.BASE_URL;
const storagePublicUrl = configuredBaseUrl?.startsWith('http://') || configuredBaseUrl?.startsWith('https://')
  ? configuredBaseUrl
  : 'http://localhost:3000';

export const { ObserveModule, ObserveInstrument } =
  createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    ThrottlerModule.forRoot({
      skipIf: () => process.env.NODE_ENV === 'test' || process.env.VITEST === 'true',
      throttlers: [
        {
          name: 'default',
          ttl: minutes(1),
          limit: 100,
          blockDuration: minutes(10),
        },
      ],
    }),
    StorageModule.forRoot({
      default: 'local',
      disks: {
        local: new LocalDisk({
          root: join(process.cwd(), 'uploads'),
          publicUrl: storagePublicUrl + '/uploads',
        }),
      },
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more вЂ” out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'ithub-backend-nestjs-2',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.getOrThrow('DATABASE_HOST'),
        port: Number(config.getOrThrow('DATABASE_PORT')),
        username: config.getOrThrow('DATABASE_USER'),
        password: config.getOrThrow('DATABASE_PASSWORD'),
        database: config.getOrThrow('DATABASE_DB'),
        synchronize: true, // РЅРµ Р·Р°Р±С‹С‚СЊ РІС‹РєР»СЋС‡РёС‚СЊ РІ РїСЂРѕРґРµ
        entities: [
          User,
          Article,
          Role,
          Session,
          RefreshToken,
          EmailToken,
          Comment,
          Tag,
          Follow,
        ],
      }),
    }),
    AuthModule,
    ProfilesModule,
    ArticlesModule,
    TagsModule,
    CommentsModule,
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
    { provide: APP_GUARD, useClass: BanGuard },
  ],
  controllers: [AppController],
})
export class AppModule {}
