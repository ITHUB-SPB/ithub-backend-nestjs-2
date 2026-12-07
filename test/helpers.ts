import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AuthService } from '../src/auth/auth.service.js';

export const registerHelper = async (
    app: INestApplication<App>,
    uid: number
) => {
    const response = await request(app.getHttpServer())
        .post('/api/users')
        .send({
            user: {
                username: `auth_${uid}`,
                email: `auth_${uid}@test.com`,
                password: 'password123'
            }
        });

    if (response.statusCode === 201) {
        const authService = app.get(AuthService);

        const user = await authService.getUserByEmail(
            `auth_${uid}@test.com`
        );

        if (user) {
            await authService.markVerified(user.id, user.email);
        }
    }

    return response;
};

export const loginHelper = async (
    app: INestApplication<App>,
    uid: number
) => {
    return await request(app.getHttpServer())
        .post('/api/users/login')
        .send({
            user: {
                email: `auth_${uid}@test.com`,
                password: 'password123'
            }
        });
};