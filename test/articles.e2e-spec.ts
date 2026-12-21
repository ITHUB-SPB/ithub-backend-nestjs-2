import {
  ClassSerializerInterceptor,
  INestApplication,
  ValidationPipe,
  UnprocessableEntityException
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { type App } from 'supertest/types.js';
import { type Repository } from 'typeorm';
import { expect, describe, it, beforeEach, afterEach } from 'vitest';


import { ArticlesModule } from '../src/articles/articles.module.js';
import { Article } from '../src/articles/entities/article.entity.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { EmailToken } from '../src/auth/entities/email-token.entity.js';
import { RefreshToken } from '../src/auth/entities/refresh-token.entity.js';
import { Role } from '../src/auth/entities/role.entity.js';
import { Session } from '../src/auth/entities/session.entity.js';
import { User } from '../src/auth/entities/user.entity.js';
import { Comment } from '../src/comments/entities/comment.entity.js';
import { MailModule } from '../src/mail/mail.module.js';
// import { loginHelper, registerHelper } from './helpers.js';
import { Tag } from '../src/tags/entities/tag.entity.js';
import { ConfigModule } from '@nestjs/config';

describe('ArticlesController (e2e)', () => {
  let app: INestApplication<App>;
  let userRepository: Repository<User>;
  let roleRepository: Repository<Role>;
  let articleRepository: Repository<Article>;

  beforeEach(async () => {
    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [
          AuthModule,
          ArticlesModule,
          MailModule,
          ConfigModule.forRoot({ 
            isGlobal: true, 
            envFilePath: [
              '.env.local', 
            ] 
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
              Tag,
              Role,
              Session,
              RefreshToken,
              EmailToken,
              Comment,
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

    userRepository = app.get<Repository<User>>(
      getRepositoryToken(User),
    );
    roleRepository = app.get<Repository<Role>>(
      getRepositoryToken(Role),
    );
    articleRepository = app.get<Repository<Article>>(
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

  async function registerTestUser(username: string) {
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

    expect(response.status).toBe(201);

    return {
      token: response.body.user.token as string,
      email: `${username}@test.com`,
    };
  }

  async function assignRole(email: string, roleId: Role['id']) {
    const user = await userRepository.findOne({
      where: { email },
      relations: { role: true },
    });

    expect(user).not.toBeNull();

    const role = await roleRepository.findOneByOrFail({
      id: roleId,
    });

    user!.role = role;

    await userRepository.save(user!);
  }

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

    const response = await request(app.getHttpServer()).get(
      '/api/articles',
    );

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
    expect(response.body.articles[0].title).toBe(
      'Authenticated listed article',
    );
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
    expect(
      response.body.articles.map(
        (article: { title: string }) => article.title,
      ),
    ).toEqual(['Tagged article']);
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

  it('allows only moderators and superadmins to view draft articles', async () => {
    const author = await registerTestUser('draft_author');
    const moderator = await registerTestUser('draft_moderator');
    const superadmin = await registerTestUser('draft_superadmin');

    await assignRole(moderator.email, 'moderator');
    await assignRole(superadmin.email, 'superadmin');

    const created = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', `Bearer ${author.token}`)
      .send({
        article: {
          title: 'Draft visibility test',
          description: 'Testing draft access',
          body: 'This article is not published',
          tagList: ['testing'],
        },
      });

    expect(created.status).toBe(201);
    expect(created.body.article.isPublished).toBe(false);

    const slug = created.body.article.slug;

    const publicRead = await request(app.getHttpServer()).get(
      `/api/articles/${slug}`,
    );

    expect(publicRead.status).toBe(404);

    const authorRead = await request(app.getHttpServer())
      .get(`/api/articles/${slug}/moderation`)
      .set('Authorization', `Bearer ${author.token}`);

    expect(authorRead.status).toBe(403);

    const moderatorRead = await request(app.getHttpServer()) //модератор может смотреть черновики
      .get(`/api/articles/${slug}/moderation`)
      .set('Authorization', `Bearer ${moderator.token}`);

    expect(moderatorRead.status).toBe(200);
    expect(moderatorRead.body.article.isPublished).toBe(false);

    const superadminRead = await request(app.getHttpServer())
      .get(`/api/articles/${slug}/moderation`) //суперадмин может смотреть черновик
      .set('Authorization', `Bearer ${superadmin.token}`);

    expect(superadminRead.status).toBe(200);
    expect(superadminRead.body.article.isPublished).toBe(false);
  });

  it('allows moderators to publish articles and resets publication after author update', async () => {
    const author = await registerTestUser('publish_author');
    const moderator = await registerTestUser('publish_moderator');

    await assignRole(moderator.email, 'moderator');

    const created = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', `Bearer ${author.token}`)
      .send({
        article: {
          title: 'Article for publication',
          description: 'Publication test',
          body: 'Article body',
          tagList: ['testing'],
        },
      });

    expect(created.status).toBe(201);

    const slug = created.body.article.slug;

    const authorPublish = await request(app.getHttpServer()) //автор не может публиковать статьи
      .patch(`/api/articles/${slug}/moderation`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({
        article: {
          isPublished: true,
        },
      });

    expect(authorPublish.status).toBe(403);

    const published = await request(app.getHttpServer())
      .patch(`/api/articles/${slug}/moderation`)
      .set('Authorization', `Bearer ${moderator.token}`)
      .send({
        article: {
          isPublished: true,
        },
      });

    expect(published.status).toBe(200);
    expect(published.body.article.isPublished).toBe(true);

    const publicRead = await request(app.getHttpServer()).get(
      `/api/articles/${slug}`,
    ); //опубликованная статья в общем доступе

    expect(publicRead.status).toBe(200);
    expect(publicRead.body.article.isPublished).toBe(true);

    const updated = await request(app.getHttpServer())
      .put(`/api/articles/${slug}`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({
        article: {
          title: 'Updated article after publication',
        },
      });

    expect(updated.status).toBe(200);
    expect(updated.body.article.isPublished).toBe(false);

    const updatedSlug = updated.body.article.slug;

    const hiddenAgain = await request(app.getHttpServer()) //после редакции статья снова скрыта
      .get(`/api/articles/${updatedSlug}`);

    expect(hiddenAgain.status).toBe(404);

    const moderatorRead = await request(app.getHttpServer()) //модер может видеть черновик
      .get(`/api/articles/${updatedSlug}/moderation`)
      .set('Authorization', `Bearer ${moderator.token}`);

    expect(moderatorRead.status).toBe(200);
    expect(moderatorRead.body.article.isPublished).toBe(false);
  });

  it('allows superadmin to change article publication status', async () => {
    const author = await registerTestUser('superadmin_author');
    const superadmin = await registerTestUser('superadmin_user');

    await assignRole(superadmin.email, 'superadmin');

    const created = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', `Bearer ${author.token}`)
      .send({
        article: {
          title: 'Superadmin publication test',
          description: 'Testing superadmin permissions',
          body: 'Article body',
          tagList: ['testing'],
        },
      });

    expect(created.status).toBe(201);

    const slug = created.body.article.slug;

    const published = await request(app.getHttpServer())
      .patch(`/api/articles/${slug}/moderation`)
      .set('Authorization', `Bearer ${superadmin.token}`)
      .send({
        article: {
          isPublished: true,
        },
      });

    expect(published.status).toBe(200);
    expect(published.body.article.isPublished).toBe(true);

    const publicRead = await request(app.getHttpServer()).get(
      `/api/articles/${slug}`,
    );

    expect(publicRead.status).toBe(200);
  });

  it('creates, updates, and deletes a draft article', async () => {
    const register = await request(app.getHttpServer())
      .post('/api/users')
      .send({
        user: {
          username: 'article_author',
          email: 'article_author@test.com',
          password: 'password123',
          role: 'author',
        },
      });

    expect(register.status).toBe(201);

    const token = register.body.user.token;

    const created = await request(app.getHttpServer())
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

    expect(created.status).toBe(201);
    expect(created.body.article).toMatchObject({
      title: 'How to train your dragon',
      slug: 'how-to-train-your-dragon',
      description: 'Ever wonder how?',
      body: 'You have to believe',
      tagList: ['dragons', 'training'],
      isPublished: false,
      favorited: false,
      favoritesCount: 0,
      author: { username: 'article_author' },
    });

    const slug = created.body.article.slug;

    const read = await request(app.getHttpServer()).get(
      //черновик не доступен публично
      '/api/articles/' + slug,
    );

    expect(read.status).toBe(404);

    const updated = await request(app.getHttpServer()) //автор редачит статью
      .put('/api/articles/' + slug)
      .set('Authorization', 'Bearer ' + token)
      .send({ article: { title: 'Did you train your dragon?' } });

    expect(updated.status).toBe(200);
    expect(updated.body.article.slug).toBe(
      'did-you-train-your-dragon',
    );
    expect(updated.body.article.description).toBe('Ever wonder how?');
    expect(updated.body.article.isPublished).toBe(false);

    const deleted = await request(app.getHttpServer()) //и удаляет
      .delete('/api/articles/' + updated.body.article.slug)
      .set('Authorization', 'Bearer ' + token);

    expect(deleted.status).toBe(204);

    const missing = await request(app.getHttpServer()).get(
      '/api/articles/' + updated.body.article.slug,
    );

    expect(missing.status).toBe(404);
  });

  it('does not allow authors to publish articles through regular update', async () => {
    const author = await registerTestUser('put_author');

    const created = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', `Bearer ${author.token}`)
      .send({
        article: {
          title: 'Article update security test',
          description: 'Testing publication restrictions',
          body: 'Article body',
          tagList: ['testing'],
        },
      });

    expect(created.status).toBe(201);
    expect(created.body.article.isPublished).toBe(false);

    const slug = created.body.article.slug;

    const updated = await request(app.getHttpServer())
      .put(`/api/articles/${slug}`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({
        article: {
          title: 'Trying to publish through PUT',
          isPublished: true,
        },
      });

    expect(updated.status).toBe(200);

    expect(updated.body.article.isPublished).toBe(false);

    const publicRead = await request(app.getHttpServer()) //публичный доступ запрещён
      .get(`/api/articles/${updated.body.article.slug}`);

    expect(publicRead.status).toBe(404);
  });

  it('rejects article creation with empty required fields → 422', async () => {
    const token = await registerUser('validation_author');

    const response = await request(app.getHttpServer())
      .post('/api/articles')
      .set('Authorization', 'Bearer ' + token)
      .send({
        article: {
          title: '',
          description: '',
          body: '',
        },
      });

    expect(response.status).toBe(422);
    expect(response.body.errors).toBeDefined();
    expect(response.body.errors.title).toContain("can't be blank");
    expect(response.body.errors.description).toContain("can't be blank");
    expect(response.body.errors.body).toContain("can't be blank");
  });

  it('returns 404 when deleting a missing article slug', async () => {
    const token = await registerUser('delete_missing_author');

    const response = await request(app.getHttpServer())
      .delete('/api/articles/does-not-exist')
      .set('Authorization', 'Bearer ' + token);

    expect(response.status).toBe(404);
  });

  afterEach(async () => {
    if (app) await app.close();
  });
});
