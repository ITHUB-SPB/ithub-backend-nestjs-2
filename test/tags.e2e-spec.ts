import { TokenService } from '@nestjs/authentication';
import {
  ClassSerializerInterceptor,
  type INestApplication,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { type Repository } from 'typeorm';
import { beforeEach, describe, expect, it } from 'vitest';

import { ArticlesModule } from '../src/articles/articles.module.js';
import { Article } from '../src/articles/entities/article.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { RefreshToken } from '../src/auth/entities/refresh-token.entity.js';
import { Role } from '../src/auth/entities/role.entity.js';
import { User } from '../src/auth/entities/user.entity.js';
import { Comment } from '../src/comments/entities/comment.entity.js';
import { MailModule } from '../src/mail/mail.module.js';
import { Tag } from '../src/tags/entities/tag.entity.js';
import { TagsService } from '../src/tags/tags.service.js';

describe('TagsController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true, 
          envFilePath: [
            '.env.local', 
          ],
          load: [
            () => ({
              JWT_SECRET: 'tags-e2e-test-only-signing-key-12345',
            }),
          ],
        }),
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: 'localhost',
          port: 5431,
          username: 'postgres',
          password: 'postgres',
          database: 'dev',
          entities: [User, Article, Tag, Role, Comment, RefreshToken],
          retryAttempts: 1,
          synchronize: true,
        }),
        AuthModule,
        ArticlesModule,
        MailModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );

    const tagsRepository = app.get<Repository<Tag>>(
      getRepositoryToken(Tag),
    );
    const usersRepository = app.get<Repository<User>>(
      getRepositoryToken(User),
    );

    await tagsRepository.clear({ cascade: true });
    await usersRepository.clear({ cascade: true });

    await app.init();
  });

  it('Вернутся теги из таблицы без токена', async () => {
    const tagsRepository = app.get<Repository<Tag>>(
      getRepositoryToken(Tag),
    );
    await tagsRepository.insert({ text: 'nestjs' });

    await request(app.getHttpServer())
      .get('/api/tags')
      .expect(200)
      .expect({ tags: ['nestjs'] });
  });

  it('добавляет только недостающие теги', async () => {
    const tags = app.get(TagsService);

    await tags.addMissing(['h_1']);
    await tags.addMissing(['h_1', 't_1', 't_1']);

    const response = await request(app.getHttpServer())
      .get('/api/tags')
      .expect(200);

    expect(response.body.tags.sort()).toEqual(['h_1', 't_1']);
  });

  it('добавляет в каталог теги ранее сохранённых статей', async () => {
    const tagsRepository = app.get<Repository<Tag>>(
      getRepositoryToken(Tag),
    );
    const articlesRepository = app.get<Repository<Article>>(
      getRepositoryToken(Article),
    );
    const usersRepository = app.get<Repository<User>>(
      getRepositoryToken(User),
    );

    const author = await usersRepository.save({
      username: 'legacy',
      email: 'legacy@test.com',
      password: 'unused',
    });

    await articlesRepository.save({
      author,
      title: 'Legacy',
      slug: 'legacy',
      description: '',
      body: '',
      tagList: ['existing', 'legacy', 'legacy'],
    });

    await tagsRepository.insert({ text: 'existing' });
    await app.get(TagsService).onApplicationBootstrap();

    expect((await app.get(TagsService).findAll()).sort()).toEqual([
      'existing',
      'legacy',
    ]);
  });

  it('сохраняет и обновляет теги каждой статьи независимо', async () => {
    const usersRepository = app.get<Repository<User>>(
      getRepositoryToken(User),
    );

    const author = await usersRepository.save({
      username: 'art_1',
      email: 'art_1@test.com',
      password: 'unused',
      emailVerified: true,
    });

    const { accessToken } = await app
      .get(TokenService)
      .issue(author.id, { method: 'password' });

    const createArticle = (title: string, tagList: string[]) =>
      request(app.getHttpServer())
        .post('/api/articles')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          article: {
            title,
            description: 'For tags',
            body: 'Article body',
            tagList,
          },
        })
        .expect(201);

    const first = await createArticle('Tag Article 1', [
      'h_1',
      't_1',
      'h_1',
    ]);

    expect(first.body.article.tagList).toEqual(['h_1', 't_1']);

    const second = await createArticle('Another tagged article', [
      'h_1',
    ]);

    const response = await request(app.getHttpServer())
      .get('/api/tags')
      .expect(200);

    expect(response.body).toEqual({ tags: expect.any(Array) });
    expect(response.body.tags.sort()).toEqual(['h_1', 't_1']);

    const firstUrl = '/api/articles/' + first.body.article.slug;
    const secondUrl = '/api/articles/' + second.body.article.slug;

    const update = (fields: { title?: string; tagList?: string[] }) =>
      request(app.getHttpServer())
        .put(firstUrl)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ article: fields });

    const replaced = await update({
      tagList: ['t_1', 'new', 'new'],
    }).expect(200);

    expect(replaced.body.article.tagList).toEqual(['t_1', 'new']);

    const preserved = await update({
      title: first.body.article.title,
    }).expect(200);

    expect(preserved.body.article.tagList).toEqual(['t_1', 'new']);

    const cleared = await update({ tagList: [] }).expect(200);
    expect(cleared.body.article.tagList).toEqual([]);

    await request(app.getHttpServer())
      .delete(firstUrl)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(204);

    const other = await request(app.getHttpServer())
      .get(secondUrl)
      .expect(200);

    expect(other.body.article.tagList).toEqual(['h_1']);

    const catalog = await request(app.getHttpServer())
      .get('/api/tags')
      .expect(200);

    expect(catalog.body.tags.sort()).toEqual(['h_1', 'new', 't_1']);
  });
});
