import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthorizationService } from '@nestjs/authorization'
import { Repository } from 'typeorm';

import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticlesPolicy } from './articles.policy.js';
import { Article } from './entities/article.entity.js';
import { User } from '../auth/entities/user.entity.js';


@Injectable()
export class ArticlesService {
  constructor(
    @InjectRepository(Article)
    private readonly articleRepository: Repository<Article>,

    private readonly authorizationService: AuthorizationService
  ) { }

  async create({ article }: CreateArticleDto, author: User): Promise<Article> {
    const newArticle = this.articleRepository.create({
      ...article,
      tagList: article.tagList ?? [],
      author
    })

    return await this.articleRepository.save(newArticle)
  }

  async findOne(slug: string): Promise<Article> {
    const article = await this.articleRepository.findOne({ where: { slug }, relations: { author: true } })
    if (!article) {
      throw new NotFoundException({ errors: { article: ['not found'] } })
    }
    return article
  }

  async remove(user: User, slug: string) {
    const article = await this.findOne(slug)
    const hasRights = await this.authorizationService.can(ArticlesPolicy, 'remove', user, article) // возможно, заменить на .authorize

    if (!hasRights) {
      throw new ForbiddenException({ errors: { article: ['forbidden'] } })
    }

    await this.articleRepository.remove(article)

    return
  }
}
