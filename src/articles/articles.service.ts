import {
    ForbiddenException,
    Injectable,
    NotFoundException
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { AuthorizationService } from '@nestjs/authorization';
import { Repository } from 'typeorm';

import { CreateArticleDto } from './dto/create-article.dto.js';
import { Article } from './entities/article.entity.js';
import { AuthService } from '../auth/auth.service.js';
import { User } from '../auth/entities/user.entity.js';
import { ArticlesPolicy } from './articles.policy.js';

@Injectable()
export class ArticlesService {
    constructor(
        @InjectRepository(Article)
        private readonly articleRepository: Repository<Article>,
        private readonly authService: AuthService,
        private readonly authorizationService: AuthorizationService
    ) {}

    async create(
        createArticleDtoWithUser: CreateArticleDto & { userEmail: string }
    ): Promise<Article | null> {
        const author = await this.authService.getUserByEmail(
            createArticleDtoWithUser.userEmail
        );

        if (!author) {
            return null;
        }

        const newArticle = this.articleRepository.create({
            title: createArticleDtoWithUser.article.title,
            description: createArticleDtoWithUser.article.description,
            body: createArticleDtoWithUser.article.body,
            tagList: createArticleDtoWithUser.article.tagList ?? [],
            author
        });

        return await this.articleRepository.save(newArticle);
    }

    async findOne(slug: string): Promise<Article | null> {
        return this.articleRepository.findOne({
            where: { slug },
            relations: { author: true }
        });
    }

    async remove(user: User, slug: string): Promise<void> {
        const article = await this.findOne(slug);

        if (!article) {
            throw new NotFoundException({
                errors: {
                    article: ['not found']
                }
            });
        }

        const hasRights = await this.authorizationService.can(
            ArticlesPolicy,
            'remove',
            user,
            article
        );

        if (!hasRights) {
            throw new ForbiddenException({
                errors: {
                    article: ['forbidden']
                }
            });
        }

        await this.articleRepository.remove(article);
    }
}