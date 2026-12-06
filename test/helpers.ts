import { Test } from '@nestjs/testing';
import {
  INestApplication,
  UnprocessableEntityException,
  ValidationPipe,
} from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { Article } from '../src/articles/entities/article.entity.js';
import { User } from '../src/auth/entities/user.entity.js';
import { Session } from '../src/auth/entities/session.entity.js';
import { RefreshToken } from '../src/auth/entities/refresh-token.entity.js';
import { EmailToken } from '../src/auth/entities/email-token.entity.js';
import { MailService } from '../src/mail/mail.service.js';

export type TestApp = INestApplication<App>;

export type UserCredentials = {
  username: string;
  email: string;
  password: string;
};

export async function createTestApp(): Promise<TestApp> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (validationErrors: ValidationError[]) => {
        const errors: Record<string, string[]> = {};

        const addErrors = (items: ValidationError[]) => {
          for (const item of items) {
            if (item.children?.length) {
              addErrors(item.children);
              continue;
            }

            const message =
              item.value === '' ||
              item.value === null ||
              item.value === undefined
                ? "can't be blank"
                : (Object.values(item.constraints ?? {})[0] ??
                  'is invalid');
            errors[item.property] ??= [];
            if (!errors[item.property].includes(message)) {
              errors[item.property].push(message);
            }
          }
        };

        addErrors(validationErrors);
        return new UnprocessableEntityException({ errors });
      },
    }),
  );
  await app.init();

  return app as TestApp;
}

export async function resetDatabase(app: TestApp): Promise<void> {
  const articleRepository = app.get<Repository<Article>>(
    getRepositoryToken(Article),
  );
  const userRepository = app.get<Repository<User>>(
    getRepositoryToken(User),
  );
  const sessionRepository = app.get<Repository<Session>>(getRepositoryToken(Session));
  const refreshTokenRepository = app.get<Repository<RefreshToken>>(getRepositoryToken(RefreshToken));
  const emailTokenRepository = app.get<Repository<EmailToken>>(getRepositoryToken(EmailToken));

  await articleRepository.createQueryBuilder().delete().from(Article).execute();
  await sessionRepository.createQueryBuilder().delete().from(Session).execute();
  await refreshTokenRepository.createQueryBuilder().delete().from(RefreshToken).execute();
  await emailTokenRepository.createQueryBuilder().delete().from(EmailToken).execute();
  await userRepository.createQueryBuilder().delete().from(User).execute();
}

export function registerUser(
  app: TestApp,
  credentials: UserCredentials,
) {
  return request(app.getHttpServer()).post('/api/users').send({
    user: credentials,
  }).then(async (response) => {
    const verificationUrl = app.get(MailService).verificationUrl(credentials.email);
    if (response.status === 201 && verificationUrl) {
      const url = new URL(verificationUrl);
      const verification = await request(app.getHttpServer()).get(`/api/users/verify?token=${encodeURIComponent(url.searchParams.get('token') ?? '')}`);
      if (verification.status !== 200) throw new Error(`Email verification failed: ${verification.status} ${verification.text}`);
    }
    return response;
  });
}

export async function verifyEmail(app: TestApp, email: string): Promise<void> {
  const verificationUrl = app.get(MailService).verificationUrl(email);
  if (!verificationUrl) throw new Error(`No verification email for ${email}`);
  const url = new URL(verificationUrl);
  const response = await request(app.getHttpServer()).get(`/api/users/verify?token=${encodeURIComponent(url.searchParams.get('token') ?? '')}`);
  if (response.status !== 200) throw new Error(`Email verification failed: ${response.status} ${response.text}`);
}

export function loginUser(
  app: TestApp,
  credentials: Pick<UserCredentials, 'email' | 'password'>,
) {
  return request(app.getHttpServer()).post('/api/users/login').send({
    user: credentials,
  });
}

export async function registerAndGetToken(
  app: TestApp,
  credentials: UserCredentials,
): Promise<string> {
  const response = await registerUser(app, credentials);
  if (
    response.status !== 201 ||
    typeof response.body.user?.token !== 'string'
  ) {
    throw new Error(`Failed to register test user: ${response.text}`);
  }
  return response.body.user.token;
}
