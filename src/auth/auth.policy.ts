import { Policy } from '@nestjs/authorization'
import { User } from './entities/user.entity.js'

@Policy()
export class AuthPolicy {
    signedIn(user: User | null) { return user != null }

    async viewAll(user: User | null) {
        return Boolean(user?.role.id === "superadmin")
    }
}
