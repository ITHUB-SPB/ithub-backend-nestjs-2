import { Module, OnModuleInit } from '@nestjs/common';
import { TypeOrmModule, InjectRepository } from '@nestjs/typeorm';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { Repository } from 'typeorm';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthenticationStore } from './providers/auth.store.js';
import { JwtAuth } from './providers/jwt-auth.provider.js';
import { SessionAuth } from './providers/session-auth.provider.js';
import { AuthPolicy } from './auth.policy.js';
import { Role } from './entities/role.entity.js';
import { User } from './entities/user.entity.js';
import { Session } from './entities/session.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { EmailToken } from './entities/email-token.entity.js';
import { MailModule } from '../mail/mail.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Session, RefreshToken, EmailToken, Role]),
    MailModule,
    AuthenticationModule.forRoot({
      session: { absoluteTtl: '14d', idleTtl: '3d', cookieName: 'realworld__session' },
      accessToken: {
        key: process.env.JWT_SECRET ?? '19581bad82493b4b4c2a2305545d0021e8cd32159a86b12d9102b495a7e90fb',
        ttl: '15m',
        issuer: baseUrl(),
        audience: 'realworld',
      },
      refreshToken: { ttl: '30d', absoluteTtl: '90d' },
      emailVerification: { url: `${baseUrl()}/api/users/verify` },
    }),
    AuthorizationModule.forRoot({ policies: [AuthPolicy] }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthenticationStore, JwtAuth, SessionAuth, AuthPolicy],
  exports: [AuthService],
})
export class AuthModule implements OnModuleInit {
  constructor(@InjectRepository(Role) private readonly roleRepository: Repository<Role>) {}

  async onModuleInit(): Promise<void> {
    for (const role of [
      { id: 'author', title: 'Author' },
      { id: 'moderator', title: 'Moderator' },
      { id: 'superadmin', title: 'Administrator' },
    ] as const) {
      await this.roleRepository.upsert(role, { conflictPaths: ['id'] });
    }
  }
}

function baseUrl(): string {
  const configured = process.env.BASE_URL ?? 'localhost:3000';
  return /^https?:\/\//i.test(configured) ? configured.replace(/\/$/, '') : `http://${configured.replace(/\/$/, '')}`;
}
