import { Test, TestingModule } from "@nestjs/testing";
import { Reflector } from "@nestjs/core";
import {
  INestApplication,
  ClassSerializerInterceptor,
  ValidationPipe,
} from "@nestjs/common";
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
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        errorHttpStatusCode: 422,
      }),
    );
    await app.init();
  });

  it("REGISTER /api/users (POST)", async () => {
    const uid = 1;

    const expectedResponse = {
      user: {
        username: `auth_${uid}`,
        email: `auth_${uid}@test.com`,
        bio: null,
        image: null,
      },
    };

    const response = await registerHelper(app, uid);

    expect(response.statusCode).toBe(201);
    expect(response.body).toMatchObject(expectedResponse);

    assert.isString(response.body.user?.token);
    assert.isNotEmpty(response.body.user.token);

    assert.notExists(response.body.user?.password);
  });

  it("REGISTER WITHOUT ROLE (POST)", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "auth_no_role",
          email: "auth_no_role@test.com",
          password: "password123",
        },
      });

    expect(response.statusCode).toBe(201);
    expect(response.body.user.image).toBeNull();

    expect(Object.keys(response.body)).toEqual(["user"]);

    expect(Object.keys(response.body.user).sort()).toEqual(
      ["username", "email", "bio", "image", "token"].sort(),
    );
  });

  it("REGISTER WITH INVALID EMAIL (POST)", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "invalid_email_user",
          email: "wrong-email",
          password: "password123",
        },
      });

    expect(response.statusCode).toBe(422);
    expect(response.body).toEqual({
      errors: {
        email: ["is invalid"],
      },
    });
  });

  it("REGISTER DUPLICATE EMAIL (POST)", async () => {
    await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "user_one",
          email: "duplicate@test.com",
          password: "password123",
        },
      });

    const response = await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "user_two",
          email: "duplicate@test.com",
          password: "password123",
        },
      });

    expect(response.statusCode).toBe(409);
  });

  it("REGISTER DUPLICATE USERNAME (POST)", async () => {
    await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "same_username",
          email: "first@test.com",
          password: "password123",
        },
      });

    const response = await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "same_username",
          email: "second@test.com",
          password: "password123",
        },
      });

    expect(response.statusCode).toBe(409);
  });

  it("LOGIN WITHOUT EMAIL VERIFICATION (POST)", async () => {
    const uid = 1;

    await registerHelper(app, uid);

    const response = await loginHelper(app, uid);

    expect(response.statusCode).toBe(200);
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
    expect(response.body).toEqual({
      errors: {
        token: ["is missing"],
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("REGISTER EMPTY USERNAME (POST)", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "",
          email: "empty_name@test.com",
          password: "password123",
        },
      });

    expect(response.statusCode).toBe(422);
  });

  it("REGISTER EMPTY PASSWORD (POST)", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "empty_password",
          email: "empty_password@test.com",
          password: "",
        },
      });

    expect(response.statusCode).toBe(422);
  });

  it("LOGIN INVALID EMAIL (POST)", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/users/login")
      .send({
        user: {
          email: "wrong-email",
          password: "password123",
        },
      });

    expect(response.statusCode).toBe(422);
    expect(response.body).toEqual({
      errors: {
        email: ["is invalid"],
      },
    });
  });

  it("LOGIN WRONG PASSWORD (POST)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const response = await request(app.getHttpServer())
      .post("/api/users/login")
      .send({
        user: {
          email: "auth_1@test.com",
          password: "wrongpassword",
        },
      });

    expect(response.statusCode).toBe(401);
    expect(response.body).toEqual({
      errors: {
        credentials: ["invalid"],
      },
    });
  });

  it("GET CURRENT USER WITHOUT TOKEN (GET)", async () => {
    const response = await request(app.getHttpServer()).get("/api/user");

    expect(response.statusCode).toBe(401);
    expect(response.body).toEqual({
      errors: {
        token: ["is missing"],
      },
    });
  });

  it("UPDATE EMPTY BIO TO NULL (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: { bio: "My biography" },
      });

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: { bio: "" },
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.bio).toBeNull();

    const currentUser = await request(app.getHttpServer())
      .get("/api/user")
      .set("Authorization", `Bearer ${token}`);

    expect(currentUser.body.user.bio).toBeNull();
  });

  it("UPDATE EMPTY IMAGE TO NULL (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          image: "https://example.com/avatar.jpg",
        },
      });

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: { image: "" },
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.image).toBeNull();

    const currentUser = await request(app.getHttpServer())
      .get("/api/user")
      .set("Authorization", `Bearer ${token}`);

    expect(currentUser.body.user.image).toBeNull();
  });

  it("UPDATE BIO AND IMAGE TO NULL (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          bio: "My biography",
          image: "https://example.com/avatar.jpg",
        },
      });

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          bio: null,
          image: null,
        },
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.bio).toBeNull();
    expect(response.body.user.image).toBeNull();

    const currentUser = await request(app.getHttpServer())
      .get("/api/user")
      .set("Authorization", `Bearer ${token}`);

    expect(currentUser.body.user.bio).toBeNull();
    expect(currentUser.body.user.image).toBeNull();
  });

  it("UPDATE SHORT PASSWORD (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          password: "short7c",
        },
      });

    expect(response.statusCode).toBe(422);
  });

  it("UPDATE EMPTY EMAIL (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          email: "",
        },
      });

    expect(response.statusCode).toBe(422);
  });

  it("UPDATE NULL EMAIL (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          email: null,
        },
      });

    expect(response.statusCode).toBe(422);
  });

  it("UPDATE NULL USERNAME (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          username: null,
        },
      });

    expect(response.statusCode).toBe(422);
  });

  it("UPDATE NULL PASSWORD (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          password: null,
        },
      });

    expect(response.statusCode).toBe(422);
  });

  it("UPDATE 64 CHARACTER PASSWORD (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Bearer ${token}`)
      .send({
        user: {
          password: "a".repeat(64),
        },
      });

    expect(response.statusCode).toBe(200);
  });

  it("REGISTER EMPTY EMAIL (POST)", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/users")
      .send({
        user: {
          username: "empty_email_user",
          email: "",
          password: "password123",
        },
      });

    expect(response.statusCode).toBe(422);
    expect(response.body.errors.email[0]).toBe("can't be blank");
  });

  it("LOGIN EMPTY EMAIL (POST)", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/users/login")
      .send({
        user: {
          email: "",
          password: "password123",
        },
      });
    console.log("EMPTY EMAIL:", response.body);

    expect(response.statusCode).toBe(422);
    expect(response.body.errors.email[0]).toBe("can't be blank");
  });

  it("LOGIN EMPTY PASSWORD (POST)", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/users/login")
      .send({
        user: {
          email: "auth_1@test.com",
          password: "",
        },
      });
    console.log("EMPTY PASSWORD:", response.body);

    expect(response.statusCode).toBe(422);
    expect(response.body.errors.password[0]).toBe("can't be blank");
  });

  it("GET CURRENT USER WITH TOKEN HEADER (GET)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .get("/api/user")
      .set("Authorization", `Token ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.user.email).toBe("auth_1@test.com");
  });

  it("UPDATE EMPTY USERNAME (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));
    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Token ${token}`)
      .send({ user: { username: "" } });

    expect(response.statusCode).toBe(422);
    expect(response.body.errors.username[0]).toBe("can't be blank");
  });

  it("UPDATE INVALID EMAIL (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));
    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Token ${token}`)
      .send({ user: { email: "wrong-email" } });

    expect(response.statusCode).toBe(422);
    expect(response.body.errors.email[0]).toBe("is invalid");
  });

  it("UPDATE EMPTY PASSWORD (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));
    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Token ${token}`)
      .send({ user: { password: "" } });

    expect(response.statusCode).toBe(422);
    expect(response.body.errors.password[0]).toBe("can't be blank");
  });

  it("UPDATE USERNAME AND EMAIL PERSISTED (PUT)", async () => {
    await registerHelper(app, 1);

    const userRepository = app.get<Repository<User>>(getRepositoryToken(User));

    await userRepository.update(
      { email: "auth_1@test.com" },
      { emailVerified: true },
    );

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Token ${token}`)
      .send({
        user: {
          username: "auth_1_upd",
          email: "auth_1_upd@test.com",
        },
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.username).toBe("auth_1_upd");
    expect(response.body.user.email).toBe("auth_1_upd@test.com");

    const updatedToken = response.body.user.token;

    const currentUser = await request(app.getHttpServer())
      .get("/api/user")
      .set("Authorization", `Token ${updatedToken}`);

    expect(currentUser.statusCode).toBe(200);
    expect(currentUser.body.user.username).toBe("auth_1_upd");
    expect(currentUser.body.user.email).toBe("auth_1_upd@test.com");
  });

  it("LOGIN IMMEDIATELY AFTER REGISTRATION (POST)", async () => {
    const registerResponse = await registerHelper(app, 1);

    expect(registerResponse.statusCode).toBe(201);

    const loginResponse = await loginHelper(app, 1);

    expect(loginResponse.statusCode).toBe(200);
    expect(loginResponse.body.user.email).toBe("auth_1@test.com");
    expect(loginResponse.body.user.token).toEqual(expect.any(String));
  });

  it("LOGIN AFTER PASSWORD CHANGE (POST)", async () => {
    await registerHelper(app, 1);

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const updateResponse = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Token ${token}`)
      .send({
        user: {
          password: "newpassword123",
        },
      });

    expect(updateResponse.statusCode).toBe(200);

    const oldPasswordResponse = await loginHelper(app, 1);

    expect(oldPasswordResponse.statusCode).toBe(401);

    const newPasswordResponse = await request(app.getHttpServer())
      .post("/api/users/login")
      .send({
        user: {
          email: "auth_1@test.com",
          password: "newpassword123",
        },
      });

    expect(newPasswordResponse.statusCode).toBe(200);
    expect(newPasswordResponse.body.user.email).toBe("auth_1@test.com");
    expect(newPasswordResponse.body.user.token).toEqual(expect.any(String));
  });

  it("UPDATE 8 CHARACTER PASSWORD (PUT)", async () => {
    await registerHelper(app, 1);

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Token ${token}`)
      .send({
        user: {
          password: "bonjour1",
        },
      });

    expect(response.statusCode).toBe(200);

    const newLoginResponse = await request(app.getHttpServer())
      .post("/api/users/login")
      .send({
        user: {
          email: "auth_1@test.com",
          password: "bonjour1",
        },
      });

    expect(newLoginResponse.statusCode).toBe(200);
  });

  it("UPDATE IMAGE PERSISTED (PUT)", async () => {
    await registerHelper(app, 1);

    const loginResponse = await loginHelper(app, 1);
    const token = loginResponse.body.user.token;

    const response = await request(app.getHttpServer())
      .put("/api/user")
      .set("Authorization", `Token ${token}`)
      .send({
        user: {
          image: "https://example.com/photo.jpg",
        },
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.image).toBe("https://example.com/photo.jpg");

    const currentUser = await request(app.getHttpServer())
      .get("/api/user")
      .set("Authorization", `Token ${token}`);

    expect(currentUser.statusCode).toBe(200);
    expect(currentUser.body.user.image).toBe("https://example.com/photo.jpg");
  });

  afterEach(async () => {
    await app.close();
  });
});
