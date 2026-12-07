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
      tagList: fields.tagList ?? [],
      author,
    });

    article.slug = await this.makeUniqueSlug(fields.title);
    return this.articleRepository.save(article);
  }

  async findOne(slug: string): Promise<Article> {
    const article = await this.articleRepository.findOne({
      where: { slug },
      relations: { author: true },
    });

    if (!article) {
      throw articleNotFound();
    }

    return article;
  }

  async update(user: User, slug: string, dto: UpdateArticleDto): Promise<Article> {
    const article = await this.findOne(slug);
    this.assertCanManage(user, article);

    const fields = dto.article;
    if (fields.title !== undefined && fields.title !== article.title) {
      article.title = fields.title;
      article.slug = await this.makeUniqueSlug(fields.title, article.id);
    }
    if (fields.description !== undefined) article.description = fields.description;
    if (fields.body !== undefined) article.body = fields.body;
    return this.articleRepository.save(article);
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

  private async makeUniqueSlug(title: string, currentId?: string) {
    const base = slugify(title);
    let candidate = base;
    let suffix = 2;

    while (true) {
      const existing = await this.articleRepository.findOne({
        where: { slug: candidate },
      });
      if (!existing || existing.id === currentId) return candidate;
      candidate = base + "-" + suffix++;
    }
  }
}
