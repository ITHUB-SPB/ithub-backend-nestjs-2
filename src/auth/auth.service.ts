import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import argon2 from 'argon2';
import { Repository } from 'typeorm';

import { UserCreateRequestDto } from './dtos/user-create.dto.js';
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

  async getUsers(): Promise<User[]> {
    return this.userRepository.find({
      relations: { role: true },
    });
  }

  async getUserById(userId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: {
        id: userId,
      },
      relations: {
        role: true,
      },
    });
  }

  async getUserByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOneBy({
      email,
    });
  }

  async getUserByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOneBy({
      username,
    });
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
      where: {
        id: roleId,
      },
    });

    const userToCreate = this.userRepository.create({
      ...createUserDto.user,
      password: hashedPassword,
      image: 'default-avatar.png',
      role,
    });

    return await this.userRepository.save(userToCreate);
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