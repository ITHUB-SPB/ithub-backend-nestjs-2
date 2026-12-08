import { INestApplication } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { TypeOrmModule, getRepositoryToken } from "@nestjs/typeorm";
import { type Repository } from "typeorm";
import request from "supertest";
import { describe, it, beforeEach, afterEach, expect } from "vitest";
import { type App } from "supertest/types.js";

import { AuthModule } from "../src/auth/auth.module.js";
import { User } from "../src/auth/entities/user.entity.js";
import { Role } from "../src/auth/entities/role.entity.js";
import { Session } from "../src/auth/entities/session.entity.js";
import { RefreshToken } from "../src/auth/entities/refresh-token.entity.js";
import { EmailToken } from "../src/auth/entities/email-token.entity.js";
import { Article } from "../src/articles/entities/article.entity.js";
import { Tag } from "../src/articles/entities/tag.entity.js";
import { ArticlesModule } from "../src/articles/articles.module.js";
import { MailModule } from "../src/mail/mail.module.js";
import { Comment } from "../src/articles/entities/comment.entity.js";

describe("Articles errors (e2e)", () => {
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

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));
    const articleRepository = app.get<Repository<Article>>(
      getRepositoryToken(Article),
    );
    await articleRepository.clear();
    await userRepository.clear({ cascade: true });
    await app.init();
  });

  it("rejects unauthenticated article mutations and unknown slugs", async () => {
    const create = await request(app.getHttpServer())
      .post("/api/articles")
      .send({ article: { title: "title", description: "description", body: "body" } });
    expect(create.status).toBe(401);

    const update = await request(app.getHttpServer())
      .put("/api/articles/missing")
      .send({ article: { body: "body" } });
    expect(update.status).toBe(401);

    const remove = await request(app.getHttpServer())
      .delete("/api/articles/missing");
    expect(remove.status).toBe(401);

    const read = await request(app.getHttpServer()).get(
      "/api/articles/missing",
    );
    expect(read.status).toBe(404);
    expect(read.body.errors.article).toEqual(["not found"]);
  });

  afterEach(async () => {
    await app.close();
  });
});