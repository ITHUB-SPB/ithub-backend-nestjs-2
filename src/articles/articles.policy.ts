import { Policy } from '@nestjs/authorization'
import { User } from '../auth/entities/user.entity.js'
import { Article } from './entities/article.entity.js'

@Policy()
export class ArticlesPolicy {
    async remove(user: User | null, article: Article) {
    return Boolean(user && (user.role?.id === 'superadmin' || article.author?.id === user.id))
    }
}
