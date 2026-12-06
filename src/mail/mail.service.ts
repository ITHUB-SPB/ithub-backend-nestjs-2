import { Injectable, Logger } from '@nestjs/common';
import { AuthenticationRegistry, EmailVerificationHandler, type EmailVerificationLink } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../auth/entities/user.entity.js';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly verificationLinks = new Map<string, string>();
  private readonly resetLinks = new Map<string, string>();

  async sendVerification(email: string, url: string): Promise<void> {
    this.verificationLinks.set(email, url);
    this.logger.log(`Email verification for ${email}: ${url}`);
  }

  async sendPasswordReset(email: string, url: string): Promise<void> {
    this.resetLinks.set(email, url);
    this.logger.log(`Password reset for ${email}: ${url}`);
  }

  verificationUrl(email: string): string | undefined { return this.verificationLinks.get(email); }

  passwordResetUrl(token: string): string {
    return `${baseUrl()}/api/users/password-reset/confirm?token=${encodeURIComponent(token)}`;
  }

  lastPasswordResetUrl(email: string): string | undefined { return this.resetLinks.get(email); }
}

@Injectable()
export class VerifyMailProvider extends EmailVerificationHandler {
  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly mailService: MailService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  async send(link: EmailVerificationLink): Promise<void> {
    await this.mailService.sendVerification(link.email, link.url);
  }

  async markVerified(userId: string, email: string): Promise<boolean> {
    const result = await this.userRepository.update({ id: userId, email }, { emailVerified: true });
    return (result.affected ?? 0) === 1;
  }
}

function baseUrl(): string {
  const configured = process.env.BASE_URL ?? 'localhost:3000';
  return /^https?:\/\//i.test(configured) ? configured.replace(/\/$/, '') : `http://${configured.replace(/\/$/, '')}`;
}
