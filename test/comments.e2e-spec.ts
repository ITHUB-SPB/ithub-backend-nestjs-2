import { Test, TestingModule } from "@nestjs/testing";
import { Reflector } from "@nestjs/core";
import { INestApplication, ClassSerializerInterceptor } from "@nestjs/common";
import { TypeOrmModule, getRepositoryToken } from "@nestjs/typeorm";
import { type Repository } from "typeorm";
import request from "supertest";
import { expect, vi } from "vitest";
import jwt from "jsonwebtoken";

import { App } from "supertest/types.js";

import { CommentsModule } from "../src/articles/comment.module.js";
import { AuthModule } from "../src/auth/auth.module.js";
import { User } from "../src/auth/entities/user.entity.js";
import { Comment } from "../src/articles/entities/comment.entity.js";
import { Article } from "../src/articles/entities/article.entity.js";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { Role } from "../src/auth/entities/role.entity.js";
import { MailModule } from "../src/mail/mail.module.js";

describe("CommentsController (e2e)", () => {
    let app: INestApplication<App>;

    const TEST_UID = 100;
    const TEST_ARTICLE_SLUG = "test-e2e-article";

    let token: string;

    beforeEach(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [
                ConfigModule.forRoot({ isGlobal: true }),
                AuthModule,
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
                    entities: [User, Comment, Article, Role],
                }),
                TypeOrmModule.forFeature([Article, Comment, User, Role]),
            ],
        }).compile();

        app = moduleFixture.createNestApplication();
        app.useGlobalInterceptors(
            new ClassSerializerInterceptor(app.get(Reflector)),
        );

        await app.init();

        const userRepository = app.get<Repository<User>>(
            getRepositoryToken(User),
        );
        const commentRepository = app.get<Repository<Comment>>(
            getRepositoryToken(Comment),
        );
        const articleRepository = app.get<Repository<Article>>(
            getRepositoryToken(Article),
        );
        const roleRepository = app.get<Repository<Role>>(
            getRepositoryToken(Role),
        );

        await userRepository.clear({ cascade: true });
        await articleRepository.clear({ cascade: true });
        await commentRepository.clear({ cascade: true });
        await roleRepository.clear({ cascade: true });

        await roleRepository.save({ id: "author", title: "Автор" });

        const bcrypt = await import("bcrypt");
        const hashedPassword = await bcrypt.hash("password123", 10);

        const user = await userRepository.save({
            username: `auth_${TEST_UID}`,
            email: `auth_${TEST_UID}@test.com`,
            password: hashedPassword,
            emailVerified: true,
            role: { id: "author" } as Role,
            bio: "",
            image: "default-avatar.png",
        });

        const configService = app.get(ConfigService);
        const secret = configService.getOrThrow("JWT_SECRET");

        token = jwt.sign(
            {
                sub: user.id,
                id: user.id,
                email: user.email,
                username: user.username,
            },
            secret,
            {
                expiresIn: "15m",
                issuer: "http://localhost:3000",
                audience: "jwt",
            },
        );

        const article = articleRepository.create({
            title: "Test Article",
            description: "Test description",
            body: "Test body",
            slug: TEST_ARTICLE_SLUG,
            author: user!,
        });

        await articleRepository.save(article);
    });

    it("POST /api/articles/:slug/comments пост комма", async () => {
        const res = await request(app.getHttpServer())
            .post(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
            .set("Authorization", `Bearer ${token}`)
            .send({ comment: { body: "тест комм" } })
            .expect(201);

        expect(res.body.comment.body).toBe("тест комм");
        expect(Object.keys(res.body)).toEqual(["comment"]);
        expect(Object.keys(res.body.comment).sort()).toEqual([
            "author",
            "body",
            "createdAt",
            "id",
            "updatedAt",
        ]);
        expect(Object.keys(res.body.comment.author).sort()).toEqual([
            "bio",
            "following",
            "image",
            "username",
        ]);
        expect(res.body.comment.author.username).toBe(`auth_${TEST_UID}`);
    });

    it("GET /api/articles/:slug/comments гет коммов", async () => {
        await request(app.getHttpServer())
            .post(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
            .set("Authorization", `Bearer ${token}`)
            .send({ comment: { body: "комм гет" } });

        const res = await request(app.getHttpServer())
            .get(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
            .expect(200);

        expect(res.body.comments).toBeInstanceOf(Array);
        expect(res.body.comments.length).toBe(1);
        expect(res.body.comments[0].body).toBe("комм гет");
    });

    it("DELETE /api/articles/:slug/comments/:id удаление", async () => {
        const createRes = await request(app.getHttpServer())
            .post(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
            .set("Authorization", `Bearer ${token}`)
            .send({ comment: { body: "удаленный комм" } });

        const id = createRes.body.comment.id;

        await request(app.getHttpServer())
            .delete(`/api/articles/${TEST_ARTICLE_SLUG}/comments/${id}`)
            .set("Authorization", `Bearer ${token}`)
            .expect(204);
        const getRes = await request(app.getHttpServer())
            .get(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
            .expect(200);

        expect(getRes.body.comments.length).toBe(0);
    });

    it("DELETE чужого комментария возвращает 403", async () => {
        const userRepository = app.get<Repository<User>>(
            getRepositoryToken(User),
        );

        const owner = await userRepository.findOneByOrFail({
            email: `auth_${TEST_UID}@test.com`,
        });

        const other = await userRepository.save({
            username: "other_user",
            email: "other_user@test.com",
            password: owner.password,
            emailVerified: true,
            role: { id: "author" } as Role,
            bio: "",
            image: "default-avatar.png",
        });

        const configService = app.get(ConfigService);
        const secret = configService.getOrThrow<string>("JWT_SECRET");

        const otherToken = jwt.sign({ sub: other.id }, secret, {
            expiresIn: "15m",
            issuer: "http://localhost:3000",
            audience: "jwt",
        });

        const created = await request(app.getHttpServer())
            .post(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                comment: {
                    body: "Защищённый комментарий",
                },
            });

        expect(created.status).toBe(201);

        const commentId = created.body.comment.id;

        const response = await request(app.getHttpServer())
            .delete(`/api/articles/${TEST_ARTICLE_SLUG}/comments/${commentId}`)
            .set("Authorization", `Bearer ${otherToken}`);

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            errors: { comment: ["forbidden"] },
        });

        const check = await request(app.getHttpServer()).get(
            `/api/articles/${TEST_ARTICLE_SLUG}/comments`,
        );

        expect(check.status).toBe(200);
        expect(check.body.comments).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: commentId,
                    body: "Защищённый комментарий",
                }),
            ]),
        );
    });
    it("POST комментария без токена возвращает 401", async () => {
        await request(app.getHttpServer())
            .post(`/api/articles/${TEST_ARTICLE_SLUG}/comments`)
            .send({ comment: { body: "Test comment" } })
            .expect(401);
    });

    it("DELETE комментария без токена возвращает 401", async () => {
        await request(app.getHttpServer())
            .delete(`/api/articles/${TEST_ARTICLE_SLUG}/comments/1`)
            .expect(401);
    });
    it("POST комментария к неизвестной статье возвращает 404", async () => {
        const response = await request(app.getHttpServer())
            .post("/api/articles/unknown-slug/comments")
            .set("Authorization", `Bearer ${token}`)
            .send({ comment: { body: "Test comment" } });

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            errors: { article: ["not found"] },
        });
    });

    it("GET комментариев неизвестной статьи возвращает 404", async () => {
        const response = await request(app.getHttpServer()).get(
            "/api/articles/unknown-slug/comments",
        );

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            errors: { article: ["not found"] },
        });
    });

    it("DELETE комментария неизвестной статьи возвращает 404", async () => {
        const response = await request(app.getHttpServer())
            .delete("/api/articles/unknown-slug/comments/99999")
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            errors: { article: ["not found"] },
        });
    });

    it("DELETE неизвестного комментария возвращает 404", async () => {
        const response = await request(app.getHttpServer())
            .delete(`/api/articles/${TEST_ARTICLE_SLUG}/comments/99999`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            errors: { comment: ["not found"] },
        });
    });
});
