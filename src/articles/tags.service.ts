import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';

import { Tag } from './entities/tag.entity.js';

@Injectable()
export class TagsService {
  constructor(
    @InjectRepository(Tag)
    private readonly tagRepository: Repository<Tag>,
  ) {}

  async findAll(): Promise<string[]> {
    const tags = await this.tagRepository.find({
      select: { text: true },
    });

    return tags.map((tag) => tag.text);
  }

  async addMissing(names: string[]): Promise<void> {
    if (names.length === 0) return;

    const tags = [...new Set(names)].map((text) => ({ text }));

    await this.tagRepository
      .createQueryBuilder()
      .insert()
      .into(Tag)
      .values(tags)
      .orIgnore()
      .execute();
  }
}