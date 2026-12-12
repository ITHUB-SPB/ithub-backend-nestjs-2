import { Policy } from '@nestjs/authorization';

import { User } from '../auth/entities/user.entity.js';
import { Comment } from './entities/comment.entity.js';
@Policy()
export class CommentsPolicy {
  async remove(user: User | null, comment: Comment) {
    return Boolean(
      user?.role?.id === 'superadmin' ||
      comment.author?.id === user?.id,
    );
  }
}
