import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { AuthorizationService } from "@nestjs/authorization";
import { Repository } from "typeorm";

import { CreateArticleDto } from "./dto/create-article.dto.js";
import { ArticlesPolicy } from "./articles.policy.js";
import { Article } from "./entities/article.entity.js";
import { AuthService } from "../auth/auth.service.js";
import { User } from "../auth/entities/user.entity.js";

@Injectable()
export class ArticlesService {
  constructor(
    @InjectRepository(Article)
    private readonly articleRepository: Repository<Article>,

    private readonly authService: AuthService,
    private readonly authorizationService: AuthorizationService,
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

    const newArticle = this.articleRepository.create({
      title: createArticleDtoWithUser.article.title,
      author,
    });

    return await this.articleRepository.save(newArticle);
  }

  async findOne(slug: string): Promise<Article | null> {
    return this.articleRepository.findOneBy({
      slug,
    });
  }

  async remove(user: User, slug: string) {
    const article = await this.findOne(slug);

    if (!article) {
      throw new NotFoundException("пояснение");
    }

    const hasRights = await this.authorizationService.can(
      ArticlesPolicy,
      "remove",
      user,
      article,
    ); // возможно, заменить на .authorize

    if (!hasRights) {
      throw new ForbiddenException("пояснение");
    }

    await this.articleRepository.remove(article);

    return;
  }
}
