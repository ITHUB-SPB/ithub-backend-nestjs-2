import {
  INestApplication,
  ClassSerializerInterceptor,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { type Repository } from 'typeorm';
import { expect } from 'vitest';

import { Article } from '../src/articles/entities/article.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { Role } from '../src/auth/entities/role.entity.js';
import { User } from '../src/auth/entities/user.entity.js';
import { CommentsModule } from '../src/comments/comments.module.js';
import { Comment } from '../src/comments/entities/comment.entity.js';
import { MailModule } from '../src/mail/mail.module.js';

describe('CommentsController (e2e)', () => {
  let app: INestApplication<App>;

  const TEST_UID = 100;
  const TEST_ARTICLE_SLUG = 'test-e2e-article';

  let token: string;

  beforeEach(async () => {
    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({ 
            isGlobal: true,
          envFilePath: [
            '.env.local',
          ]
         }),
          AuthModule,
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
            entities: [User, Comment, Article, Role],
          }),
          TypeOrmModule.forFeature([Article, Comment, User, Role]),
        ],
      }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );

    await app.init();

    const userRepository = app.get<Repository<User>>(
      getRepositoryToken(User),
    );
    const commentRepository = app.get<Repository<Comment>>(
      getRepositoryToken(Comment),
    );
    const articleRepository = app.get<Repository<Article>>(
      getRepositoryToken(Article),
    );
    const roleRepository = app.get<Repository<Role>>(
      getRepositoryToken(Role),
    );

    await userRepository.clear({ cascade: true });
    await articleRepository.clear({ cascade: true });
    await commentRepository.clear({ cascade: true });
    await roleRepository.clear({ cascade: true });

    await roleRepository.save({ id: 'author', title: 'Автор' });

    const bcrypt = await import('bcrypt');
    const hashedPassword = await bcrypt.hash('password123', 10);

    const user = await userRepository.save({
      username: `auth_${TEST_UID}`,
      email: `auth_${TEST_UID}@test.com`,
      password: hashedPassword,
      emailVerified: true,
      role: { id: 'author' } as Role,
      bio: '',
      image: 'default-avatar.png',
    });

    const configService = app.get(ConfigService);
    const secret = configService.getOrThrow('JWT_SECRET');

    token = jwt.sign(
      {
        sub: user.id,
        id: user.id,
        email: user.email,
        username: user.username,
      },
      secret,
      {
        expiresIn: '15m',
        issuer: 'http://localhost:3000',
        audience: 'jwt',
      },
    );

    const article = articleRepository.create({
      title: 'Test Article',
      description: 'Test description',
      body: 'Test body',
      slug: TEST_ARTICLE_SLUG,
      author: user!,
    });

    await articleRepository.save(article);
  });

  it('POST /api/articles/:slug/comments пост комма', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ comment: { body: 'тест комм' } })
      .expect(201);

    expect(res.body.comment.body).toBe('тест комм');
    expect(res.body.comment.slug).toBe(TEST_ARTICLE_SLUG);
    expect(res.body.comment.author.username).toBe(`auth_${TEST_UID}`);
  });

  it('GET /api/articles/:slug/comments гет коммов', async () => {
    await request(app.getHttpServer())
      .post(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ comment: { body: 'комм гет' } });

    const res = await request(app.getHttpServer())
      .get(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
      .expect(200);

    expect(res.body.comments).toBeInstanceOf(Array);
    expect(res.body.comments.length).toBe(1);
    expect(res.body.comments[0].body).toBe('комм гет');
  });

  it('DELETE /api/articles/:slug/comments/:id удаление', async () => {
    const createRes = await request(app.getHttpServer())
      .post(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ comment: { body: 'удаленный комм' } });

    const id = createRes.body.comment.id;

    await request(app.getHttpServer())
      .delete(`/api/articles/${TEST_ARTICLE_SLUG}/comments/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const getRes = await request(app.getHttpServer())
      .get(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
      .expect(200);

    expect(getRes.body.comments.length).toBe(0);
  });
});
