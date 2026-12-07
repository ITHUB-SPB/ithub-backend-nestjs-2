import { Policy } from '@nestjs/authorization';
import { User } from '../auth/entities/user.entity.js';
import { Article } from './entities/article.entity.js';

@Policy()
export class ArticlesPolicy {
    async remove(user: User | null, article: Article) {
        if (!user) {
            return false;
        }

        return user.id === article.author.id
            || user.role?.id === 'moderator'
            || user.role?.id === 'superadmin';
    }
}