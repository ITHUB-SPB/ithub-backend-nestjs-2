import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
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
  ) {}

  private async makeUniqueSlug(
    title: string,
    currentId?: string,
    repository = this.articleRepository,
  ) {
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
      throw new ForbiddenException({
        statusCode: 403,
        message: "Insufficient permissions",
      });
    }
  }

  async create(
    createArticleDtoWithUser: CreateArticleDto & { userEmail: string },
  ): Promise<Article> {
    const author = await this.authService.getUserByEmail(
      createArticleDtoWithUser.userEmail,
    );

    if (!author) {
      throw new UnauthorizedException({
        statusCode: 401,
        message: "Authenticated user was not found",
      });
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
      isPublished: false,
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

  async findOneForModeration(
    user: User,
    slug: string,
  ): Promise<Article> {
    const article = await this.findOne(slug);

    if (!article) {
      throw new NotFoundException({
        statusCode: 404,
        message: "Article not found",
      });
    }

    const hasRights = await this.authorizationService.can(
      ArticlesPolicy,
      "moderate",
      user,
      article,
    );

    if (!hasRights) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Insufficient permissions",
      });
    }

    return article;
  }

  async update(
    user: User,
    article: Article,
    dto: UpdateArticleDto,
  ): Promise<Article> {
    return this.articleRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Article);
      this.assertCanManage(user, article);

      const fields = dto.article;
      if (fields.title !== undefined && fields.title !== article.title) {
        article.title = fields.title;
        article.slug = await this.makeUniqueSlug(
          fields.title,
          article.id,
          repository,
        );
      }
      if (fields.description !== undefined)
        article.description = fields.description;
      if (fields.body !== undefined) article.body = fields.body;

      if (fields.tagList !== undefined) {
        article.tagList = [...new Set(fields.tagList)];
        await this.tagsService.addMissing(article.tagList, manager);
      }
      if (article.author?.id === user.id) {
        article.isPublished = false;
      }
      return repository.save(article);
    });
  }

  async moderate(
    user: User,
    article: Article,
    isPublished: boolean,
  ): Promise<Article> {
    const hasRights = await this.authorizationService.can(
      ArticlesPolicy,
      "moderate",
      user,
      article,
    );

    if (!hasRights) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Insufficient permissions",
      });
    }

    article.isPublished = isPublished;

    return this.articleRepository.save(article);
  }

  async remove(user: User, slug: string): Promise<void> {
    const article = await this.findOne(slug);

    if (!article) {
      throw new NotFoundException({
        statusCode: 404,
        message: "Article not found",
      });
    }

    const hasRights = await this.authorizationService.can(
      ArticlesPolicy,
      "remove",
      user,
      article,
    ); // возможно, заменить на .authorize

    if (!hasRights) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Insufficient permissions",
      });
    }

    await this.articleRepository.remove(article);
  }
}
