import {
  INestApplication,
  ClassSerializerInterceptor,
  UnprocessableEntityException,
  ValidationPipe,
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
            synchronize: true, // не забыть выключить в проде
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

  // ---------------- ОШИБКИ РЕГИСТРАЦИИ (3 балла) ----------------

  describe('REGISTER errors /api/users (POST)', () => {
    it('422: пустой username', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/users')
        .send({
          user: {
            username: '',
            email: 'empty_username@test.com',
            password: 'password123',
          },
        });

      expect(response.statusCode).toBe(422);
      expect(response.body).toEqual({
        errors: {
          username: ["can't be blank"],
        },
      });
    });

    it('422: пустой email', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/users')
        .send({
          user: {
            username: 'empty_email',
            email: '',
            password: 'password123',
          },
        });

      expect(response.statusCode).toBe(422);
      expect(response.body).toEqual({
        errors: {
          email: ["can't be blank"],
        },
      });
    });

    it('422: пустой password', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/users')
        .send({
          user: {
            username: 'empty_password',
            email: 'empty_password@test.com',
            password: '',
          },
        });

      expect(response.statusCode).toBe(422);
      expect(response.body).toEqual({
        errors: {
          password: ["can't be blank"],
        },
      });
    });

    it('422: невалидный email', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/users')
        .send({
          user: {
            username: 'bad_email',
            email: 'not-an-email',
            password: 'password123',
          },
        });

      expect(response.statusCode).toBe(422);
      expect(response.body).toEqual({
        errors: {
          email: ['is invalid'],
        },
      });
    });

    it('422: занятый email', async () => {
      const uid = 1;
      await registerHelper(app, uid);

      const response = await request(app.getHttpServer())
        .post('/api/users')
        .send({
          user: {
            username: 'another_user',
            email: `auth_${uid}@test.com`,
            password: 'password123',
          },
        });

      expect(response.statusCode).toBe(422);
      expect(response.body).toEqual({
        errors: {
          email: ['has already been taken'],
        },
      });
    });
  });

  // ---------------- ОШИБКИ ЛОГИНА (2 балла) ----------------

  describe('LOGIN errors /api/users/login (POST)', () => {
    it('422: пустой email', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/users/login')
        .send({
          user: {
            email: '',
            password: 'password123',
          },
        });

      expect(response.statusCode).toBe(422);
      expect(response.body).toEqual({
        errors: {
          email: ["can't be blank"],
        },
      });
    });

    it('422: пустой password', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/users/login')
        .send({
          user: {
            email: 'auth_1@test.com',
            password: '',
          },
        });

      expect(response.statusCode).toBe(422);
      expect(response.body).toEqual({
        errors: {
          password: ["can't be blank"],
        },
      });
    });

    it('422: невалидный email', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/users/login')
        .send({
          user: {
            email: 'not-an-email',
            password: 'password123',
          },
        });

      expect(response.statusCode).toBe(422);
      expect(response.body).toEqual({
        errors: {
          email: ['is invalid'],
        },
      });
    });

    it('401: несуществующий пользователь', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/users/login')
        .send({
          user: {
            email: 'no_such_user@test.com',
            password: 'password123',
          },
        });

      expect(response.statusCode).toBe(401);
    });

    it('401: неверный пароль', async () => {
      const uid = 1;
      await registerHelper(app, uid);

      const response = await request(app.getHttpServer())
        .post('/api/users/login')
        .send({
          user: {
            email: `auth_${uid}@test.com`,
            password: 'wrong-password',
          },
        });

      expect(response.statusCode).toBe(401);
    });
  });

  afterEach(async () => {
    await app.close();
  });
});