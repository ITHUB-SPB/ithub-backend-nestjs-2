import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { getRepositoryToken } from "@nestjs/typeorm";
import { type Repository } from "typeorm";
import request from "supertest";
import { expect, assert, vi } from "vitest";
import { App } from "supertest/types.js";

import { AppModule } from "../src/app.module.js";
import { User } from "../src/auth/entities/user.entity.js";
import { Article } from "../src/articles/entities/article.entity.js";
import { VerifyMailProvider } from "../src/mail/mail.service.js";
import { ValidationExceptionFilter } from "../src/main.js";
import { loginHelper, registerHelper } from "./helpers.js";

describe("AuthController (e2e)", () => {
    let app: INestApplication<App>;

    beforeEach(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication();

        app.useGlobalPipes(
            new ValidationPipe({
                whitelist: true,
                transform: true,
            }),
        );

        app.useGlobalFilters(new ValidationExceptionFilter());

        const userRepository = app.get<Repository<User>>(
            getRepositoryToken(User),
        );

        const articleRepository = app.get<Repository<Article>>(
            getRepositoryToken(Article),
        );

        await articleRepository.clear({ cascade: true });
        await userRepository.clear({ cascade: true });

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

    it("LOGIN /api/users/login (POST)", async () => {
        const uid = 1;

        await registerHelper(app, uid);

        const expectedResponse = {
            user: {
                username: `auth_${uid}`,
                email: `auth_${uid}@test.com`,
                bio: null,
                image: "default-avatar.png",
            },
        };

        const response = await loginHelper(app, uid);

        expect(response.statusCode).toBe(200);
        expect(response.body).toMatchObject(expectedResponse);

        assert.isString(response.body.user?.token);
        assert.isNotEmpty(response.body.user.token);
        assert.notExists(response.body.user?.password);
    });

    it("GET CURRENT /api/user (GET)", async () => {
        const uid = 1;

        await registerHelper(app, uid);

        const loginResponse = await loginHelper(app, uid);
        const token = loginResponse.body.user.token;

        const response = await request(app.getHttpServer())
            .get("/api/user")
            .set("Authorization", `Token ${token}`);

        const expectedResponse = {
            user: {
                username: `auth_${uid}`,
                email: `auth_${uid}@test.com`,
                bio: null,
                image: "default-avatar.png",
            },
        };

        expect(response.statusCode).toBe(200);
        expect(response.body).toMatchObject(expectedResponse);

        assert.isString(response.body.user?.token);
        assert.isNotEmpty(response.body.user.token);
        assert.notExists(response.body.user?.password);
    });

    it("получение профиля пользователя", async () => {
        const uid = 6;

        const registered = await registerHelper(app, uid);
        const token = registered.body.user.token;
        const username = `auth_${uid}`;

        const response = await request(app.getHttpServer())
            .get(`/api/profiles/${username}`)
            .expect(200);

        expect(response.body).toEqual({
            profile: {
                username,
                bio: null,
                image: null,
            },
        });

        await request(app.getHttpServer())
            .get(`/api/profiles/${username}`)
            .set("Authorization", `Token ${token}`)
            .expect(200);

        await request(app.getHttpServer())
            .get("/api/profiles/unknown_user")
            .expect(404);
    });

    it.each([
        ["username", "", "can't be blank"],
        ["email", "", "can't be blank"],
        ["password", "", "can't be blank"],
        ["email", "wrong-email", "is invalid"],
    ])("ошибка регистрации: %s = %s", async (field, value, message) => {
        const user = {
            username: "testuser",
            email: "testuser@example.com",
            password: "password123",
            [field]: value,
        };

        const response = await request(app.getHttpServer())
            .post("/api/users")
            .send({ user });

        expect(response.statusCode).toBe(422);
        expect(response.body.errors[field]).toContain(message);
    });

    it("ошибка регистрации: повторяющиеся username и email", async () => {
        const uid = 7;

        await registerHelper(app, uid);

        const duplicateUsername = await request(app.getHttpServer())
            .post("/api/users")
            .send({
                user: {
                    username: `auth_${uid}`,
                    email: "another@test.com",
                    password: "password123",
                },
            });

        expect(duplicateUsername.statusCode).toBe(409);

        expect(duplicateUsername.body.errors.username).toContain(
            "has already been taken",
        );

        const duplicateEmail = await request(app.getHttpServer())
            .post("/api/users")
            .send({
                user: {
                    username: "another_user",
                    email: `auth_${uid}@test.com`,
                    password: "password123",
                },
            });

        expect(duplicateEmail.statusCode).toBe(409);

        expect(duplicateEmail.body.errors.email).toContain(
            "has already been taken",
        );
    });

    it.each([
        ["пустой email", "", "password123", 422, "email", "can't be blank"],
        [
            "пустой пароль",
            "auth_8@test.com",
            "",
            422,
            "password",
            "can't be blank",
        ],
        [
            "неверный email",
            "wrong-email",
            "password123",
            422,
            "email",
            "is invalid",
        ],
        [
            "неверный пароль",
            "auth_8@test.com",
            "wrongpassword",
            401,
            "credentials",
            "invalid",
        ],
    ])(
        "ошибка входа: %s",
        async (_, email, password, status, field, message) => {
            await registerHelper(app, 8);

            const response = await request(app.getHttpServer())
                .post("/api/users/login")
                .send({
                    user: {
                        email,
                        password,
                    },
                });

            expect(response.statusCode).toBe(status);
            expect(response.body.errors[field]).toContain(message);
        },
    );

    it("Подтверждение электронной почты", async () => {
        const mailProvider = app.get(VerifyMailProvider);
        const mailSpy = vi.spyOn(mailProvider, "send");

        const user = {
            username: "verify_test",
            email: "verify@test.com",
            password: "password123",
        };

        await request(app.getHttpServer())
            .post("/api/users")
            .send({ user })
            .expect(201);

        const loginData = {
            user: {
                email: user.email,
                password: user.password,
            },
        };

        const beforeVerification = await request(app.getHttpServer())
            .post("/api/users/login")
            .send(loginData)
            .expect(401);

        expect(beforeVerification.body.message).toBe("Email is not verified");

        expect(mailSpy).toHaveBeenCalled();

        const link = mailSpy.mock.calls[0][0];
        const url = new URL(link.url);

        await request(app.getHttpServer())
            .get(url.pathname + url.search)
            .expect(200);

        await request(app.getHttpServer())
            .post("/api/users/login")
            .send(loginData)
            .expect(200);

        mailSpy.mockRestore();
    });
    it("Обновление refresh-токена", async () => {
        await registerHelper(app, 10);

        const response = await request(app.getHttpServer())
            .post("/api/users/token")
            .send({
                user: {
                    email: "auth_10@test.com",
                    password: "password123",
                },
            })
            .expect(200);

        const { accessToken, refreshToken } = response.body;

        assert.isString(accessToken);
        assert.isNotEmpty(accessToken);
        assert.isString(refreshToken);
        assert.isNotEmpty(refreshToken);

        const refreshed = await request(app.getHttpServer())
            .post("/api/users/token/refresh")
            .send({ refreshToken })
            .expect(200);

        assert.isString(refreshed.body.accessToken);
        assert.isString(refreshed.body.refreshToken);

        expect(refreshed.body.accessToken).not.toBe(accessToken);
        expect(refreshed.body.refreshToken).not.toBe(refreshToken);

        await request(app.getHttpServer())
            .post("/api/users/token/refresh")
            .send({ refreshToken })
            .expect(401);
    });
    it("Сессионная авторизация", async () => {
        await registerHelper(app, 11);

        const response = await request(app.getHttpServer())
            .post("/api/users/login")
            .send({
                user: {
                    email: "auth_11@test.com",
                    password: "password123",
                },
            })
            .expect(200);

        const cookies = response.headers["set-cookie"];

        expect(cookies).toBeDefined();

        const cookie = (Array.isArray(cookies) ? cookies[0] : cookies).split(
            ";",
        )[0];

        await request(app.getHttpServer())
            .get("/api/user")
            .set("Cookie", cookie)
            .expect(200);

        await request(app.getHttpServer()).get("/api/user").expect(401);
    });

    it("JWT-авторизация", async () => {
        await registerHelper(app, 12);

        const response = await loginHelper(app, 12);
        const token = response.body.user.token;

        await request(app.getHttpServer())
            .get("/api/user")
            .set("Authorization", `Token ${token}`)
            .expect(200);

        await request(app.getHttpServer())
            .get("/api/user")
            .set("Authorization", "Token invalid")
            .expect(401);

        await request(app.getHttpServer()).get("/api/user").expect(401);
    });
    it("Обновление пользователя", async () => {
        await registerHelper(app, 13);

        const login = await loginHelper(app, 13);
        const token = login.body.user.token;

        const response = await request(app.getHttpServer())
            .put("/api/user")
            .set("Authorization", `Token ${token}`)
            .send({
                user: {
                    username: "updated_user",
                    bio: "New bio",
                },
            })
            .expect(200);

        expect(response.body.user.username).toBe("updated_user");
        expect(response.body.user.bio).toBe("New bio");

        const profile = await request(app.getHttpServer())
            .get("/api/user")
            .set("Authorization", `Token ${token}`)
            .expect(200);

        expect(profile.body.user.username).toBe("updated_user");
        expect(profile.body.user.bio).toBe("New bio");
    });

    it("Обновление пользователя без авторизации", async () => {
        await request(app.getHttpServer())
            .put("/api/user")
            .send({
                user: {
                    username: "updated_user",
                },
            })
            .expect(401);
    });
    afterEach(async () => {
        vi.restoreAllMocks();
        await app?.close();
    });
});
