import type {} from 'multer';
import { BadRequestException, CallHandler, ExecutionContext, Injectable, NestInterceptor, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { detectContentType, Storage } from '@nestjs/storage';
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class MultipartUser implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler) {
        const req = context.switchToHttp().getRequest<Request>();
        if (req.is('multipart/form-data')) {
            if (typeof req.body.user === 'string') {
                try { req.body.user = JSON.parse(req.body.user) }
                catch { throw new BadRequestException('Invalid user JSON') }
            } else if (!req.body.user) {
                req.body = { user: req.body };
            }
        }
        return next.handle();
    }
}

@Injectable()
export class Avatars {
    constructor(private readonly storage: Storage, private readonly config: ConfigService) {}

    async withUpload<T>(file: Express.Multer.File | undefined, save: (url?: string) => Promise<T>) {
        if (!file) return save();
        const type = detectContentType(file.buffer);
        const formats: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
        if (!type || !formats[type]) throw new UnprocessableEntityException({ errors: { image: ['is invalid'] } });
        const key = randomUUID() + '.' + formats[type];
        const disk = this.storage.disk('avatars');
        await disk.put(key, file.buffer, { contentType: type });
        try {
            return await save(new URL('/api/avatars/' + key, this.config.getOrThrow('BASE_URL')).href);
        } catch (error) {
            await disk.delete(key);
            throw error;
        }
    }
}
