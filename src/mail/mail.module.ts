import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../auth/entities/user.entity.js';
import { MailService, VerifyMailProvider } from './mail.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  providers: [MailService, VerifyMailProvider],
  exports: [MailService],
})
export class MailModule {}
