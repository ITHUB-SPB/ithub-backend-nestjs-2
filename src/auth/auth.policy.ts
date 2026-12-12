import { Policy } from '@nestjs/authorization';

import { User } from './entities/user.entity.js';

@Policy()
export class AuthPolicy {
  async viewAll(user: User | null) {
    return Boolean(
      user?.role.id === 'superadmin' || user?.role.id === 'moderator',
    );
  }

  async banUser(user: User | null) {
    return Boolean(
      user?.role.id === 'superadmin' || user?.role.id === 'moderator',
    );
  }
}
