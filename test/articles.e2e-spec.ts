import { ClassSerializerInterceptor, INestApplication } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { Reflector } from "@nestjs/core";
import { TypeOrmModule, getRepositoryToken } from "@nestjs/typeorm";
import { type Repository } from "typeorm";
import request from "supertest";
import { expect, describe, it, beforeEach, afterEach } from "vitest";
import { type App } from "supertest/types.js";

import { AuthModule } from "../src/auth/auth.module.js";
import { User } from "../src/auth/entities/user.entity.js";
import { Role } from "../src/auth/entities/role.entity.js";
import { Comment } from "../src/articles/entities/comment.entity.js";
import { Session } from "../src/auth/entities/session.entity.js";
import { RefreshToken } from "../src/auth/entities/refresh-token.entity.js";
import { EmailToken } from "../src/auth/entities/email-token.entity.js";
import { Article } from "../src/articles/entities/article.entity.js";

import { loginHelper, registerHelper } from "./helpers.js";
import { Tag } from "../src/articles/entities/tag.entity.js";
import { ArticlesModule } from "../src/articles/articles.module.js";
import { MailModule } from "../src/mail/mail.module.js";

describe("ArticlesController (e2e)", () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        AuthModule,
        ArticlesModule,
        MailModule,
        TypeOrmModule.forRoot({
          type: "postgres",
          host: "localhost",
          port: 5431,
          username: "postgres",
          password: "postgres",
          database: "dev",
          synchronize: true,
          entities: [User, Article, Tag, Role, Session, RefreshToken, EmailToken, Comment],
        }),
      ],
    }).compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));
    const articleRepository = app.get<Repository<Article>>(
      getRepositoryToken(Article),
    );

    await userRepository.clear({ cascade: true });
    await articleRepository.clear({ cascade: true });

    await app.init();
  });

  const registerUser = async (username: string) => {
    const response = await request(app.getHttpServer())
      .post('/api/users')
      .send({
        user: {
          username,
          email: `${username}@test.com`,
          password: 'password123',
          role: 'author',
        },
      });

    return response.body.user.token as string;
  };

  const createArticle = async (
    token: string,
    title = 'Test article',
    tagList: string[] = [],
  ) => {
    const response = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', 'Bearer ' + token)
      .send({
        article: {
          title,
          description: 'Test description',
          body: 'Test body',
          tagList,
        },
      });

    return response.body.article as { slug: string };
  };

  it('lists articles without authentication', async () => {
    const token = await registerUser('list_author');
    await createArticle(token, 'Listed article', ['nestjs']);

    const response = await request(app.getHttpServer()).get('/api/articles');

    expect(response.status).toBe(200);
    expect(response.body.articles).toHaveLength(1);
    expect(response.body.articles[0]).toMatchObject({
      title: 'Listed article',
      tagList: ['nestjs'],
      author: { username: 'list_author' },
    });
    expect(response.body.articles[0].body).toBeUndefined();
    expect(response.body.articlesCount).toBe(1);
  });

  it('lists articles with authentication', async () => {
    const token = await registerUser('authenticated_list_author');
    await createArticle(token, 'Authenticated listed article');

    const response = await request(app.getHttpServer())
      .get('/api/articles')
      .set('Authorization', 'Bearer ' + token);

    expect(response.status).toBe(200);
    expect(response.body.articles[0].title).toBe('Authenticated listed article');
    expect(response.body.articlesCount).toBe(1);
  });

  it('filters the article list by tag', async () => {
    const token = await registerUser('tag_list_author');
    await createArticle(token, 'Tagged article', ['nestjs']);
    await createArticle(token, 'Other article', ['typeorm']);

    const response = await request(app.getHttpServer())
      .get('/api/articles')
      .query({ tag: 'nestjs' });

    expect(response.status).toBe(200);
    expect(response.body.articles.map((article: { title: string }) => article.title))
      .toEqual(['Tagged article']);
    expect(response.body.articlesCount).toBe(1);
  });

  it('paginates newest articles and keeps the total count', async () => {
    const token = await registerUser('pagination_author');
    const first = await createArticle(token, 'Older article');
    const second = await createArticle(token, 'Newer article');

    const response = await request(app.getHttpServer())
      .get('/api/articles')
      .query({ author: 'pagination_author', limit: 1, offset: 1 });

    expect(response.status).toBe(200);
    expect(response.body.articles).toHaveLength(1);
    expect(response.body.articles[0].slug).toBe(first.slug);
    expect(response.body.articles[0].slug).not.toBe(second.slug);
    expect(response.body.articlesCount).toBe(2);
  });

  it('creates an article with tags', async () => {
    const token = await registerUser('article_author');
    const response = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', 'Bearer ' + token)
      .send({
        article: {
          title: 'How to train your dragon',
          description: 'Ever wonder how?',
          body: 'You have to believe',
          tagList: ['dragons', 'training'],
        },
      });

    expect(response.status).toBe(201);
    expect(response.body.article).toMatchObject({
      title: 'How to train your dragon',
      slug: 'how-to-train-your-dragon',
      description: 'Ever wonder how?',
      body: 'You have to believe',
      tagList: ['dragons', 'training'],
      favorited: false,
      favoritesCount: 0,
      author: { username: 'article_author' },
    });
    expect(response.body.article.createdAt).toEqual(
      expect.any(String),
    );
    expect(response.body.article.updatedAt).toEqual(
      expect.any(String),
    );
  });

  it('returns an article by slug', async () => {
    const token = await registerUser('read_author');
    const { slug } = await createArticle(token, 'Readable article');

    const response = await request(app.getHttpServer()).get(
      '/api/articles/' + slug,
    );

    expect(response.status).toBe(200);
    expect(response.body.article.slug).toBe(slug);
    expect(response.body.article.title).toBe('Readable article');
  });

  it('updates an article', async () => {
    const token = await registerUser('update_author');
    const { slug } = await createArticle(
      token,
      'Article before update',
    );

    const response = await request(app.getHttpServer())
      .put('/api/articles/' + slug)
      .set('Authorization', 'Bearer ' + token)
      .send({ article: { title: 'Did you train your dragon?' } });
    expect(response.status).toBe(200);
    expect(response.body.article.slug).toBe(
      'did-you-train-your-dragon',
    );
    expect(response.body.article.description).toBe(
      'Test description',
    );
  });

  it('deletes an article', async () => {
    const token = await registerUser('delete_author');
    const { slug } = await createArticle(token, 'Article to delete');

    const response = await request(app.getHttpServer())
      .delete('/api/articles/' + slug)
      .set('Authorization', 'Bearer ' + token);

    expect(response.status).toBe(204);
  });

  it('keeps duplicate titles addressable with unique slugs', async () => {
    const token = await registerUser('duplicate_author');
    const body = {
      article: {
        title: 'Duplicate title',
        description: 'description',
        body: 'body',
      },
    };

    const first = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', 'Bearer ' + token)
      .send(body);
    const second = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', 'Bearer ' + token)
      .send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.article.slug).toBe('duplicate-title-2');
  });

  it('rejects unauthenticated article creation', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/articles')
      .send({
        article: {
          title: 'title',
          description: 'description',
          body: 'body',
        },
      });
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated article updates', async () => {
    const response = await request(app.getHttpServer())
      .put('/api/articles/missing')
      .send({ article: { body: 'body' } });
    expect(response.status).toBe(401);
  });

  it('rejects unauthenticated article deletion', async () => {
    const response = await request(app.getHttpServer()).delete(
      '/api/articles/missing',
    );
    expect(response.status).toBe(401);
  });

  it('returns not found for an unknown article slug', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/articles/missing',
    );
    expect(response.status).toBe(404);
    expect(response.body.errors.article).toEqual(['not found']);
  });

  afterEach(async () => {
    await app.close();
  });
});
