import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { EmailTokenPurpose } from '@nestjs/authentication';
import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';

import { ValidationErrorMessage } from '../common/validation.enum.js';
import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { EmailToken } from './entities/email-token.entity.js';
import { Role } from './entities/role.entity.js';
import { User } from './entities/user.entity.js';

@Injectable()
export class AuthService {
  private readonly argon2Key: string;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(EmailToken)
    private readonly emailTokenRepository: Repository<EmailToken>,
    private readonly configService: ConfigService,
  ) {
    this.argon2Key = this.configService.getOrThrow<string>('ARGON2_KEY');
  }

  async hashPassword(plainPassword: string): Promise<string> {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
      secret: Buffer.from(this.argon2Key),
    });
  }

  async markVerified(userId: string, email: string): Promise<boolean> {
    const user = await this.userRepository.findOneBy({ id: userId, email });
    if (!user) return false;

    await this.userRepository.save({ ...user, emailVerified: true });
    return true;
  }

  async getUsers(): Promise<User[]> {
    return this.userRepository.find({ relations: { role: true } });
  }

  async getUserById(userId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });
  }

  async getUserByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOneBy({ email });
  }

  async getUserByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOneBy({ username });
  }

  async verifyPassword(
    plainPassword: string,
    correctHashedPassword: string,
  ): Promise<boolean> {
    return argon2.verify(correctHashedPassword, plainPassword, {
      secret: Buffer.from(this.argon2Key),
    });
  }

  async register(createUserDto: UserCreateRequestDto): Promise<User> {
    const hashedPassword = await this.hashPassword(
      createUserDto.user.password,
    );

    const roleId = createUserDto.user.role ?? 'author';

    const role = await this.roleRepository.findOneOrFail({
      where: { id: roleId },
    });

    const userToCreate = this.userRepository.create({
      ...createUserDto.user,
      password: hashedPassword,
      image: createUserDto.user.image ?? 'default-avatar.png',
      role,
    });

    return await this.userRepository.save(userToCreate);
  }

  async updateUser(
    userId: string,
    data: Partial<{
      email: string;
      username: string;
      password: string;
      image: string;
      bio: string;
    }>,
  ): Promise<User> {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('not found');

    if (data.email && data.email !== user.email) {
      const existing = await this.userRepository.findOneBy({
        email: data.email,
      });
      if (existing) {
        throw new UnprocessableEntityException({
          errors: { email: [ValidationErrorMessage.TAKEN] },
        });
      }
      user.email = data.email;
    }

    if (data.username && data.username !== user.username) {
      const existing = await this.userRepository.findOneBy({
        username: data.username,
      });
      if (existing) {
        throw new UnprocessableEntityException({
          errors: { username: [ValidationErrorMessage.TAKEN] },
        });
      }
      user.username = data.username;
    }

    if (data.password) {
      user.password = await this.hashPassword(data.password);
    }

    if (data.image !== undefined) user.image = data.image;
    if (data.bio !== undefined) user.bio = data.bio;

    return this.userRepository.save(user);
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    const user = await this.userRepository.findOneBy({ email });
    if (!user) {
      return { message: 'If such user exists, email has been sent' };
    }

    const token = randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);

    await this.emailTokenRepository.save({
      id: token,
      purpose: 'passwordReset' as unknown as EmailTokenPurpose,
      userId: user.id,
      email,
      fingerprint: null,
      createdAt: now,
      expiresAt,
    });

    return { message: 'If such user exists, email has been sent' };
  }

  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const record = await this.emailTokenRepository.findOneBy({ id: token });

    if (
      !record ||
      record.purpose !== ('passwordReset' as unknown as EmailTokenPurpose)
    ) {
      throw new UnprocessableEntityException({
        errors: { token: ['is invalid'] },
      });
    }

    if (record.expiresAt.getTime() < Date.now()) {
      throw new UnprocessableEntityException({
        errors: { token: ['has expired'] },
      });
    }

    const user = await this.userRepository.findOneBy({ id: record.userId });
    if (!user) {
      throw new NotFoundException('not found');
    }

    user.password = await this.hashPassword(newPassword);
    await this.userRepository.save(user);

    await this.emailTokenRepository.delete({ id: token });

    return { message: 'Password has been reset' };
  }

  async banUser(email: string) {
    const user = await this.userRepository.findOneBy({ email });
    if (!user) {
      throw new NotFoundException('not found');
    }
    user.is_banned = true;
    await this.userRepository.save(user);

    return { message: `${user.email} забанен` };
  }

  async unbanUser(email: string) {
    const user = await this.userRepository.findOneBy({ email });
    if (!user) {
      throw new NotFoundException('not found');
    }

    user.is_banned = false;
    await this.userRepository.save(user);

    return { message: `${user.email} разабанен` };
  }

  async getUserByToken(token: string): Promise<User | null> {
    if (!token) return null;
    const cleanToken = token.replace(/^(Token|Bearer)\s+/i, '');
    try {
      const { JwtVerifier } = await import('@nestjs/authentication');
      const verifier = new JwtVerifier({
        key:
          process.env.JWT_SECRET ||
          '63ab69f21d6966c50dafd3f7c607ddd8',
      });
      const result = await verifier.verify(cleanToken);
      if (result && result.sub) {
        return await this.getUserById(result.sub);
      }
    } catch {
      return null;
    }
    return null;
  }
}