import { MongoClient } from 'mongodb';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { Storage, LocalDisk } from '@nestjs/storage';
import { vi } from 'vitest';
import { VerifyMailProvider } from '../src/mail/mail.service.js';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { Article } from '../src/articles/entities/article.entity.js';
import { User } from '../src/auth/entities/user.entity.js';

export type TestApp = INestApplication<App>;

export type UserCredentials = {
  username: string;
  email: string;
  password: string;
};

const schema = 'e2e_' + randomUUID().replaceAll('-', '');

let avatarDir: string;
const mongoUrl = new URL(process.env.MONGO_URL!);
mongoUrl.pathname = '/' + schema;

export async function createTestApp(): Promise<TestApp> {
  process.env.MONGO_URL = mongoUrl.href;
  avatarDir = await mkdtemp(join(tmpdir(), 'realworld-avatars-'));
  const avatars = new Storage(new Map([['avatars', new LocalDisk({ root: avatarDir })]]), 'avatars');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).overrideProvider(Storage).useValue(avatars).overrideProvider('TypeOrmModuleOptions').useValue({
    type: 'postgres',
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    username: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_DB,
    schema,
    autoLoadEntities: true,
    synchronize: false,
    retryAttempts: 1,
  }).compile();

  const app = moduleFixture.createNestApplication({ routeResolutionStrategy: 'specificity', routeConflictPolicy: { duplicate: 'error', shadow: 'error' } });
  const db = app.get(DataSource);
  const runner = db.createQueryRunner();
  try {
    await runner.createSchema(schema);
    await db.synchronize();
  } finally {
    await runner.release();
  }
  app.enableCsrfProtection();
  await app.init();

  return app as TestApp;
}

export async function closeTestApp(app: TestApp) {
  const runner = app.get(DataSource).createQueryRunner();
  try {
    await runner.dropSchema(schema, true, true);
  } finally {
    await runner.release();
    await app.close();
    const mongo = new MongoClient(mongoUrl.href);
    try { await mongo.db(schema).dropDatabase() } finally { await mongo.close() }
    await rm(avatarDir, { recursive: true, force: true });
  }
}

export async function resetDatabase(app: TestApp): Promise<void> {
  const articleRepository = app.get<Repository<Article>>(
    getRepositoryToken(Article),
  );
  const userRepository = app.get<Repository<User>>(
    getRepositoryToken(User),
  );

  await articleRepository.createQueryBuilder().delete().from(Article).execute();
  await userRepository.createQueryBuilder().delete().from(User).execute();
}

export function registerUser(
  app: TestApp,
  credentials: UserCredentials,
) {
  return request(app.getHttpServer()).post('/api/users').send({
    user: credentials,
  });
}

export function loginUser(
  app: TestApp,
  credentials: Pick<UserCredentials, 'email' | 'password'>,
) {
  return request(app.getHttpServer()).post('/api/users/login').send({
    user: credentials,
  });
}

export async function registerAndGetToken(
  app: TestApp,
  credentials: UserCredentials,
): Promise<string> {
  const mail = vi.spyOn(app.get(VerifyMailProvider), 'send');
  try {
    const response = await registerUser(app, credentials).expect(201);
    const url = new URL(mail.mock.calls[0][0].url);
    await request(app.getHttpServer()).get(url.pathname + url.search).expect(200);
    return response.body.user.token;
  } finally {
    mail.mockRestore();
  }
}
