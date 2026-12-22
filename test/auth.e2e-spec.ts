import {
  INestApplication,
  ClassSerializerInterceptor,
  UnprocessableEntityException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { expect, assert } from 'vitest';
import type { Repository } from 'typeorm';

import { ArticlesModule } from '../src/articles/articles.module.js';
import { Article } from '../src/articles/entities/article.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { EmailToken } from '../src/auth/entities/email-token.entity.js';
import { RefreshToken } from '../src/auth/entities/refresh-token.entity.js';
import { Role } from '../src/auth/entities/role.entity.js';
import { Session } from '../src/auth/entities/session.entity.js';
import { User } from '../src/auth/entities/user.entity.js';
import { CommentsModule } from '../src/comments/comments.module.js';
import { Comment } from '../src/comments/entities/comment.entity.js';
import { MailModule } from '../src/mail/mail.module.js';
import { Tag } from '../src/tags/entities/tag.entity.js';
import { loginHelper, registerHelper } from './helpers.js';

describe('AuthController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [
          AuthModule,
          ArticlesModule,
          MailModule,
          CommentsModule,
          TypeOrmModule.forRoot({
            type: 'postgres',
            host: 'localhost',
            port: 5431,
            username: 'postgres',
            password: 'postgres',
            database: 'dev',
            synchronize: true,
            dropSchema: true,
            entities: [
              User,
              Article,
              Role,
              Session,
              RefreshToken,
              EmailToken,
              Comment,
              Tag,
            ],
          }),
        ],
      }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        exceptionFactory: (validationErrors) => {
          const errors: Record<string, string[]> = {};

          const collect = (items: typeof validationErrors) => {
            for (const error of items) {
              if (error.constraints) {
                errors[error.property] = Object.values(
                  error.constraints,
                );
              }
              if (error.children?.length) collect(error.children);
            }
          };

          collect(validationErrors);
          return new UnprocessableEntityException({ errors });
        },
      }),
    );

    await app.init();
  });

  const verifyUser = async (uid: number) => {
    const userRepository = app.get<Repository<User>>(
      getRepositoryToken(User),
    );
    const user = await userRepository.findOneByOrFail({
      email: `auth_${uid}@test.com`,
    });
    const tokenRepo = app.get<Repository<EmailToken>>(
      getRepositoryToken(EmailToken),
    );
    const record = await tokenRepo.findOneByOrFail({
      userId: user.id,
      purpose: 'email-verification',
    });
    await request(app.getHttpServer()).get(
      `/api/users/verify?token=${record.id}`,
    );
    return user;
  };

  it('REGISTER /api/users (POST)', async () => {
    const uid = 1;
    const response = await registerHelper(app, uid);

    expect(response.statusCode).toBe(201);
    assert.isString(response.body.user?.token);
    assert.isNotEmpty(response.body.user.token);
    assert.notExists(response.body.user?.password);
  });

  it('LOGIN до подтверждения почты -> 401', async () => {
    const uid = 2;
    await registerHelper(app, uid);
    const response = await loginHelper(app, uid);
    expect(response.statusCode).toBe(401);
  });

  it('LOGIN после подтверждения почты -> 200', async () => {
    const uid = 3;
    await registerHelper(app, uid);
    await verifyUser(uid);
    const response = await loginHelper(app, uid);
    expect(response.statusCode).toBe(200);
  });

  it('GET /api/user через JWT Bearer', async () => {
    const uid = 4;
    await registerHelper(app, uid);
    await verifyUser(uid);
    const login = await loginHelper(app, uid);
    const token = login.body.user.token;

    const response = await request(app.getHttpServer())
      .get('/api/user')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.user.email).toBe(`auth_${uid}@test.com`);
  });

  it('GET /api/user через сессионный cookie', async () => {
    const uid = 5;
    await registerHelper(app, uid);
    await verifyUser(uid);
    const loginRes = await request(app.getHttpServer())
      .post('/api/users/login')
      .send({
        user: {
          email: `auth_${uid}@test.com`,
          password: 'password123',
        },
      });

    const cookies = loginRes.headers['set-cookie'];
    expect(cookies).toBeDefined();

    const response = await request(app.getHttpServer())
      .get('/api/user')
      .set('Cookie', cookies);

    expect(response.statusCode).toBe(200);
    expect(response.body.user.email).toBe(`auth_${uid}@test.com`);
  });

  it('POST /api/users/token + refresh', async () => {
    const uid = 6;
    await registerHelper(app, uid);
    await verifyUser(uid);

    const tokensResponse = await request(app.getHttpServer())
      .post('/api/users/token')
      .send({
        user: {
          email: `auth_${uid}@test.com`,
          password: 'password123',
        },
      });

    expect(tokensResponse.statusCode).toBe(200);
    expect(tokensResponse.body.accessToken).toBeDefined();
    expect(tokensResponse.body.refreshToken).toBeDefined();

    const refreshResponse = await request(app.getHttpServer())
      .post('/api/users/token/refresh')
      .send({ refreshToken: tokensResponse.body.refreshToken });

    expect(refreshResponse.statusCode).toBe(200);
    expect(refreshResponse.body.accessToken).toBeDefined();
  });

  it('PUT /api/user — обновляет данные', async () => {
    const uid = 7;
    await registerHelper(app, uid);
    await verifyUser(uid);
    const login = await loginHelper(app, uid);
    const token = login.body.user.token;

    const response = await request(app.getHttpServer())
      .put('/api/user')
      .set('Authorization', `Bearer ${token}`)
      .send({
        user: {
          bio: 'I like to skateboard',
          image: 'https://i.stack.imgur.com/xHWG8.jpg',
        },
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.bio).toBe('I like to skateboard');
    expect(response.body.user.image).toBe(
      'https://i.stack.imgur.com/xHWG8.jpg',
    );
  });

  it('PUT /api/user — ошибка занятого email', async () => {
    const uid1 = 8;
    const uid2 = 9;
    await registerHelper(app, uid1);
    await registerHelper(app, uid2);
    await verifyUser(uid2);

    const login = await loginHelper(app, uid2);
    const token = login.body.user.token;

    const response = await request(app.getHttpServer())
      .put('/api/user')
      .set('Authorization', `Bearer ${token}`)
      .send({
        user: {
          email: `auth_${uid1}@test.com`,
        },
      });

    expect(response.statusCode).toBe(422);
    expect(response.body.errors?.email).toEqual([
      'has already been taken',
    ]);
  });

  it('POST /api/users/forgot-password -> 200', async () => {
    const uid = 10;
    await registerHelper(app, uid);

    const response = await request(app.getHttpServer())
      .post('/api/users/forgot-password')
      .send({ user: { email: `auth_${uid}@test.com` } });

    expect(response.statusCode).toBe(200);
  });

  afterEach(async () => {
    await app.close();
  });
});