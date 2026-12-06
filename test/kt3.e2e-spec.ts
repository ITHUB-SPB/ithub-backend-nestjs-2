import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MailService } from '../src/mail/mail.service.js';
import { createTestApp, resetDatabase, verifyEmail, type TestApp } from './helpers.js';

describe('KT3 authentication flows', () => {
  let app: TestApp;

  beforeAll(async () => { app = await createTestApp(); });
  beforeEach(async () => { await resetDatabase(app); });
  afterAll(async () => { await app.close(); });

  it('rejects login before email verification and accepts it after verification', async () => {
    const credentials = { username: 'kt3_verify', email: 'kt3_verify@test.com', password: 'password123' };
    const registration = await request(app.getHttpServer()).post('/api/users').send({ user: credentials });
    expect(registration.status).toBe(201);

    const beforeVerification = await request(app.getHttpServer()).post('/api/users/login').send({
      user: { email: credentials.email, password: credentials.password },
    });
    expect(beforeVerification.status).toBe(401);

    await verifyEmail(app, credentials.email);

    const login = await request(app.getHttpServer()).post('/api/users/login').send({
      user: { email: credentials.email, password: credentials.password },
    });
    expect(login.status).toBe(200);
    expect(login.body.user.refreshToken).toEqual(expect.any(String));
  });

  it('rotates refresh tokens and supports both JWT and session authentication', async () => {
    const credentials = { username: 'kt3_tokens', email: 'kt3_tokens@test.com', password: 'password123' };
    const _registration = await request(app.getHttpServer()).post('/api/users').send({ user: credentials });
    await verifyEmail(app, credentials.email);

    const login = await request(app.getHttpServer()).post('/api/users/login').send({ user: { email: credentials.email, password: credentials.password } });
    const token = login.body.user.token as string;
    const refreshToken = login.body.user.refreshToken as string;

    const byJwt = await request(app.getHttpServer()).get('/api/user').set('Authorization', `Bearer ${token}`);
    expect(byJwt.status).toBe(200);

    const bySession = await request(app.getHttpServer()).get('/api/user').set('Cookie', login.headers['set-cookie']);
    expect(bySession.status).toBe(200);

    const rotated = await request(app.getHttpServer()).post('/api/users/token/refresh').send({ refreshToken });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).toEqual(expect.any(String));
    expect(rotated.body.refreshToken).not.toBe(refreshToken);

    const reused = await request(app.getHttpServer()).post('/api/users/token/refresh').send({ refreshToken });
    expect(reused.status).toBe(401);
  });

  it('updates user data and performs a password reset', async () => {
    const credentials = { username: 'kt3_update', email: 'kt3_update@test.com', password: 'password123' };
    const _registration = await request(app.getHttpServer()).post('/api/users').send({ user: credentials });
    await verifyEmail(app, credentials.email);
    const login = await request(app.getHttpServer()).post('/api/users/login').send({ user: { email: credentials.email, password: credentials.password } });

    const update = await request(app.getHttpServer()).put('/api/user')
      .set('Authorization', `Token ${login.body.user.token}`)
      .send({ user: { bio: 'Updated bio', image: 'https://example.com/avatar.png' } });
    expect(update.status).toBe(200);
    expect(update.body.user.bio).toBe('Updated bio');

    const resetRequest = await request(app.getHttpServer()).post('/api/users/password-reset').send({ email: credentials.email });
    expect(resetRequest.status).toBe(202);
    const resetUrl = app.get(MailService).lastPasswordResetUrl(credentials.email)!;
    const resetToken = new URL(resetUrl).searchParams.get('token')!;
    const reset = await request(app.getHttpServer()).post('/api/users/password-reset/confirm').send({ token: resetToken, password: 'newpassword123' });
    expect(reset.status).toBe(200);

    const loginWithNewPassword = await request(app.getHttpServer()).post('/api/users/login').send({ user: { email: credentials.email, password: 'newpassword123' } });
    expect(loginWithNewPassword.status).toBe(200);
  });
});
