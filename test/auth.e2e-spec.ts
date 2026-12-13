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
import { Role } from "../src/auth/entities/role.entity.js";
import { Article } from "../src/articles/entities/article.entity.js";
import { Session } from "../src/auth/entities/session.entity.js";
import { Comment } from "../src/articles/entities/comment.entity.js";
import { Tag } from "../src/articles/entities/tag.entity.js";
import { RefreshToken } from "../src/auth/entities/refresh-token.entity.js";
import { EmailToken } from "../src/auth/entities/email-token.entity.js";
import { MailModule } from "../src/mail/mail.module.js";

import { loginHelper, registerHelper } from "./helpers.js";
import { CommentsModule } from "../src/articles/comment.module.js";

describe("AuthController (e2e)", () => {
    let app: INestApplication<App>;

    beforeEach(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [
                AuthModule,
                ArticlesModule,
                MailModule,
                CommentsModule,
                TypeOrmModule.forRoot({
                    type: "postgres",
                    host: "localhost",
                    port: 5431,
                    username: "postgres",
                    password: "postgres",
                    database: "dev_test_maya",
                    synchronize: true, // не забыть выключить в проде
                    dropSchema: true,
                    entities: [
                        User,
                        Article,
                        Role,
                        Session,
                        RefreshToken,
                        EmailToken,
                        Comment,
                        Tag,
                    ],
                }),
            ],
        }).compile();

        app = moduleFixture.createNestApplication();
        app.useGlobalInterceptors(
            new ClassSerializerInterceptor(app.get(Reflector)),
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
        const userRepository = app.get<Repository<User>>(
            getRepositoryToken(User),
        );

        await userRepository.update(
            { email: `auth_${uid}@test.com` },
            { emailVerified: true },
        );
        const loginResponse = await loginHelper(app, uid);

        const token = loginResponse.body.user.token;

        const response = await request(app.getHttpServer())
            .get("/api/user")
            .set("Authorization", `Bearer ${token}`);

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
    it("GET CURRENT without token returns 401", async () => {
        const response = await request(app.getHttpServer()).get("/api/user");

        expect(response.statusCode).toBe(401);
    });
    afterEach(async () => {
        await app.close();
    });
});
