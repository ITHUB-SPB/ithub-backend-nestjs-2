import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

export enum NotificationType {
  FollowCreated = 'follow.created',
  CommentCreated = 'comment.created',
  CommentDeleted = 'comment.deleted',
  ArticleCreated = 'article.created',
  ArticleUpdated = 'article.updated',
  ArticleDeleted = 'article.deleted',
  ArticlePublished = 'article.published',
}

export type NotificationDocument =
  HydratedDocument<Notification>;

@Schema({
  timestamps: true,
  versionKey: false,
})
export class Notification {
  @Prop({ required: true, index: true })
  recipientId!: string;

  @Prop({ default: null, index: true })
  actorId!: string | null;

  @Prop({
    required: true,
    enum: NotificationType,
  })
  type!: NotificationType;

  @Prop({ required: true })
  message!: string;

  @Prop({ default: false, index: true })
  isRead!: boolean;

  @Prop({ default: null })
  readAt!: Date | null;

  @Prop({ default: null })
  entityType!: string | null;

  @Prop({ default: null })
  entityId!: string | null;

  @Prop({
    type: Object,
    default: () => ({}),
  })
  data!: Record<string, unknown>;

  createdAt!: Date;
  updatedAt!: Date;
}

export const NotificationSchema =
  SchemaFactory.createForClass(Notification);

NotificationSchema.index({
  recipientId: 1,
  isRead: 1,
  createdAt: -1,
});