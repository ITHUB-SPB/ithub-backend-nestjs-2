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

const schema = 'kt2_' + randomUUID().replaceAll('-', '');

export async function createTestApp(): Promise<TestApp> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).overrideProvider('TypeOrmModuleOptions').useValue({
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

  const app = moduleFixture.createNestApplication();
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
  const response = await registerUser(app, credentials);
  if (
    response.status !== 201 ||
    typeof response.body.user?.token !== 'string'
  ) {
    throw new Error(`Failed to register test user: ${response.text}`);
  }
  return response.body.user.token;
}
