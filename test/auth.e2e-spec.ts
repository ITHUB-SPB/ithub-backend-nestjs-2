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

describe("AuthController (e2e)", () => {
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

  it("REGISTER /api/users (POST)", async () => {
    const uid = 1;

    const expectedResponse = {
      user: {
        username: `auth_${uid}`,
        email: `auth_${uid}@test.com`,
        bio: null,
        image: "default-avatar.png",
      },
    };

    const response = await registerHelper(app, uid);

    expect(response.statusCode).toBe(201);
    expect(response.body).toMatchObject(expectedResponse);

    assert.isString(response.body.user?.token);
    assert.isNotEmpty(response.body.user.token);

    assert.notExists(response.body.user?.password);
  });

  it("LOGIN BEFORE EMAIL VERIFICATION (POST)", async () => {
    const uid = 1;

    await registerHelper(app, uid);

    const response = await loginHelper(app, uid);

    expect(response.statusCode).toBe(401);
  });

  it("LOGIN AFTER EMAIL VERIFICATION (POST)", async () => {
    const uid = 1;
    const email = `auth_${uid}@test.com`;

    await registerHelper(app, uid);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update({ email }, { emailVerified: true });

    const response = await loginHelper(app, uid);

    expect(response.statusCode).toBe(200);
    expect(response.body.user.email).toBe(email);
    expect(response.body.user.token).toEqual(expect.any(String));
  });

  it("REFRESH ACCESS TOKEN (POST)", async () => {
    const uid = 1;
    const email = `auth_${uid}@test.com`;

    await registerHelper(app, uid);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update({ email }, { emailVerified: true });

    const tokenResponse = await request(app.getHttpServer())
      .post("/api/users/token")
      .send({
        user: {
          email,
          password: "password123",
        },
      });

    expect(tokenResponse.statusCode).toBe(200);
    expect(tokenResponse.body.accessToken).toEqual(expect.any(String));
    expect(tokenResponse.body.refreshToken).toEqual(expect.any(String));

    const refreshResponse = await request(app.getHttpServer())
      .post("/api/users/token/refresh")
      .send({
        refreshToken: tokenResponse.body.refreshToken,
      });

    expect(refreshResponse.statusCode).toBe(200);
    expect(refreshResponse.body.accessToken).toEqual(expect.any(String));
  });

  it("GET CURRENT USER WITH JWT (GET)", async () => {
    const uid = 1;
    const email = `auth_${uid}@test.com`;

    await registerHelper(app, uid);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update({ email }, { emailVerified: true });

    const loginResponse = await loginHelper(app, uid);

    expect(loginResponse.statusCode).toBe(200);

    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .get("/api/user")
      .set("Authorization", `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.user.email).toBe(email);
    expect(response.body.user.username).toBe(`auth_${uid}`);
  });

  it("GET CURRENT USER WITH SESSION (GET)", async () => {
    const uid = 1;
    const email = `auth_${uid}@test.com`;

    await registerHelper(app, uid);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update({ email }, { emailVerified: true });

    const agent = request.agent(app.getHttpServer());

    const loginResponse = await agent.post("/api/users/login").send({
      user: {
        email,
        password: "password123",
      },
    });

    expect(loginResponse.statusCode).toBe(200);

    const cookies = loginResponse.headers["set-cookie"];

    expect(cookies).toBeDefined();

    const sessionCookie = cookies[0].split(";")[0];

    const response = await request(app.getHttpServer())
      .get("/api/user")
      .set("Cookie", sessionCookie);

    expect(response.statusCode).toBe(200);
    expect(response.body.user.email).toBe(email);
    expect(response.body.user.username).toBe(`auth_${uid}`);
  });

  it("UPDATE USER SUCCESS (PUT)", async () => {
    const uid = 1;
    const email = `auth_${uid}@test.com`;

    await registerHelper(app, uid);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update({ email }, { emailVerified: true });

    const loginResponse = await loginHelper(app, uid);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          username: "auth_updated",
          bio: "Updated profile",
        },
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.username).toBe("auth_updated");
    expect(response.body.user.bio).toBe("Updated profile");
    expect(response.body.user.email).toBe(email);
  });

  it("UPDATE USER WITHOUT AUTH (PUT)", async () => {
    const response = await request(app.getHttpServer())
      .put("/api/user")
      .send({
        user: {
          username: "unauthorized_user",
          bio: "Should not be updated",
        },
      });

    expect(response.statusCode).toBe(401);
  });

  afterEach(async () => {
    await app.close();
  });
});
