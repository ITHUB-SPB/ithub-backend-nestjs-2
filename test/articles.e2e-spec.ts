import { Test, TestingModule } from "@nestjs/testing";
import { Reflector } from "@nestjs/core";
import { INestApplication, ClassSerializerInterceptor } from "@nestjs/common";
import { TypeOrmModule, getRepositoryToken } from "@nestjs/typeorm";
import { type Repository } from "typeorm";
import request from "supertest";
import { expect, assert } from "vitest";
import { App } from "supertest/types.js";

import { ArticlesModule } from "../src/articles/articles.module.js";
import { AuthModule } from "../src/auth/auth.module.js";
import { User } from "../src/auth/entities/user.entity.js";
import { Article } from "../src/articles/entities/article.entity.js";

import { loginHelper, registerHelper } from "./helpers.js";
import { AppModule } from "../src/app.module.js";

describe("ArticlesController (e2e)", () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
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

  it("CREATE ARTICLE (POST)", async () => {
    const uid = 1;
    const email = `auth_${uid}@test.com`;

    await registerHelper(app, uid);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update({ email }, { emailVerified: true });

    const loginResponse = await loginHelper(app, uid);

    expect(loginResponse.statusCode).toBe(200);

    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .post("/api/articles")
      .set("Authorization", `Bearer ${token}`)
      .send({
        article: {
          title: "Test Article 1",
        },
      });

    expect(response.statusCode).toBe(201);
    expect(response.body.article.title).toBe("Test Article 1");
    expect(response.body.article.author.username).toBe("auth_1");
  });

  afterEach(async () => {
    await app.close();
  });
});
