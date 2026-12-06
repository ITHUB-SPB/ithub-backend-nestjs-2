import type { Comment } from './entities/social.entity.js';
import { Policy } from '@nestjs/authorization'
import { User } from '../auth/entities/user.entity.js'
import { Article } from './entities/article.entity.js'

@Policy()
export class ArticlesPolicy {
    removeComment(user: User | null, comment: Comment) {
        return !!user && (user.id === comment.author.id || user.role?.id === 'superadmin')
    }

    async remove(user: User | null, article: Article) {
        return Boolean(user && (user.id === article.author.id || user.role?.id === "superadmin"))
    }
}
