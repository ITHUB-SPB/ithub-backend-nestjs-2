import {
  INestApplication,
  ClassSerializerInterceptor,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import {
  expect,
  describe,
  it,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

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
import { Follow } from '../src/profile/entities/follow.entity.js';
import { ProfilesModule } from '../src/profile/profiles.module.js';
import { Tag } from '../src/tags/entities/tag.entity.js';
import {
  loginHelper,
  registerHelper,
  verifyHelper,
} from './helpers.js';

vi.setConfig({ testTimeout: 30000 });

describe('ProfilesController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: [
              '.env.local',

            ],
          }),

          TypeOrmModule.forRoot({
            type: 'postgres',
            host: 'localhost',
            port: 5431,
            username: 'postgres',
            password: 'postgres',
            database: 'dev',
            synchronize: true,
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
          MailModule,
          CommentsModule,
          AuthModule,
          ProfilesModule,
        ],
      }).compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );

    const userRepository = app.get<Repository<User>>(
      getRepositoryToken(User),
    );

    await userRepository.clear({ cascade: true });

    await app.init();
  });

  afterEach(async () => {
    if (app) await app.close();
  });

  it('Get profile without auth -> 200', async () => {
    const uid = 1;

    await registerHelper(app, uid);

    const response = await request(app.getHttpServer()).get(
      `/api/profiles/auth_${uid}`,
    );

    expect(response.statusCode).toBe(200);

    expect(response.body).toEqual({
      profile: {
        username: `auth_${uid}`,
        bio: null,
        image: null,
        following: false,
      },
    });
  });

  it('Get profile with auth -> 200', async () => {
    const uidMain = 2;
    const uidCeleb = 3;

    await registerHelper(app, uidMain);
    await registerHelper(app, uidCeleb);

    const loginRes = await loginHelper(app, uidMain);
    const token = loginRes.body.user.token;

    const response = await request(app.getHttpServer())
      .get(`/api/profiles/auth_${uidCeleb}`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);

    expect(response.body).toEqual({
      profile: {
        username: `auth_${uidCeleb}`,
        bio: null,
        image: null,
        following: false,
      },
    });
  });

  it('Get unknown profile -> 404', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/profiles/unknown-user-999',
    );

    expect(response.statusCode).toBe(404);

    expect(response.body).toEqual({
      errors: {
        profile: ['not found'],
      },
    });
  });

  it('Follow and unfollow profile', async () => {
    const uidMain = 10;
    const uidCeleb = 20;

    await registerHelper(app, uidMain);
    await registerHelper(app, uidCeleb);

    const loginRes = await loginHelper(app, uidMain);
    const token = loginRes.body.user.token;

    const followRes = await request(app.getHttpServer())
      .post(`/api/profiles/auth_${uidCeleb}/follow`)
      .set('Authorization', `Bearer ${token}`);

    expect(followRes.statusCode).toBe(200);

    expect(followRes.body).toEqual({
      profile: {
        username: `auth_${uidCeleb}`,
        bio: null,
        image: null,
        following: true,
      },
    });

    const unfollowRes = await request(app.getHttpServer())
      .delete(`/api/profiles/auth_${uidCeleb}/follow`)
      .set('Authorization', `Bearer ${token}`);

    expect(unfollowRes.statusCode).toBe(200);

    expect(unfollowRes.body).toEqual({
      profile: {
        username: `auth_${uidCeleb}`,
        bio: null,
        image: null,
        following: false,
      },
    });

    const verifyRes = await request(app.getHttpServer())
      .get(`/api/profiles/auth_${uidCeleb}`)
      .set('Authorization', `Bearer ${token}`);

    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.profile.following).toBe(false);
  });

  it('Follow without auth -> 401', async () => {
    const response = await request(app.getHttpServer()).post(
      '/api/profiles/some-user/follow',
    );

    expect(response.statusCode).toBe(401);

    expect(response.body).toEqual({
      errors: {
        token: ['is missing'],
      },
    });
  });

  it('Unfollow without auth -> 401', async () => {
    const response = await request(app.getHttpServer()).delete(
      '/api/profiles/some-user/follow',
    );

    expect(response.statusCode).toBe(401);

    expect(response.body).toEqual({
      errors: {
        token: ['is missing'],
      },
    });
  });

  it('Follow unknown user with auth -> 404', async () => {
    const uid = 30;

    await registerHelper(app, uid);

    const loginRes = await loginHelper(app, uid);
    const token = loginRes.body.user.token;

    const response = await request(app.getHttpServer())
      .post('/api/profiles/unknown-guy/follow')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(404);

    expect(response.body).toEqual({
      errors: {
        profile: ['not found'],
      },
    });
  });

  it('Unfollow unknown user with auth -> 404', async () => {
    const uid = 40;

    await registerHelper(app, uid);

    const loginRes = await loginHelper(app, uid);
    const token = loginRes.body.user.token;

    const response = await request(app.getHttpServer())
      .delete('/api/profiles/unknown-guy/follow')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(404);

    expect(response.body).toEqual({
      errors: {
        profile: ['not found'],
      },
    });
  });
});
