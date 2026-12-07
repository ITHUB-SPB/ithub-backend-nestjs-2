import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { AuthorizationService } from "@nestjs/authorization";
import { Repository } from "typeorm";

import { ArticlesPolicy } from "./articles.policy.js";
import { Article } from "./entities/article.entity.js";
import { AuthService } from "../auth/auth.service.js";
import { User } from "../auth/entities/user.entity.js";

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
  ) { }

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
      tagList: fields.tagList ?? [],
      author,
    });

    article.slug = await this.makeUniqueSlug(fields.title);
    return this.articleRepository.save(article);
  }

  async findOne(slug: string): Promise<Article | null> {
    return await this.articleRepository.findOne({
      where: { slug },
      relations: { author: true },
    });
  }

  async update(user: User, article: Article, dto: UpdateArticleDto): Promise<Article> {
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
