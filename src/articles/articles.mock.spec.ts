import { describe, expect, it } from 'vitest';

import { Article } from './entities/article.entity.js';

export class ArticlesServiceMock {
  static article = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    title: 'Тестовая статья',
    description: 'Краткое описание',
    body: 'Текст статьи',
    slug: 'testovaya-statya',
    tagList: ['nestjs'],
    createdAt: new Date(),
    updatedAt: new Date(),
    author: {
      id: 'user-uuid',
      username: 'testuser',
      bio: 'bio',
      image: 'image.png',
    },
  } as Article;

  static createArticleDto: any = {
    article: {
      title: 'Новая статья',
      description: 'Описание новой',
      body: 'Текст новой статьи',
      tagList: ['test'],
    },
    userEmail: 'test@example.com',
  };

  static updateArticleDto: any = {
    article: {
      title: 'Обновлённый заголовок',
    },
  };

  create = vi.fn();
  findOne = vi.fn();
  update = vi.fn();
  remove = vi.fn();
}

describe('ArticlesServiceMock', () => {
  it('provides fixtures', () => {
    expect(ArticlesServiceMock.article).toBeDefined();
  });
});
