import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  isValidObjectId,
  type Model,
} from 'mongoose';

import {
  Notification,
  NotificationDocument,
  NotificationType,
} from './notification.schema.js';

export interface CreateNotificationInput {
  recipientId: string;
  actorId?: string | null;
  type: NotificationType;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
  data?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async create(input: CreateNotificationInput) {
    return await this.notificationModel.create({
      recipientId: input.recipientId,
      actorId: input.actorId ?? null,
      type: input.type,
      message: input.message,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      data: input.data ?? {},
    });
  }

  async findForUser(
    recipientId: string,
    unreadOnly = false,
  ) {
    const filter = unreadOnly
      ? { recipientId, isRead: false }
      : { recipientId };

    return await this.notificationModel
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec();
  }

  async markAsRead(
    recipientId: string,
    notificationId: string,
  ) {
    if (!isValidObjectId(notificationId)) {
      throw new NotFoundException('Notification not found');
    }

    const notification =
      await this.notificationModel.findOneAndUpdate(
        {
          _id: notificationId,
          recipientId,
        },
        {
          $set: {
            isRead: true,
            readAt: new Date(),
          },
        },
        { new: true },
      );

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return notification;
  }

  async markAllAsRead(recipientId: string) {
    const result = await this.notificationModel.updateMany(
      {
        recipientId,
        isRead: false,
      },
      {
        $set: {
          isRead: true,
          readAt: new Date(),
        },
      },
    );

    return {
      updatedCount: result.modifiedCount,
    };
  }
}