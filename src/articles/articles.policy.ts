import { Policy } from '@nestjs/authorization';

import { User } from '../auth/entities/user.entity.js';
import { Article } from './entities/article.entity.js';

@Policy()
export class ArticlesPolicy {
  async remove(user: User | null, article: Article) {
    if (!user) {
      return false;
    }

    const isSuperAdmin = Boolean(user?.role?.id === 'superadmin');
    const isCreator = article.author.id === user.id;

    return isCreator || isSuperAdmin;
  }

  async moderate(user: User | null, article: Article) {
    if (!user) {
      return false;
    }

    const isModerator = user.role?.id === 'moderator';
    const isSuperAdmin = user.role?.id === 'superadmin';

    return isModerator || isSuperAdmin;
  }
}
