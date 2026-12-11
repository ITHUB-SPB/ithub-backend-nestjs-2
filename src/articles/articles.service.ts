import {
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { AuthorizationService } from "@nestjs/authorization";
import { Repository } from "typeorm";

import { ArticlesPolicy } from "./articles.policy.js";
import { Article } from "./entities/article.entity.js";
import { AuthService } from "../auth/auth.service.js";
import { User } from "../auth/entities/user.entity.js";
import { TagsService } from "./tags.service.js";

import {
  CreateArticleDto,
  UpdateArticleDto,
} from "./dto/create-article.dto.js";


const slugify = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "article";

@Injectable()
export class ArticlesService {
  constructor(
    @InjectRepository(Article)
    private readonly articleRepository: Repository<Article>,
    private readonly authService: AuthService,
    private readonly authorizationService: AuthorizationService,
    private readonly tagsService: TagsService,
  ) { }

  private async makeUniqueSlug(title: string, currentId?: string, repository = this.articleRepository) {
    const base = slugify(title);
    let candidate = base;
    let suffix = 2;

    while (true) {
      const existing = await repository.findOne({
        where: { slug: candidate },
      });
      if (!existing || existing.id === currentId) return candidate;
      candidate = base + "-" + suffix++;
    }
  }

  private assertCanManage(user: User, article: Article) {
    const isOwner = article.author?.id === user.id;
    const isSuperadmin = user.role?.id === "superadmin";
    if (!isOwner && !isSuperadmin) {
      throw new ForbiddenException();
    }
  }

  async create(
    createArticleDtoWithUser: CreateArticleDto & { userEmail: string },
  ): Promise<Article | null> {
    const author = await this.authService.getUserByEmail(
      createArticleDtoWithUser.userEmail,
    );

    if (!author) {
      return null;
    }

    // const newArticle = this.articleRepository.create({
    //   title: createArticleDtoWithUser.article.title,
    //   author,
    // });
    // return await this.articleRepository.save(newArticle);

    const fields = createArticleDtoWithUser.article;
    const article = this.articleRepository.create({
      title: fields.title,
      description: fields.description,
      body: fields.body,
      tagList: [...new Set(fields.tagList ?? [])],
      author,
    });

    article.slug = await this.makeUniqueSlug(fields.title);

    return this.articleRepository.manager.transaction(async (manager) => {
      await this.tagsService.addMissing(article.tagList, manager);
      return manager.save(article);
    });
  }

  async findOne(slug: string): Promise<Article | null> {
    return await this.articleRepository.findOne({
      where: { slug },
      relations: { author: true },
      lock: this.articleRepository.queryRunner?.isTransactionActive
        ? { mode: "pessimistic_write", tables: ["article"] }
        : undefined,
    });
  }

  async findAll(filters: {
    tag?: string;
    author?: string;
    limit?: string;
    offset?: string;
  }): Promise<{ articles: Article[]; articlesCount: number }> {
    const limit = this.parsePaginationValue(filters.limit, 20);
    const offset = this.parsePaginationValue(filters.offset, 0);
    const query = this.articleRepository
      .createQueryBuilder("article")
      .leftJoinAndSelect("article.author", "author")
      .orderBy("article.createdAt", "DESC")
      .addOrderBy("article.id", "DESC");

    if (filters.tag !== undefined) {
      query.andWhere(
        `CAST(article."tagList" AS jsonb) @> CAST(:tag AS jsonb)`,
        { tag: JSON.stringify([filters.tag]) },
      );
    }

    if (filters.author !== undefined) {
      query.andWhere("author.username = :author", {
        author: filters.author,
      });
    }

    const articlesCount = await query.getCount();
    const articles = await query.skip(offset).take(limit).getMany();

    return { articles, articlesCount };
  }

  private parsePaginationValue(value: string | undefined, defaultValue: number) {
    if (value === undefined) return defaultValue;

    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : defaultValue;
  }

  async update(user: User, article: Article, dto: UpdateArticleDto): Promise<Article> {
    return this.articleRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Article);
      this.assertCanManage(user, article);

      const fields = dto.article;
      if (fields.title !== undefined && fields.title !== article.title) {
        article.title = fields.title;
        article.slug = await this.makeUniqueSlug(fields.title, article.id, repository);
      }
      if (fields.description !== undefined) article.description = fields.description;
      if (fields.body !== undefined) article.body = fields.body;

      if (fields.tagList !== undefined) {
        article.tagList = [...new Set(fields.tagList)];
        await this.tagsService.addMissing(article.tagList, manager);
      }
      return repository.save(article);
    });
  }

  async remove(user: User, slug: string): Promise<void | null> {
    const article = await this.findOne(slug);

    if (!article) {
      return null
    }

    const hasRights = await this.authorizationService.can(
      ArticlesPolicy,
      "remove",
      user,
      article,
    ); // возможно, заменить на .authorize

    if (!hasRights) {
      return null
    }

    await this.articleRepository.remove(article);
  }
}
