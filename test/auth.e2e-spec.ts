import {
  INestApplication,
  ClassSerializerInterceptor,
  ValidationPipe,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { expect, assert } from 'vitest';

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
import { ConfigModule } from '@nestjs/config';

describe('AuthController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [
          AuthModule,
          ArticlesModule,
          ConfigModule.forRoot({ 
            isGlobal: true, 
            envFilePath: [
              '.env.local', 
            ] 
          }),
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

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        exceptionFactory: (validationErrors) => {
          const errors: Record<string, string[]> = {};
          const collect = (items: typeof validationErrors) => {
            for (const error of items) {
              if (error.constraints) {
                errors[error.property] = Object.values(error.constraints);
              }
              if (error.children?.length) collect(error.children);
            }
          };
          collect(validationErrors);
          return new UnprocessableEntityException({ errors });
        },
      }),
    );

    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );

    await app.init();
  });

afterEach(async () => {
    if (app) await app.close();
});


  it('REGISTER /api/users (POST)', async () => {
    const uid = 1;

    const expectedResponse = {
      user: {
        username: `auth_${uid}`,
        email: `auth_${uid}@test.com`,
        bio: null,
        image: 'default-avatar.png',
      },
    };

    const response = await registerHelper(app, uid);

    expect(response.statusCode).toBe(201);
    expect(response.body).toMatchObject(expectedResponse);

    assert.isString(response.body.user?.token);
    assert.isNotEmpty(response.body.user.token);
    assert.notExists(response.body.user?.password);
  });

  it('LOGIN /api/users/login (POST)', async () => {
    const uid = 1;

    await registerHelper(app, uid);

    const expectedResponse = {
      user: {
        username: `auth_${uid}`,
        email: `auth_${uid}@test.com`,
        bio: null,
        image: 'default-avatar.png',
      },
    };

    const response = await loginHelper(app, uid);

    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject(expectedResponse);

    assert.isString(response.body.user?.token);
    assert.isNotEmpty(response.body.user.token);
    assert.notExists(response.body.user?.password);
  });

  it('GET CURRENT /api/user (GET)', async () => {
    const uid = 1;

    await registerHelper(app, uid);
    const loginResponse = await loginHelper(app, uid);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .get('/api/user')
      .set('Authorization', `Token ${token}`);

    const expectedResponse = {
      user: {
        username: `auth_${uid}`,
        email: `auth_${uid}@test.com`,
        bio: null,
        image: 'default-avatar.png',
      },
    };

    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject(expectedResponse);

    assert.isString(response.body.user?.token);
    assert.isNotEmpty(response.body.user.token);
    assert.notExists(response.body.user?.password);
  });


  it('пустые поля 422', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/users')
      .send({ user: { username: '', email: '', password: '' } });

    expect(res.statusCode).toBe(422);
    expect(res.body.errors).toBeDefined();
  });

  it('невалидный email 422 is invalid', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/users')
      .send({
        user: {
          username: 'jacob',
          email: 'not-an-email',
          password: 'password123',
        },
      });

    expect(res.statusCode).toBe(422);
    expect(res.body.errors.email).toContain('is invalid');
  });

  it('занятый email 422 has already been taken', async () => {
    await registerHelper(app, 10);

    const res = await request(app.getHttpServer())
      .post('/api/users')
      .send({
        user: {
          username: 'other_username',
          email: 'auth_10@test.com',
          password: 'password123',
        },
      });

    expect(res.statusCode).toBe(422);
    expect(res.body.errors?.email).toContain('has already been taken');
  });


  it('несуществующий email 401/422', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/users/login')
      .send({
        user: {
          email: 'no_such_user@test.com',
          password: 'password123',
        },
      });

    expect([401, 422]).toContain(res.statusCode);
  });

  it('неверный пароль 401/422', async () => {
    await registerHelper(app, 12);

    const res = await request(app.getHttpServer())
      .post('/api/users/login')
      .send({
        user: {
          email: 'auth_12@test.com',
          password: 'wrong-password',
        },
      });

    expect([401, 422]).toContain(res.statusCode);
  });

  it('без токена 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/user');
    expect(res.statusCode).toBe(401);
  });
});