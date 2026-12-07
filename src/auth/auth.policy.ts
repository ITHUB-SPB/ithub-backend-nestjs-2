import { Policy } from '@nestjs/authorization';
import { User } from './entities/user.entity.js';

@Policy()
export class AuthPolicy {
    async viewAll(user: User | null) {
        return user?.role?.id === 'superadmin';
    }
}