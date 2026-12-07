import { Injectable, type ExecutionContext } from '@nestjs/common';

import {
    AuthenticationRegistry,
    JwtBearerProvider,
    type JwtClaims
} from '@nestjs/authentication';

import type { User } from '../entities/user.entity.js';
import { AuthService } from '../auth.service.js';

@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
    constructor(
        private readonly authService: AuthService,
        registry: AuthenticationRegistry
    ) {
        super({ realm: 'realworld' });

        registry.registerProvider(this, { order: 1 });
    }

    async authenticate(context: ExecutionContext) {
        if (context.getType() === 'http') {
            const request = context.switchToHttp().getRequest();
            const authorization = request.headers.authorization;

            if (
                typeof authorization === 'string' &&
                authorization.startsWith('Token ')
            ) {
                request.headers.authorization =
                    authorization.replace(/^Token /, 'Bearer ');
            }
        }

        return super.authenticate(context);
    }

    validate({ sub }: JwtClaims) {
        if (!sub) {
            return null;
        }

        return this.authService.getUserById(sub);
    }
}