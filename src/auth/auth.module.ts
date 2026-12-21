import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, InjectRepository } from '@nestjs/typeorm';
import { type Repository } from 'typeorm';

import { ArticlesPolicy } from '../articles/articles.policy.js';
import { CommentsPolicy } from '../comments/comments.policy.js';
import { Comment } from '../comments/entities/comment.entity.js';
import { AuthController } from './auth.controller.js';
import { AuthPolicy } from './auth.policy.js';
import { AuthService } from './auth.service.js';
import { EmailToken } from './entities/email-token.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { Role } from './entities/role.entity.js';
import { Session } from './entities/session.entity.js';
import { User } from './entities/user.entity.js';
import { AuthenticationStore } from './providers/auth.store.js';
import { JwtAuth } from './providers/jwt-auth.provider.js';
import { SessionAuth } from './providers/session-auth.provider.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Session,
      RefreshToken,
      EmailToken,
      Role,
      Comment,
    ]),
    AuthenticationModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const baseUrl =
          process.env.BASE_URL ||
          config.get<string>('BASE_URL') ||
          'http://localhost:3000';

        return {
          session: {
            absoluteTtl: '14d',
            idleTtl: '3d',
            cookieName: 'realworld__session',
          },
          accessToken: {
            key:
              process.env.JWT_SECRET ||
              config.get<string>('JWT_SECRET') ||
              '19581bad82493b4b4c2a2305545d0021e8cd32159a86b12d9102b495a7e90fb6',
            ttl: '15m',
            issuer: baseUrl,
            audience: 'jwt',
          },
          emailVerification: {
            url: `${baseUrl}/api/users/verify`,
          },
        };
      },
    }),
    AuthorizationModule.forRoot({
      policies: [AuthPolicy, CommentsPolicy, ArticlesPolicy],
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionAuth,
    JwtAuth,
    AuthenticationStore,
    AuthPolicy,
    ArticlesPolicy,
  ],
  exports: [AuthService],
})
export class AuthModule implements OnModuleInit {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
  ) {}

  async onModuleInit() {
    const roles = [
      { id: 'author', title: 'Автор' },
      { id: 'moderator', title: 'Модератор' },
      { id: 'superadmin', title: 'Администратор' },
    ] as const;

    await Promise.all(
      roles.map(({ id, title }) =>
        this.roleRepository.upsert(
          { id, title },
          { conflictPaths: ['id'] },
        ),
      ),
    );
  }
}