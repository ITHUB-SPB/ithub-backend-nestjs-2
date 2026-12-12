import {
  Injectable,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';

import { Article } from '../articles/entities/article.entity.js';
import { Tag } from './entities/tag.entity.js';

@Injectable()
export class TagsService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Tag)
    private readonly tagRepository: Repository<Tag>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Articles stored tagList as JSON text before the tag table existed.
    await this.tagRepository
      .createQueryBuilder()
      .insert()
      .into(Tag, ['text'])
      .valuesFromSelect((query) =>
        query
          .select(
            'jsonb_array_elements_text(CAST(article."tagList" AS jsonb))',
            'text',
          )
          .distinct()
          .from(Article, 'article')
          .orderBy('text'),
      )
      .orIgnore()
      .execute();
  }

  async findAll(): Promise<string[]> {
    const tags = await this.tagRepository.find({
      select: { text: true },
    });

    return tags.map((tag) => tag.text);
  }

  async addMissing(
    names: string[],
    manager: EntityManager = this.tagRepository.manager,
  ): Promise<void> {
    if (names.length === 0) return;

    const tags = [...new Set(names)].sort().map((text) => ({ text }));

    await manager
      .createQueryBuilder()
      .insert()
      .into(Tag)
      .values(tags)
      .orIgnore()
      .execute();
  }
}
