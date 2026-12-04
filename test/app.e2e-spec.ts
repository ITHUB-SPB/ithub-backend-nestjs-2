import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types.js";
import { createTestApp, closeTestApp } from './helpers.js';

describe("AppController (e2e)", () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    app = await createTestApp();
  });

  it("/hc (GET)", () => {
    return request(app.getHttpServer()).get("/hc").expect(200).expect({ ok: true });
  });

  afterEach(async () => {
    if (app) await closeTestApp(app);
  });
});
