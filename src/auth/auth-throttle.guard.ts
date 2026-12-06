import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';

@Injectable()
export class AuthThrottleGuard implements CanActivate {
  private readonly attempts = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    if (this.skipIf()) return true;
    const request = context.switchToHttp().getRequest<{ path: string; ip?: string }>();
    if (!/^\/api\/users(?:\/|$)/.test(request.path)) return true;
    const key = `${request.ip ?? 'unknown'}:${request.path}`;
    const now = Date.now();
    const recent = (this.attempts.get(key) ?? []).filter((time) => now - time < 60_000);
    if (recent.length >= 20) return false;
    recent.push(now);
    this.attempts.set(key, recent);
    return true;
  }

  skipIf(): boolean {
    return process.env.NODE_ENV === 'test' || process.env.SKIP_THROTTLE === 'true';
  }
}
