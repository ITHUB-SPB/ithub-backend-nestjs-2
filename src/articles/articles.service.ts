import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthorizationService } from '@nestjs/authorization';
import { In, Repository } from 'typeorm';
import { CreateArticleDto } from './dto/create-article.dto.js';
import { ArticleQuery, UpdateArticle } from './dto/social.dto.js';
import { ArticlesPolicy } from './articles.policy.js';
import { Article } from './entities/article.entity.js';
import { Comment, Favorite, Follow } from './entities/social.entity.js';
import { User } from '../auth/entities/user.entity.js';
import { ProfileResult } from '../auth/dtos/profile.dto.js';
import { ArticleResponseDto } from './dto/article.dto.js';
import { Notifications } from '../notifications/notifications.service.js';

@Injectable()
export class ArticlesService {
    constructor(@InjectRepository(Article) private readonly articles: Repository<Article>,
        private readonly authorization: AuthorizationService, private readonly notices: Notifications) {}
    private get db() { return this.articles.manager }

    async findOne(slug: string) {
        const article = await this.articles.findOne({ where: { slug }, relations: { author: true } })
        if (!article) throw new NotFoundException({ errors: { article: ['not found'] } })
        return article
    }

    private async following(authors: User[], viewer: User | null) {
        if (!viewer || !authors.length) return new Set<string>()
        const rows = await this.db.findBy(Follow, { followerId: viewer.id, authorId: In(authors.map(author => author.id)) })
        return new Set(rows.map(row => row.authorId))
    }

    private async present(articles: Article[], viewer: User | null) {
        if (!articles.length) return []
        const followed = await this.following(articles.map(article => article.author), viewer)
        const stats = await this.db.createQueryBuilder(Favorite, 'f').select('f.articleId', 'id')
            .addSelect('COUNT(*)::int', 'count').addSelect('BOOL_OR(f.userId = :viewer)', 'mine')
            .where('f.articleId IN (:...ids)', { ids: articles.map(article => article.id) })
            .setParameter('viewer', viewer?.id ?? null).groupBy('f.articleId')
            .getRawMany<{ id: string; count: number; mine: boolean }>()
        const byId = new Map(stats.map(row => [row.id, row]))
        return articles.map(article => ({
            title: article.title, slug: article.slug, body: article.body, description: article.description,
            tagList: article.tagList, createdAt: article.createdAt, updatedAt: article.updatedAt,
            favorited: byId.get(article.id)?.mine ?? false, favoritesCount: byId.get(article.id)?.count ?? 0,
            author: new ProfileResult(article.author, followed.has(article.author.id)),
        }))
    }

    async single(article: Article, viewer: User | null) {
        const [result] = await this.present([article], viewer)
        return new ArticleResponseDto(result)
    }

    async list(query: ArticleQuery, viewer: User | null, feed = false) {
        const qb = this.articles.createQueryBuilder('a').innerJoinAndSelect('a.author', 'author')
        if (feed) qb.innerJoin(Follow, 'follow', 'follow.authorId = author.id AND follow.followerId = :viewer', { viewer: viewer!.id })
        if (query.author) qb.andWhere('author.username = :author', { author: query.author })
        if (query.tag) qb.andWhere(':tag = ANY(a.tagList)', { tag: query.tag })
        if (query.favorited) qb.innerJoin(Favorite, 'f', 'f.articleId = a.id')
            .innerJoin(User, 'fan', 'fan.id = f.userId AND fan.username = :fan', { fan: query.favorited })
        const articlesCount = await qb.getCount()
        const rows = query.limit === 0 ? [] : await qb.orderBy('a.createdAt', 'DESC').addOrderBy('a.id', 'DESC')
            .skip(query.offset).take(query.limit).getMany()
        const articles = (await this.present(rows, viewer)).map(({ body: _body, ...summary }) => summary)
        return { articles, articlesCount }
    }

    async create({ article }: CreateArticleDto, author: User) {
        const saved = await this.articles.save(this.articles.create({ ...article, tagList: article.tagList ?? [], author }))
        return this.single(saved, author)
    }

    private async editable(user: User, slug: string) {
        const article = await this.findOne(slug)
        if (!await this.authorization.can(ArticlesPolicy, 'remove', user, article)) {
            throw new ForbiddenException({ errors: { article: ['forbidden'] } })
        }
        return article
    }

    async update(user: User, slug: string, { article: changes }: UpdateArticle) {
        const article = await this.editable(user, slug)
        const rename = changes.title !== undefined && changes.title !== article.title
        this.articles.merge(article, changes)
        if (rename) article.setSlug()
        return this.single(await this.articles.save(article), user)
    }

    async remove(user: User, slug: string) {
        const article = await this.editable(user, slug)
        await this.articles.delete(article.id)
    }

    async favorite(slug: string, user: User, enabled: boolean) {
        const article = await this.findOne(slug)
        const key = { articleId: article.id, userId: user.id }
        await this.db.transaction(async tx => {
            if (!enabled) { await tx.delete(Favorite, key); return }
            const inserted = await tx.createQueryBuilder().insert().into(Favorite).values(key).orIgnore().returning('*').execute()
            if (inserted.raw.length) await this.notices.enqueue(tx, article.author.id, user, 'favorite', slug)
        })
        void this.notices.flush()
        return this.single(article, user)
    }

    private commentResult(row: Comment, followed: Set<string>) {
        return { id: row.id, body: row.body, createdAt: row.createdAt, updatedAt: row.updatedAt,
            author: new ProfileResult(row.author, followed.has(row.author.id)) }
    }

    async comment(slug: string, body: string, user: User) {
        const article = await this.findOne(slug)
        const row = await this.db.transaction(async tx => {
            const row = await tx.save(Comment, tx.create(Comment, { articleId: article.id, author: user, body }))
            await this.notices.enqueue(tx, article.author.id, user, 'comment', slug)
            return row
        })
        void this.notices.flush()
        return { comment: this.commentResult(row, new Set()) }
    }

    async comments(slug: string, viewer: User | null) {
        const article = await this.findOne(slug)
        const rows = await this.db.find(Comment, { where: { articleId: article.id }, relations: { author: true }, order: { createdAt: 'ASC', id: 'ASC' } })
        const followed = await this.following(rows.map(row => row.author), viewer)
        return { comments: rows.map(row => this.commentResult(row, followed)) }
    }

    async removeComment(slug: string, id: number, user: User) {
        const article = await this.findOne(slug)
        const comment = await this.db.findOne(Comment, { where: { id, articleId: article.id }, relations: { author: true } })
        if (!comment) throw new NotFoundException({ errors: { comment: ['not found'] } })
        if (!await this.authorization.can(ArticlesPolicy, 'removeComment', user, comment)) throw new ForbiddenException({ errors: { comment: ['forbidden'] } })
        await this.db.delete(Comment, comment.id)
    }
}
