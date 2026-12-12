import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import type { RoleId } from '../src/auth/entities/role.entity.js';

export const registerHelper = async (
  app: INestApplication<App>,
  uid: number,
  role: RoleId = 'author',
) => {
  return await request(app.getHttpServer())
    .post('/api/users')
    .send({
      user: {
        username: `auth_${uid}`,
        email: `auth_${uid}@test.com`,
        password: `password123`,
        role,
      },
    });
};

export const verifyHelper = async (
  app: INestApplication<App>,
  token: string,
) => {
  return await request(app.getHttpServer()).post(
    `/api/users/verify?token=${token}`,
  );
};

export const loginHelper = async (
  app: INestApplication<App>,
  uid: number,
) => {
  return await request(app.getHttpServer())
    .post('/api/users/login')
    .send({
      user: {
        email: `auth_${uid}@test.com`,
        password: `password123`,
      },
    });
};
