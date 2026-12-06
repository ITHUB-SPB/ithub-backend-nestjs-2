import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthorizationService } from '@nestjs/authorization';
import { Repository } from 'typeorm';

import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticlesPolicy } from './articles.policy.js';
import { Article } from './entities/article.entity.js';
import { AuthService } from '../auth/auth.service.js';
import { User } from '../auth/entities/user.entity.js';
import { errorResponse } from '../common/validation.enum.js';

@Injectable()
export class ArticlesService {
  constructor(
    @InjectRepository(Article) private readonly articleRepository: Repository<Article>,
    private readonly authService: AuthService,
    @Optional() private readonly authorizationService?: AuthorizationService,
  ) {}

  async create(dto: CreateArticleDto & { userId: string }): Promise<Article> {
    const author = await this.authService.getUserById(dto.userId);
    if (!author) throw new NotFoundException(errorResponse('user', 'not found'));
    const article = dto.article;
    return this.articleRepository.save(this.articleRepository.create({
      title: article.title,
      description: article.description,
      body: article.body,
      tagList: article.tagList ?? [],
      slug: await this.createUniqueSlug(article.title),
      createdAt: new Date(),
      author,
    }));
  }

  private async createUniqueSlug(title: string): Promise<string> {
    const baseSlug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'article';
    let slug = baseSlug;
    let suffix = 2;
    while (await this.articleRepository.exists({ where: { slug } })) slug = `${baseSlug}-${suffix++}`;
    return slug;
  }

  async findOne(slug: string): Promise<Article> {
    const article = await this.articleRepository.findOne({ where: { slug }, relations: { author: true } });
    if (!article) throw new NotFoundException(errorResponse('article', 'not found'));
    return article;
  }

  async remove(slug: string, user: User): Promise<void> {
    const article = await this.findOne(slug);
    const allowed = this.authorizationService ? await this.authorizationService.can(ArticlesPolicy, 'remove', user, article) : false;
    if (!allowed) throw new ForbiddenException(errorResponse('article', 'forbidden'));
    await this.articleRepository.remove(article);
  }
}
