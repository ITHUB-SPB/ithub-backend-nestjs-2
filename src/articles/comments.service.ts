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

import { Article } from "./entities/article.entity.js";
import { isUUID } from "class-validator";

@Injectable()
export class CommentsService {
    constructor(
        @InjectRepository(Comment)
        private readonly commentRepository: Repository<Comment>,

        private readonly authService: AuthService,
        private readonly authorizationService: AuthorizationService,
        @InjectRepository(Article)
        private readonly articleRepository: Repository<Article>,
    ) {}
    private async assertArticleExists(slug: string) {
        const article = await this.articleRepository.findOneBy({ slug });

        if (!article) {
            throw new NotFoundException({
                errors: { article: ["not found"] },
            });
        }
    }
    async create(
        createCommentDtoWithUser: CreateCommentDto & {
            userEmail: string;
            slug: string;
        },
    ) {
        await this.assertArticleExists(createCommentDtoWithUser.slug);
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
                    following: false,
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

    async remove(user: User, id: string, slug: string) {
        await this.assertArticleExists(slug);

        const comment = isUUID(id) ? await this.findOne(id) : null;

        if (!comment || comment.slug !== slug) {
            throw new NotFoundException({
                errors: { comment: ["not found"] },
            });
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
        await this.assertArticleExists(slug);
        return this.commentRepository.find({
            where: { slug },
            relations: { author: true },
        });
    }
}
