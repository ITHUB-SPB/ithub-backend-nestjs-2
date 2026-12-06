import { argon2, createHash, randomBytes } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';

import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { User } from './entities/user.entity.js';
import { Role, type RoleId } from './entities/role.entity.js';
import { EmailToken } from './entities/email-token.entity.js';

@Injectable()
export class AuthService {
  private readonly argon2Key = process.env.ARGON2_KEY ?? '69f21d6966c50daf';

  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    @InjectRepository(Role) @Optional() private readonly roleRepository?: Repository<Role>,
    @InjectRepository(EmailToken) @Optional() private readonly emailTokenRepository?: Repository<EmailToken>,
  ) {}

  async hashPassword(plainPassword: string): Promise<string> {
    return new Promise((resolve, reject) => {
      argon2('argon2id', {
        message: plainPassword,
        nonce: this.argon2Key,
        parallelism: 4,
        tagLength: 64,
        memory: 65536,
        passes: 3,
      }, (error, result) => error ? reject(error) : resolve(result.toString('hex')));
    });
  }

  async verifyPassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
    return (await this.hashPassword(plainPassword)) === hashedPassword;
  }

  getUsers(): Promise<User[]> {
    return this.userRepository.find({ relations: { role: true } });
  }

  getUserById(id: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { id }, relations: { role: true } });
  }

  getUserByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { email }, relations: { role: true } });
  }

  getUserByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { username }, relations: { role: true } });
  }

  async markVerified(userId: string, email: string): Promise<boolean> {
    const result = await this.userRepository.update({ id: userId, email }, { emailVerified: true });
    return (result.affected ?? 0) === 1;
  }

  async register(dto: UserCreateRequestDto): Promise<User> {
    const password = await this.hashPassword(dto.user.password);
    const role = await this.roleRepository?.findOneBy({ id: (dto.user.role ?? 'author') as RoleId });
    if (!role) throw new Error('Default author role is missing');
    return this.userRepository.save(this.userRepository.create({
      username: dto.user.username,
      email: dto.user.email,
      password,
      role,
      emailVerified: false,
    }));
  }

  async updateUser(user: User, changes: Partial<Pick<User, 'email' | 'username' | 'bio' | 'image' | 'password'>>): Promise<User> {
    const oldEmail = user.email;
    if (changes.password !== undefined) changes.password = await this.hashPassword(changes.password);
    if (changes.email !== undefined && changes.email !== oldEmail) user.emailVerified = false;
    Object.assign(user, changes);
    return this.userRepository.save(user);
  }

  async createPasswordResetToken(email: string): Promise<{ user: User; token: string } | null> {
    const user = await this.getUserByEmail(email);
    if (!user) return null;
    const token = randomBytes(32).toString('hex');
    const now = new Date();
    if (!this.emailTokenRepository) throw new Error('Email token storage is not configured');
    await this.emailTokenRepository.delete({ userId: user.id, purpose: 'password-reset' });
    await this.emailTokenRepository.save({
      id: createHash('sha256').update(token).digest('hex'),
      purpose: 'password-reset',
      userId: user.id,
      email: user.email,
      fingerprint: createHash('sha256').update(user.password).digest('hex'),
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    });
    await this.emailTokenRepository.delete({ expiresAt: LessThan(new Date()) });
    return { user, token };
  }

  async resetPassword(token: string, password: string): Promise<User | null> {
    const id = createHash('sha256').update(token).digest('hex');
    if (!this.emailTokenRepository) return null;
    const record = await this.emailTokenRepository.findOneBy({ id, purpose: 'password-reset' });
    if (!record || record.expiresAt <= new Date()) return null;
    const user = await this.getUserById(record.userId);
    const fingerprint = user && createHash('sha256').update(user.password).digest('hex');
    if (!user || fingerprint !== record.fingerprint || user.email !== record.email) return null;
    user.password = await this.hashPassword(password);
    user.emailVerified = true;
    await this.emailTokenRepository.delete({ userId: user.id, purpose: 'password-reset' });
    return this.userRepository.save(user);
  }
}
