import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { TokenService } from "@nestjs/authentication";
import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { getRepositoryToken, TypeOrmModule } from "@nestjs/typeorm";
import { DataSource, type QueryRunner, type Repository } from "typeorm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ArticlesModule } from "../src/articles/articles.module.js";
import { Article } from "../src/articles/entities/article.entity.js";
import { Tag } from "../src/articles/entities/tag.entity.js";
import { TagsService } from "../src/articles/tags.service.js";
import { User } from "../src/auth/entities/user.entity.js";
import { MailModule } from "../src/mail/mail.module.js";

describe("GET /api/tags", () => {
    const schema = "tags_" + randomUUID().replaceAll("-", "");

    let app: INestApplication;
    let runner: QueryRunner;
    let tagRepository: Repository<Tag>;

    beforeAll(async () => {
        const module = await Test.createTestingModule({
            imports: [
                ConfigModule.forRoot({
                    ignoreEnvFile: true,
                    load: [
                        () => ({
                            JWT_SECRET: "tags-e2e-test-only-signing-key-12345",
                        }),
                    ],
                }),
                TypeOrmModule.forRoot({
                    type: "postgres",
                    host: "localhost",
                    port: 5431,
                    username: "postgres",
                    password: "postgres",
                    // database: process.env.TEST_DATABASE_DB ?? 'dev',
                    database: "dev_test_maya",
                    autoLoadEntities: true,
                    schema,
                    retryAttempts: 1,
                }),
                ArticlesModule,
                MailModule,
            ],
        }).compile();

        app = module.createNestApplication();
        const db = app.get(DataSource);
        runner = db.createQueryRunner();

        try {
            await runner.createSchema(schema);
        } catch {}

        await db.synchronize();
        app.useGlobalPipes(
            new ValidationPipe({ whitelist: true, transform: true }),
        );
        await app.init();
        tagRepository = app.get<Repository<Tag>>(getRepositoryToken(Tag));
    });

    beforeEach(async () => {
        await tagRepository.clear();
    });

    afterAll(async () => {
        try {
            await runner?.dropSchema(schema, true, true);
        } finally {
            await runner?.release();
            await app?.close();
        }
    });

    it("Вернутся теги из таблицы без токена", async () => {
        await tagRepository.insert({ text: "nestjs" });

        await request(app.getHttpServer())
            .get("/api/tags")
            .expect(200)
            .expect({ tags: ["nestjs"] });
    });

    it("добавляет только недостающие теги", async () => {
        const tags = app.get(TagsService);
        await tags.addMissing(["h_1"]);
        await tags.addMissing(["h_1", "t_1", "t_1"]);

        const response = await request(app.getHttpServer())
            .get("/api/tags")
            .expect(200);
        expect(response.body.tags.sort()).toEqual(["h_1", "t_1"]);
    });

    it("добавляет в каталог теги ранее сохранённых статей", async () => {
        const db = app.get(DataSource);
        const author = await db.getRepository(User).save({
            username: "legacy",
            email: "legacy@test.com",
            password: "unused",
        });
        await db.getRepository(Article).save({
            author,
            title: "Legacy",
            slug: "legacy",
            description: "",
            body: "",
            tagList: ["existing", "legacy", "legacy"],
        });
        await tagRepository.insert({ text: "existing" });
        await app.get(TagsService).onApplicationBootstrap();
        expect((await app.get(TagsService).findAll()).sort()).toEqual([
            "existing",
            "legacy",
        ]);
    });

    it("сохраняет и обновляет теги каждой статьи независимо", async () => {
        const users = app.get<Repository<User>>(getRepositoryToken(User));
        const author = await users.save({
            username: "art_1",
            email: "art_1@test.com",
            password: "unused",
            emailVerified: true,
        });
        const { accessToken } = await app
            .get(TokenService)
            .issue(author.id, { method: "password" });
        const createArticle = (title: string, tagList: string[]) =>
            request(app.getHttpServer())
                .post("/api/articles")
                .set("Authorization", `Bearer ${accessToken}`)
                .send({
                    article: {
                        title,
                        description: "For tags",
                        body: "Article body",
                        tagList,
                    },
                })
                .expect(201);

        const first = await createArticle("Tag Article 1", [
            "h_1",
            "t_1",
            "h_1",
        ]);
        expect(first.body.article.tagList).toEqual(["h_1", "t_1"]);
        const second = await createArticle("Another tagged article", ["h_1"]);

        const response = await request(app.getHttpServer())
            .get("/api/tags")
            .expect(200);
        expect(response.body).toEqual({ tags: expect.any(Array) });
        expect(response.body.tags.sort()).toEqual(["h_1", "t_1"]);

        const firstUrl = "/api/articles/" + first.body.article.slug;
        const secondUrl = "/api/articles/" + second.body.article.slug;
        const update = (fields: { title?: string; tagList?: string[] }) =>
            request(app.getHttpServer())
                .put(firstUrl)
                .set("Authorization", `Bearer ${accessToken}`)
                .send({ article: fields });

        const replaced = await update({
            tagList: ["t_1", "new", "new"],
        }).expect(200);
        expect(replaced.body.article.tagList).toEqual(["t_1", "new"]);
        const preserved = await update({
            title: first.body.article.title,
        }).expect(200);
        expect(preserved.body.article.tagList).toEqual(["t_1", "new"]);
        const cleared = await update({ tagList: [] }).expect(200);
        expect(cleared.body.article.tagList).toEqual([]);

        await request(app.getHttpServer())
            .delete(firstUrl)
            .set("Authorization", `Bearer ${accessToken}`)
            .expect(204);
        const other = await request(app.getHttpServer())
            .get(secondUrl)
            .expect(200);
        expect(other.body.article.tagList).toEqual(["h_1"]);
        const catalog = await request(app.getHttpServer())
            .get("/api/tags")
            .expect(200);
        expect(catalog.body.tags.sort()).toEqual(["h_1", "new", "t_1"]);
    });
});
