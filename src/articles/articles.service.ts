import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import {
  CreateArticleDto,
  UpdateArticleDto,
} from "./dto/create-article.dto.js";
import { Article } from "./entities/article.entity.js";
import { TagsService } from "./tags.service.js";
import { AuthService } from "../auth/auth.service.js";
import { User } from "../auth/entities/user.entity.js";

const articleNotFound = () =>
  new NotFoundException({ errors: { article: ["not found"] } });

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
    private readonly tagsService: TagsService,
  ) {}

  async create(
    createArticleDtoWithUser: CreateArticleDto & { userEmail: string },
  ): Promise<Article | null> {
    const author = await this.authService.getUserByEmail(
      createArticleDtoWithUser.userEmail,
    );

    if (!author) {
      return null;
    }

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

  async findOne(slug: string, repository = this.articleRepository): Promise<Article> {
    const article = await repository.findOne({
      where: { slug },
      relations: { author: true },
      lock: repository.queryRunner?.isTransactionActive
        ? { mode: "pessimistic_write", tables: ["article"] }
        : undefined,
    });

    if (!article) {
      throw articleNotFound();
    }

    return article;
  }

  async update(user: User, slug: string, dto: UpdateArticleDto): Promise<Article> {
    return this.articleRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Article);
      const article = await this.findOne(slug, repository);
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

  async remove(user: User, slug: string): Promise<void> {
    const article = await this.findOne(slug);
    this.assertCanManage(user, article);
    await this.articleRepository.remove(article);
  }

  private assertCanManage(user: User, article: Article) {
    const isOwner = article.author?.id === user.id;
    const isSuperadmin = user.role?.id === "superadmin";
    if (!isOwner && !isSuperadmin) {
      throw new ForbiddenException();
    }
  }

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
}
