import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { ConfigModule } from '@nestjs/config';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [
          AppModule,
          ConfigModule.forRoot({ 
            isGlobal: true,
             envFilePath: [
              '.env.local',
             ]
             })
        ],
        
      }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/hc (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/hc')
      .expect(200)
      .expect({ ok: true });
  });

  afterEach(async () => {
    if (app) await app.close();
  });
});
