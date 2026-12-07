import { Injectable } from '@nestjs/common';

import {
    Mailer,
    MailTemplateContent,
    type Mailable
} from '@nestjs/mail';

import {
    AuthenticationRegistry,
    EmailVerificationHandler,
    type EmailVerificationLink,
    PasswordResetHandler,
    type PasswordResetLink
} from '@nestjs/authentication';

import { AuthService } from '../auth/auth.service.js';

@Injectable()
export class VerifyMailRenderer implements Mailable<EmailVerificationLink> {
    render({ url }: EmailVerificationLink): MailTemplateContent {
        return {
            subject: 'Confirm your email address',
            template: 'verify-email',
            context: { url }
        };
    }
}

@Injectable()
export class VerifyMailProvider extends EmailVerificationHandler {
    constructor(
        private readonly authService: AuthService,
        private readonly mailer: Mailer,
        registry: AuthenticationRegistry
    ) {
        super();
        registry.registerHandler('emailVerification', this);
    }

    async send(link: EmailVerificationLink): Promise<void> {
        await this.mailer.send(VerifyMailRenderer, {
            to: link.email,
            data: link
        });
    }

    async markVerified(
        userId: string,
        email: string
    ): Promise<boolean> {
        return this.authService.markVerified(userId, email);
    }
}

@Injectable()
export class ResetMailRenderer implements Mailable<PasswordResetLink> {
    render({ url }: PasswordResetLink): MailTemplateContent {
        return {
            subject: 'Reset your password',
            template: 'reset-password',
            context: { url }
        };
    }
}

@Injectable()
export class ResetMailProvider extends PasswordResetHandler {
    constructor(
        private readonly authService: AuthService,
        private readonly mailer: Mailer,
        registry: AuthenticationRegistry
    ) {
        super();
        registry.registerHandler('passwordReset', this);
    }

    async findUser(email: string) {
        const user = await this.authService.getUserByEmail(email);

        if (!user) {
            return null;
        }

        return {
            id: user.id,
            email: user.email,
            passwordHash: user.password
        };
    }

    async send(link: PasswordResetLink): Promise<void> {
        await this.mailer.send(ResetMailRenderer, {
            to: link.email,
            data: link
        });
    }

    async updatePassword(
        userId: string,
        passwordHash: string
    ): Promise<void> {
        await this.authService.resetPassword(userId, passwordHash);
    }
}