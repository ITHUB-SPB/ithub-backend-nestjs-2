import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, SessionCookieProvider, type SessionRecord } from '@nestjs/authentication';
import type { User } from '../entities/user.entity.js';
import { AuthService } from '../auth.service.js';

@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(private readonly authService: AuthService, registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  validate(session: SessionRecord) {
    return this.authService.getUserById(session.userId);
  }
}
