import {
    Controller,
    Post,
    Body,
    Param,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    SerializeOptions,
} from "@nestjs/common";
import {
    CurrentUser,
    Public,
    Authenticate,
    SessionCookieProvider,
    JwtBearerProvider,
} from "@nestjs/authentication";
import { ApiBearerAuth } from "@nestjs/swagger";
import { Can } from "@nestjs/authorization";

import { CommentsService } from "./comments.service.js";
import { CreateCommentDto } from "./dto/create-comment.dto.js";
import {
    CommentResponseDto,
    CommentsResponseDto,
} from "./dto/comment-response.dto.js";
import { User } from "../auth/entities/user.entity.js";

@Controller("api/articles")
export class CommentsController {
    constructor(private readonly commentsService: CommentsService) {}

    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true,
    })
    @Can.Anyone()
    @Post(":slug/comments")
    @SerializeOptions({
        type: CommentResponseDto,
        excludeExtraneousValues: true,
    })
    async create(
        @CurrentUser() user: User,
        @Param("slug") slug: string,
        @Body() dto: CreateCommentDto,
    ) {
        const result = await this.commentsService.create({
            ...dto,
            slug,
            userEmail: user.email,
        });
        return new CommentResponseDto(result);
    }

    @ApiBearerAuth("JWT")
    @Authenticate({
        providers: [SessionCookieProvider, JwtBearerProvider],
        verifiedEmail: true,
    })
    @Can.Anyone()
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete(":slug/comments/:id")
    remove(
        @CurrentUser() user: User,
        @Param("id") id: string,
        @Param("slug") slug: string,
    ) {
        return this.commentsService.remove(user, id, slug);
    }

    @Get(":slug/comments")
    @Public()
    @SerializeOptions({
        type: CommentsResponseDto,
        excludeExtraneousValues: true,
    })
    async findAll(@Param("slug") slug: string) {
        const comments = await this.commentsService.findByArticleSlug(slug);
        return new CommentsResponseDto({
            comments: comments.map((comment) => ({
                ...comment,
                author: {
                    ...comment.author,
                    bio: comment.author.bio ?? "",
                    image: comment.author.image ?? "",
                    following: false,
                },
            })),
        });
    }
}