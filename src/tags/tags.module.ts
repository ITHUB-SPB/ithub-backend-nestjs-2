import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
// import { ArticlesModule } from '../articles/articles.module.js';
import { Tag } from '../tags/entities/tag.entity.js';
import { TagsController } from '../tags/tags.controller.js';
import { TagsService } from '../tags/tags.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Tag]), AuthModule],
  controllers: [TagsController],
  providers: [TagsService],
  exports: [TagsService],
})
export class TagsModule {}
