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

  // it("Create article with tags /api/articles (POST)", async () => {
  //   const uid = 1;

  //   await articleRepository.clear();
  //   await userRepository.clear({ cascade: true });
  //   await app.init();
  // });

  it("creates, reads, updates, and deletes an article", async () => {
    const register = await request(app.getHttpServer()).post("/api/users").send({
      user: {
        username: "article_author",
        email: "article_author@test.com",
        password: "password123",
        role: "author",
      },
    });
    const token = register.body.user.token;

    const created = await request(app.getHttpServer())
      .post("/api/articles")
      .set("Authorization", "Bearer " + token)
      .send({
        article: {
          title: "How to train your dragon",
          description: "Ever wonder how?",
          body: "You have to believe",
          tagList: ["dragons", "training"],
        },
      });

    expect(created.status).toBe(201);
    expect(created.body.article).toMatchObject({
      title: "How to train your dragon",
      slug: "how-to-train-your-dragon",
      description: "Ever wonder how?",
      body: "You have to believe",
      tagList: ["dragons", "training"],
      favorited: false,
      favoritesCount: 0,
      author: { username: "article_author" },
    });
    expect(created.body.article.createdAt).toEqual(expect.any(String));
    expect(created.body.article.updatedAt).toEqual(expect.any(String));

    const slug = created.body.article.slug;
    const read = await request(app.getHttpServer()).get(
      "/api/articles/" + slug,
    );
    expect(read.status).toBe(200);
    expect(read.body.article.body).toBe("You have to believe");

    const updated = await request(app.getHttpServer())
      .put("/api/articles/" + slug)
      .set("Authorization", "Bearer " + token)
      .send({ article: { title: "Did you train your dragon?" } });
    expect(updated.status).toBe(200);
    expect(updated.body.article.slug).toBe("did-you-train-your-dragon");
    expect(updated.body.article.description).toBe("Ever wonder how?");

    const deleted = await request(app.getHttpServer())
      .delete("/api/articles/" + updated.body.article.slug)
      .set("Authorization", "Bearer " + token);
    expect(deleted.status).toBe(204);

    const missing = await request(app.getHttpServer()).get(
      "/api/articles/" + updated.body.article.slug,
    );
    expect(missing.status).toBe(404);
  });

  it("keeps duplicate titles addressable with unique slugs", async () => {
    const register = await request(app.getHttpServer()).post("/api/users").send({
      user: {
        username: "duplicate_author",
        email: "duplicate_author@test.com",
        password: "password123",
        role: "author",
      },
    });
    const token = register.body.user.token;
    const body = {
      article: {
        title: `Test Article ${uid}`,
        description: "Test description",
        body: "Test body content",
        tagList: [`d_${uid}`, `t_${uid}`],
      },
    };

    const expectedResponse = {
      article: {
        title: `Test Article ${uid}`,
        description: "Test description",
        body: "Test body content",
        tagList: [`d_${uid}`, `t_${uid}`],
        author: {
          username: `art_${uid}`,
        },
      },
    };

    await registerHelper(app, uid);
    const loginResponse = await loginHelper(app, uid);
    const token = loginResponse.body.token;

    const response = await request(app.getHttpServer())
      .post("/api/articles")
      .set("Authorization", `Token ${token}`)
      .send(body);

    expect(response.statusCode).toBe(201);
    expect(response.body).toMatchObject(expectedResponse);

    assert.isString(response.body.createdAt);
    expect(response.body.createdAt).toEqual(
      expect.stringMatching(/^\\d{4}-\\d{2}-\\d{2}T/),
    );

    const first = await request(app.getHttpServer())
      .post("/api/articles")
      .set("Authorization", "Bearer " + token)
      .send(body);
    
    const second = await request(app.getHttpServer())
      .post("/api/articles")
      .set("Authorization", "Bearer " + token)
      .send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.article.slug).toBe("duplicate-title-2");
  });

  afterEach(async () => {
    await app.close();
  });
});