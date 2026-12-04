import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';


@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(User)
    private readonly repo: Repository<User>,
  ) {}

  async findCredentials(email: string) {
    const user = await this.repo.findOne({ where: { email } });
    if (!user) return null;

    return {
      user: {
        id: String(user.id),
        email: user.email,
      },
      passwordHash: user.password,
    };
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.repo.update(userId, { password: passwordHash });
  }
}

