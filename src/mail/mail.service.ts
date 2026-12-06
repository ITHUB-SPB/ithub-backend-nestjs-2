import { Injectable } from '@nestjs/common';
import { Mailer, MailTemplateContent, type Mailable } from '@nestjs/mail';
import { PasswordResetHandler, type PasswordResetLink, AuthenticationRegistry, EmailVerificationHandler, type EmailVerificationLink } from '@nestjs/authentication';
import { AuthService } from '../auth/auth.service.js';

@Injectable()
export class VerifyMailRenderer implements Mailable<EmailVerificationLink> {
    render({ url }: EmailVerificationLink): MailTemplateContent {
        return {
            subject: "Confirm your email address",
            template: "verify-email",
            context: { url }
        }
    }
}

@Injectable()
export class VerifyMailProvider extends EmailVerificationHandler {
    constructor(
        private readonly authService: AuthService,
        private readonly mailer: Mailer,
        registry: AuthenticationRegistry
    ) {
        super()
        registry.registerHandler('emailVerification', this)
    }

    async send(link: EmailVerificationLink): Promise<void> {
        await this.mailer.send(VerifyMailRenderer, { to: link.email, data: link })
    }

    async markVerified(userId: string, email: string): Promise<boolean> {
        return this.authService.markVerified(userId, email)
    }
}

@Injectable()
export class ResetMailRenderer implements Mailable<PasswordResetLink> {
    render({ url }: PasswordResetLink): MailTemplateContent {
        return { subject: 'Reset your password', template: 'password-reset', context: { url } }
    }
}

@Injectable()
export class ResetMailProvider extends PasswordResetHandler {
    constructor(private readonly users: AuthService, private readonly mailer: Mailer, registry: AuthenticationRegistry) {
        super()
        registry.registerHandler('passwordReset', this)
    }
    async findUser(email: string) {
        const user = await this.users.getUserByEmail(email)
        return user && { id: user.id, email: user.email, passwordHash: user.password }
    }
    async send(link: PasswordResetLink) {
        await this.mailer.send(ResetMailRenderer, { to: link.email, data: link })
    }
    updatePassword(userId: string, hash: string) {
        return this.users.storePassword(userId, hash)
    }
}
