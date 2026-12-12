import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { AuthorizationService } from "@nestjs/authorization";
import { Repository } from "typeorm";

import { AuthService } from "../auth/auth.service.js";
import { User } from "../auth/entities/user.entity.js";

import { CreateCommentDto } from "./dto/create-comment.dto.js";
import { Comment } from "./entities/comment.entity.js";
import { CommentsPolicy } from "./comments.policy.js";

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment)
    private readonly commentRepository: Repository<Comment>,

    private readonly authService: AuthService,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async create(
    createCommentDtoWithUser: CreateCommentDto & {
      userEmail: string;
      slug: string;
    },
  ) {
    const author = await this.authService.getUserByEmail(
      createCommentDtoWithUser.userEmail,
    );

    if (!author) {
      throw new UnauthorizedException("ошибка");
    }

    const newComment = this.commentRepository.create({
      body: createCommentDtoWithUser.comment.body,
      slug: createCommentDtoWithUser.slug,
      author,
    });
    const saved = await this.commentRepository.save(newComment);
    return {
      comment: {
        ...saved,
        author: {
          ...saved.author,
          bio: saved.author.bio ?? "",
          image: saved.author.image ?? "",
        },
      },
    };
  }

  async findOne(id: string): Promise<Comment | null> {
    return this.commentRepository.findOne({
      where: { id },
      relations: { author: true },
    });
  }

  async remove(user: User, id: string) {
    const comment = await this.findOne(id);

    if (!comment) {
      throw new NotFoundException("ошибка");
    }

    const hasRights = await this.authorizationService.can(
      CommentsPolicy,
      "remove",
      user,
      comment,
    ); // возможно, заменить на .authorize

    if (!hasRights) {
      throw new ForbiddenException({
        errors: {
          comment: ["forbidden"],
        },
      });
    }

    await this.commentRepository.remove(comment);

    return;
  }

  async findByArticleSlug(slug: string) {
    return this.commentRepository.find({
      where: { slug },
      relations: { author: true },
    });
  }
}

