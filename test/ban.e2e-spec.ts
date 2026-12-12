import { Test, TestingModule } from "@nestjs/testing";
import { APP_GUARD, Reflector } from "@nestjs/core";
import {
  INestApplication,
  ClassSerializerInterceptor,
  ValidationPipe,
} from "@nestjs/common";
import { TypeOrmModule, getRepositoryToken } from "@nestjs/typeorm";
import { ConfigModule } from "@nestjs/config";
import { type Repository } from "typeorm";
import request from "supertest";
import { describe, it, beforeEach, afterEach } from "vitest";
import { App } from "supertest/types.js";

import { MailModule } from "../src/mail/mail.module.js";
import { AuthModule } from "../src/auth/auth.module.js";
import { AuthService } from "../src/auth/auth.service.js";
import { User } from "../src/auth/entities/user.entity.js";
import { Role } from "../src/auth/entities/role.entity.js";
import { Session } from "../src/auth/entities/session.entity.js";
import { EmailToken } from "../src/auth/entities/email-token.entity.js";
import { RefreshToken } from "../src/auth/entities/refresh-token.entity.js";
import { BanGuard } from "../src/common/ban.guard.js";
import { Article } from "../src/articles/entities/article.entity.js";
import { Tag } from "../src/articles/entities/tag.entity.js";
import { Comment } from "../src/articles/entities/comment.entity.js";

describe("AuthController (e2e) ban", () => {
  let app: INestApplication<App>;
  let userRep: Repository<User>;
  let roleRep: Repository<Role>;
  let authService: AuthService;

  let adminToken: string;
  let userToken: string;
  const targetEmail = "victim@test.com";
  const password = "password123!";

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        AuthModule,
        MailModule,
        TypeOrmModule.forRoot({
          type: "postgres",
          host: "localhost",
          port: 5431,
          username: "postgres",
          password: "postgres",
          database: "dev",
          synchronize: true, // не забыть выключить в проде
          dropSchema: true,
          entities: [
            User,
            Role,
            Session,
            RefreshToken,
            EmailToken,
            Article,
            Comment,
            Tag,
          ],
        }),
      ],
      providers: [{ provide: APP_GUARD, useClass: BanGuard }],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    app.useGlobalInterceptors(
      new ClassSerializerInterceptor(app.get(Reflector)),
    );

    await app.init();

    userRep = moduleFixture.get<Repository<User>>(getRepositoryToken(User));
    roleRep = moduleFixture.get<Repository<Role>>(getRepositoryToken(Role));
    authService = moduleFixture.get<AuthService>(AuthService);

    const adminRole = await roleRep.save({
      id: "superadmin",
      title: "Суперадмин",
    });
    const userRole = await roleRep.save({ id: "author", title: "Автор" });
    const passwordHash = await authService.hashPassword(password);

    await userRep.save({
      username: "admin",
      email: "ban_admin@test.com",
      password: passwordHash,
      emailVerified: true,
      role: adminRole,
    });

    await userRep.save({
      username: "banned",
      email: targetEmail,
      password: passwordHash,
      emailVerified: true,
      role: userRole,
    });

    const adminLogin = await request(app.getHttpServer())
      .post("/api/users/login")
      .send({ user: { email: "ban_admin@test.com", password } });
    adminToken = adminLogin.body.user.token;

    const userLogin = await request(app.getHttpServer())
      .post("/api/users/login")
      .send({ user: { email: targetEmail, password } });
    userToken = userLogin.body.user.token;
  });

  afterEach(async () => {
    await app?.close();
  });

  it("юзер не может банить других юзеров", async () => {
    await request(app.getHttpServer())
      .patch(`/api/users/${targetEmail}/ban`)
      .set("Authorization", `Bearer ${userToken}`)
      .expect(403);
  });

  it("админ забанил юзера", async () => {
    await request(app.getHttpServer())
      .patch(`/api/users/${targetEmail}/ban`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
  });

   it("админ разабанил юзера", async () => {
    await request(app.getHttpServer())
      .patch(`/api/users/${targetEmail}/unban`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
  });
});
