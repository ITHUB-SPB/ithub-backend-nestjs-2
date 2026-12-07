import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { TokenService } from '@nestjs/authentication';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, type QueryRunner, type Repository } from 'typeorm';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ArticlesModule } from '../src/articles/articles.module.js';
import { Tag } from '../src/articles/entities/tag.entity.js';
import { TagsService } from '../src/articles/tags.service.js';
import { User } from '../src/auth/entities/user.entity.js';
import { MailModule } from '../src/mail/mail.module.js';

describe('GET /api/tags', () => {
  const schema = 'tags_' + randomUUID().replaceAll('-', '');
  let app: INestApplication;
  let runner: QueryRunner;
  let tagRepository: Repository<Tag>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [() => ({ JWT_SECRET: 'tags-e2e-test-only-signing-key-12345' })],
        }),
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: 'localhost',
          port: Number(process.env.TEST_DATABASE_PORT ?? 5431),
          username: 'postgres',
          password: 'postgres',
          database: 'tags_test',
          autoLoadEntities: true,
          schema,
          retryAttempts: 1,
        }),
        ArticlesModule,
        MailModule,
      ],
    }).compile();

    app = module.createNestApplication();
    const db = app.get(DataSource);
    runner = db.createQueryRunner();
    await runner.createSchema(schema);
    await db.synchronize();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    tagRepository = app.get<Repository<Tag>>(getRepositoryToken(Tag));
  });

  beforeEach(async () => {
    await tagRepository.clear();
  });

  afterAll(async () => {
    try {
      await runner?.dropSchema(schema, true, true);
    } finally {
      await runner?.release();
      await app?.close();
    }
  });

  it('Вернутся теги из таблицы без токена', async () => {
    await tagRepository.insert({ text: 'nestjs' });

    await request(app.getHttpServer())
      .get('/api/tags')
      .expect(200)
      .expect({ tags: ['nestjs'] });
  });

  it('добавляет только недостающие теги', async () => {
    const tags = app.get(TagsService);
    await tags.addMissing(['h_1']);
    await tags.addMissing(['h_1', 't_1', 't_1']);

    const response = await request(app.getHttpServer()).get('/api/tags').expect(200);
    expect(response.body.tags.sort()).toEqual(['h_1', 't_1']);
  });

  it('returns all unique tags', async () => {
    const users = app.get<Repository<User>>(getRepositoryToken(User));
    const author = await users.save({
      username: 'art_1',
      email: 'art_1@test.com',
      password: 'unused',
      emailVerified: true,
    });
    const { accessToken } = await app.get(TokenService).issue(author.id, { method: 'password' });
    const createArticle = (title: string, tagList: string[]) =>
      request(app.getHttpServer())
        .post('/api/articles')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ article: { title, description: 'For tags', body: 'Article body', tagList } })
        .expect(201);

    await createArticle('Tag Article 1', ['h_1', 't_1']);
    await createArticle('Another tagged article', ['h_1']);

    const response = await request(app.getHttpServer()).get('/api/tags').expect(200);
    expect(response.body).toEqual({ tags: expect.any(Array) });
    expect(response.body.tags.sort()).toEqual(['h_1', 't_1']);
  });
});
