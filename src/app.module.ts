import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR, Reflector } from '@nestjs/core';
import { ClassSerializerInterceptor } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AppController } from './app.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { ArticlesModule } from './articles/articles.module.js';
import { Role } from './auth/entities/role.entity.js';
import { User } from './auth/entities/user.entity.js';
import { Session } from './auth/entities/session.entity.js';
import { RefreshToken } from './auth/entities/refresh-token.entity.js';
import { EmailToken } from './auth/entities/email-token.entity.js';
import { Article } from './articles/entities/article.entity.js';
import { AuthThrottleGuard } from './auth/auth-throttle.guard.js';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DATABASE_HOST ?? 'localhost',
      port: Number(process.env.DATABASE_PORT ?? 5431),
      username: process.env.DATABASE_USER ?? 'postgres',
      password: process.env.DATABASE_PASSWORD ?? 'postgres',
      database: process.env.DATABASE_DB ?? 'dev',
      synchronize: true,
      entities: [User, Article, Role, Session, RefreshToken, EmailToken],
    }),
    AuthModule,
    ArticlesModule,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, inject: [Reflector], useFactory: (reflector: Reflector) => new ClassSerializerInterceptor(reflector, { enableImplicitConversion: false, excludeExtraneousValues: true }) },
    { provide: APP_GUARD, useClass: AuthThrottleGuard },
  ],
  controllers: [AppController],
})
export class AppModule {}
