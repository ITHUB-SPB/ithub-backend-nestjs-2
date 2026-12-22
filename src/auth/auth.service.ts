import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import argon2 from 'argon2';
import { Repository } from 'typeorm';

import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { UserUpdateRequestDto } from './dtos/user-update.dto.js';
import { Role } from './entities/role.entity.js';
import { User } from './entities/user.entity.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly configService: ConfigService,
  ) {}

  private get argon2Key(): string | undefined {
    return this.configService.get<string>('ARGON2_KEY');
  }

  async hashPassword(plainPassword: string): Promise<string> {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
      ...(this.argon2Key ? { key: Buffer.from(this.argon2Key) } : {}),
    });
  }

  async verifyPassword(
    plainPassword: string,
    correctHashedPassword: string,
  ): Promise<boolean> {
    return argon2.verify(correctHashedPassword, plainPassword);
  }

  async markVerified(
    userId: string,
    email: string,
  ): Promise<boolean> {
    const user = await this.userRepository.findOneBy({
      id: userId,
      email,
    });

    if (!user) {
      return false;
    }

    await this.userRepository.save({
      ...user,
      emailVerified: true,
    });

    return true;
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.userRepository.update({ id: userId }, { password: passwordHash });
  }

  async getUsers(): Promise<User[]> {
    return this.userRepository.find({
      relations: { role: true },
    });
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
      image: 'default-avatar.png',
      role,
    });

    return await this.userRepository.save(userToCreate);
  }

  async updateUser(
    userId: string,
    dto: UserUpdateRequestDto,
  ): Promise<User> {
    const user = await this.getUserById(userId);
    if (!user) {
      throw new NotFoundException('not found');
    }

    const fields = dto.user;

    if (fields.username !== undefined) {
      const existing = await this.userRepository.findOneBy({
        username: fields.username,
      });
      if (existing && existing.id !== user.id) {
        throw new Error('username has already been taken');
      }
      user.username = fields.username;
    }

    if (fields.email !== undefined) {
      const existing = await this.userRepository.findOneBy({
        email: fields.email,
      });
      if (existing && existing.id !== user.id) {
        throw new Error('email has already been taken');
      }
      user.email = fields.email;
      user.emailVerified = false;
    }

    if (fields.password !== undefined) {
      user.password = await this.hashPassword(fields.password);
    }

    if (fields.image !== undefined) {
      user.image = fields.image ?? '';
    }

    if (fields.bio !== undefined) {
      user.bio = fields.bio ?? null;
    }

    return await this.userRepository.save(user);
  }

  async setImage(userId: string, image: string): Promise<User> {
    const user = await this.getUserById(userId);
    if (!user) {
      throw new NotFoundException('not found');
    }
    user.image = image;
    return await this.userRepository.save(user);
  }

  async banUser(email: string) {
    const user = await this.userRepository.findOneBy({ email });
    if (!user) {
      throw new NotFoundException('not found');
    }
    user.is_banned = true;
    await this.userRepository.save(user);

    return {
      message: `${user.email} забанен`,
    };
  }

  async unbanUser(email: string) {
    const user = await this.userRepository.findOneBy({ email });
    if (!user) {
      throw new NotFoundException('not found');
    }

    user.is_banned = false;
    await this.userRepository.save(user);

    return {
      message: `${user.email} разабанен`,
    };
  }

  async getUserByToken(token: string): Promise<User | null> {
    if (!token) return null;
    const cleanToken = token.replace(/^(Token|Bearer)\s+/i, '');
    try {
      const { JwtVerifier } = await import('@nestjs/authentication');
      const verifier = new JwtVerifier({
        key: this.configService.get<string>('JWT_SECRET')!,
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