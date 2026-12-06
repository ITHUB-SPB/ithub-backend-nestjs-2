import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtVerifier } from '@nestjs/authentication';
import { Interval } from '@nestjs/schedule';
import { Collection, MongoClient } from 'mongodb';
import { Server } from 'socket.io';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { Notice } from './notice.entity.js';

type Pending = Notice & { _id: string; nextAttempt: Date; deliveredAt?: Date };

@Injectable()
export class Notifications implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(Notifications.name);
    private readonly mongo: MongoClient;
    private readonly pending: Collection<Pending>;
    private readonly verifier: JwtVerifier;
    private io: Server;
    private running?: Promise<void>;

    constructor(config: ConfigService, private readonly http: HttpAdapterHost, private readonly db: DataSource) {
        this.mongo = new MongoClient(config.getOrThrow('MONGO_URL'), { serverSelectionTimeoutMS: 3000 });
        this.pending = this.mongo.db().collection('notifications');
        this.verifier = new JwtVerifier({ key: config.getOrThrow('JWT_SECRET'), issuer: config.getOrThrow('BASE_URL'), audience: 'jwt', algorithms: ['HS256'] });
    }

    async onApplicationBootstrap() {
        await this.pending.createIndex({ recipient: 1, nextAttempt: 1 });
        await this.pending.createIndex({ deliveredAt: 1 }, { expireAfterSeconds: 7 * 86400 });
        this.io = new Server(this.http.httpAdapter.getHttpServer(), { transports: ['websocket'] });
        this.io.use(async (socket, next) => {
            try {
                const claims = await this.verifier.verify(socket.handshake.auth.token);
                if (!claims.sub || !claims.exp || !await this.db.getRepository(User).existsBy({ id: claims.sub, emailVerified: true })) {
                    return next(new Error('Unauthorized'));
                }
                socket.data.userId = claims.sub;
                socket.data.expiresAt = claims.exp * 1000;
                next();
            } catch { next(new Error('Unauthorized')) }
        });
        this.io.on('connection', async socket => {
            await socket.join(socket.data.userId);
            const expires = setTimeout(() => socket.disconnect(true), socket.data.expiresAt - Date.now());
            socket.once('disconnect', () => clearTimeout(expires));
            void this.flush();
        });
    }

    async enqueue(tx: EntityManager, recipient: string, actor: User, kind: Notice['kind'], slug: string | null = null) {
        if (recipient !== actor.id) await tx.insert(Notice, { recipient, actor: actor.username, kind, slug });
    }

    @Interval(5000)
    flush() {
        if (!this.running) {
            this.running = this.dispatch().catch(error => this.logger.error(error.message)).finally(() => { this.running = undefined });
        }
        return this.running;
    }

    private async dispatch() {
        const outbox = this.db.getRepository(Notice);
        for (const notice of await outbox.find({ order: { createdAt: 'ASC' }, take: 100 })) {
            await this.pending.updateOne({ _id: notice.id }, { $setOnInsert: { ...notice, nextAttempt: notice.createdAt } }, { upsert: true });
            await outbox.delete(notice.id);
        }
        const online = [...new Set([...this.io.sockets.sockets.values()].map(socket => String(socket.data.userId)))];
        if (!online.length) return;
        const due = await this.pending.find({ recipient: { $in: online }, deliveredAt: { $exists: false }, nextAttempt: { $lte: new Date() } })
            .sort({ createdAt: 1 }).limit(100).toArray();
        for (const event of due) {
            const claimed = await this.pending.updateOne({ _id: event.id, nextAttempt: event.nextAttempt, deliveredAt: { $exists: false } },
                { $set: { nextAttempt: new Date(Date.now() + 10000) } });
            if (!claimed.modifiedCount) continue;
            this.io.to(event.recipient).timeout(5000).emit('notification', {
                id: event.id, kind: event.kind, actor: event.actor, slug: event.slug, createdAt: event.createdAt,
            }, (_error: unknown, replies: unknown[]) => {
                if (replies?.includes(event.id)) {
                    void this.pending.updateOne({ _id: event.id }, { $set: { deliveredAt: new Date() } }).catch(error => this.logger.error(error.message));
                }
            });
        }
    }

    async onModuleDestroy() {
        await this.running;
        await this.io?.close();
        await this.mongo.close();
    }
}
