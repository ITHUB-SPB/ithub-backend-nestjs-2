import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';

import { User } from '../auth/entities/user.entity.js';
import { Follow } from './entities/follow.entity.js';
import { AuthModule } from '../auth/auth.module.js';


@Module({
  imports: [
    TypeOrmModule.forFeature([User, Follow]),
    AuthModule,
  ],
  controllers: [ProfilesController],
  providers: [ProfilesService],
})
export class ProfilesModule {}