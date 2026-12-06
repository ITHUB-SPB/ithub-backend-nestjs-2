import request from 'supertest';
import { vi } from 'vitest';
import { ResetMailProvider, VerifyMailProvider } from '../src/mail/mail.service.js';
import { closeTestApp, createTestApp, loginUser, registerAndGetToken, resetDatabase, type TestApp } from './helpers.js';

describe('Account lifecycle', () => {
    let app: TestApp;
    const user = { email: 'member@example.org', username: 'member', password: 'pass1234' };
    beforeAll(async () => { app = await createTestApp() });
    beforeEach(async () => { await resetDatabase(app) });
    afterEach(() => vi.restoreAllMocks());
    afterAll(async () => { if (app) await closeTestApp(app) });

    it('reads the profile via cookie and rotates refresh tokens', async () => {
        await registerAndGetToken(app, user);
        const api = request(app.getHttpServer());
        const login = await loginUser(app, user).expect(200);
        await api.get('/api/user').set('Cookie', login.headers['set-cookie']).expect(200);
        const pair = await api.post('/api/users/token').send({ user }).expect(200);
        const rotated = await api.post('/api/users/token/refresh').send({ refreshToken: pair.body.refreshToken }).expect(200);
        expect(rotated.body.refreshToken).not.toBe(pair.body.refreshToken);
        await api.get('/api/user').set('Authorization', 'Bearer ' + rotated.body.accessToken).expect(200);
        await api.post('/api/users/token/refresh').send({ refreshToken: pair.body.refreshToken }).expect(401);
    });

    it('registers with an avatar and updates the profile with a URL or file', async () => {
        const api = request(app.getHttpServer());
        const mail = vi.spyOn(app.get(VerifyMailProvider), 'send');
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1sAAAAASUVORK5CYII=', 'base64');
        const created = await api.post('/api/users').field('user', JSON.stringify(user)).attach('avatar', png, 'first.png').expect(201);
        const firstImage = await api.get(new URL(created.body.user.image).pathname).expect(200).expect('Content-Type', /image\/png/);
        expect(firstImage.body).toEqual(png);
        const link = new URL(mail.mock.calls[0][0].url);
        await api.get(link.pathname + link.search).expect(200);
        const auth = 'Token ' + created.body.user.token;
        const changes = { username: 'renamed', bio: 'Hello', image: 'https://example.org/photo.jpg' };
        const updated = await api.put('/api/user').set('Authorization', auth).send({ user: changes }).expect(200);
        expect(updated.body.user).toMatchObject(changes);
        const profile = await api.get('/api/profiles/renamed').expect(200);
        expect(profile.body.profile).toMatchObject(changes);
        await api.put('/api/user').set('Authorization', auth).send({ user: { email: 'invalid' } }).expect(422);
        await api.put('/api/user').set('Authorization', auth).field('bio', 'Hello').attach('avatar', Buffer.from('invalid'), 'bad.png').expect(422);
        const uploaded = await api.put('/api/user').set('Authorization', auth).field('bio', 'Updated').attach('avatar', png, 'second.png').expect(200);
        await api.get(new URL(uploaded.body.user.image).pathname).expect(200);
    });

    it('resets a password with a single-use emailed link', async () => {
        await registerAndGetToken(app, user);
        const api = request(app.getHttpServer());
        const mail = vi.spyOn(app.get(ResetMailProvider), 'send');
        await api.post('/api/users/password/forgot').send({ email: user.email }).expect(202);
        await vi.waitFor(() => expect(mail).toHaveBeenCalled());
        const link = new URL(mail.mock.calls[0][0].url);
        await api.get(link.pathname + link.search).expect(200);
        const body = { token: link.searchParams.get('token'), password: 'newPassword123' };
        await api.post(link.pathname).send(body).expect(204);
        await api.post(link.pathname).send(body).expect(401);
        await loginUser(app, user).expect(401);
        await loginUser(app, { email: user.email, password: body.password }).expect(200);
    });
});
