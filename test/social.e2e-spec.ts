import request from 'supertest';
import { io } from 'socket.io-client';
import { closeTestApp, createTestApp, registerAndGetToken, type TestApp } from './helpers.js';

describe('Article interactions', () => {
    let app: TestApp;
    beforeAll(async () => { app = await createTestApp(); await app.listen(0, '127.0.0.1') });
    afterAll(async () => { if (app) await closeTestApp(app) });

    it('filters articles, builds the feed and delivers online and queued notifications', async () => {
        const api = request(app.getHttpServer());
        const writer = await registerAndGetToken(app, { username: 'writer', email: 'writer@example.org', password: 'password' });
        const fan = 'Token ' + await registerAndGetToken(app, { username: 'fan', email: 'fan@example.org', password: 'password' });
        const author = 'Token ' + writer;
        const created = await api.post('/api/articles').set('Authorization', author)
            .send({ article: { title: 'Trip', description: 'Travel', body: 'Notes', tagList: ['travel'] } }).expect(201);
        const path = '/api/articles/' + created.body.article.slug;
        const feed = () => api.get('/api/articles/feed').set('Authorization', fan).expect(200);
        expect((await feed()).body.articlesCount).toBe(0);
        await api.post('/api/profiles/writer/follow').set('Authorization', fan).expect(200);
        expect((await feed()).body.articles[0].author.following).toBe(true);

        const socket = io(await app.getUrl(), { autoConnect: false, transports: ['websocket'], auth: { token: writer } });
        const notices: string[] = [];
        socket.on('notification', (event, ack) => { notices.push(event.kind); ack(event.id) });
        try {
            socket.connect();
            await vi.waitFor(() => expect(notices).toContain('follow'), { timeout: 8000 });
            for (let i = 0; i < 2; i++) {
                const favorite = await api.post(path + '/favorite').set('Authorization', fan).expect(200);
                expect(favorite.body.article).toMatchObject({ favoritesCount: 1, favorited: true });
            }
            await vi.waitFor(() => expect(notices).toContain('favorite'), { timeout: 8000 });
            const listed = await api.get('/api/articles?tag=travel&author=writer&favorited=fan').expect(200);
            expect(listed.body.articlesCount).toBe(1);
            expect(listed.body.articles[0]).not.toHaveProperty('body');
            expect((await api.get('/api/articles?offset=1&limit=1')).body).toEqual({ articlesCount: 1, articles: [] });
            const comment = await api.post(path + '/comments').set('Authorization', fan).send({ comment: { body: 'Nice' } }).expect(201);
            const commentPath = path + '/comments/' + comment.body.comment.id;
            expect((await api.get(path + '/comments')).body.comments[0].body).toBe('Nice');
            await api.delete(commentPath).set('Authorization', author).expect(403);
            await api.delete(commentPath).set('Authorization', fan).expect(204);
            await api.delete(path + '/favorite').set('Authorization', fan).expect(200);
            await api.delete('/api/profiles/writer/follow').set('Authorization', fan).expect(200);
            expect((await feed()).body.articlesCount).toBe(0);
            await api.put(path).set('Authorization', fan).send({ article: { title: 'Other' } }).expect(403);
            const renamed = await api.put(path).set('Authorization', author).send({ article: { title: 'Return' } }).expect(200);
            expect(renamed.body.article).toMatchObject({ description: 'Travel', title: 'Return', favoritesCount: 0 });
            await api.get(path).expect(404);
        } finally { socket.disconnect() }
    }, 25000);
});
