import { Expose, Type } from "class-transformer";

export class CommentAuthorDto {
    @Expose() username: string;
    @Expose() bio: string;
    @Expose() image: string;
    @Expose() following: boolean;
}

export class CommentDto {
    @Expose() id: string;
    @Expose() createdAt: Date;
    @Expose() updatedAt: Date;
    @Expose() body: string;

    @Expose()
    @Type(() => CommentAuthorDto)
    author: CommentAuthorDto;
}

export class CommentsResponseDto {
    @Expose()
    @Type(() => CommentDto)
    comments: CommentDto[];

    constructor(partial: Partial<CommentsResponseDto>) {
        Object.assign(this, partial);
    }
}

export class CommentResponseDto {
    @Expose()
    @Type(() => CommentDto)
    comment: CommentDto;

    constructor(partial: Partial<CommentResponseDto>) {
        Object.assign(this, partial);
    }
}
