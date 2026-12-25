import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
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
  ) {}

  async hashPassword(plainPassword: string): Promise<string> {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: Number(process.env.ARGON2_MEMORY_COST ?? 65536),
      timeCost: Number(process.env.ARGON2_TIME_COST ?? 3),
      parallelism: Number(process.env.ARGON2_PARALLELISM ?? 4),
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

  async verifyPassword(plainPassword: string, correctHashedPassword: string): Promise<boolean> {
    return argon2.verify(correctHashedPassword, plainPassword);
  }

  async register(createUserDto: UserCreateRequestDto, uploadedImage?: string): Promise<User> {
    const hashedPassword = await this.hashPassword(createUserDto.user.password);
    const role = await this.roleRepository.findOneOrFail({
      where: { id: createUserDto.user.role ?? 'author' },
    });
    return this.userRepository.save(
      this.userRepository.create({
        ...createUserDto.user,
        password: hashedPassword,
        image: uploadedImage ?? createUserDto.user.image ?? 'default-avatar.png',
        role,
      }),
    );
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const user = await this.userRepository.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('not found');
    user.password = passwordHash;
    user.emailVerified = true;
    await this.userRepository.save(user);
  }

  async updateUser(userId: string, dto: UserUpdateRequestDto, image?: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });
    if (!user) throw new NotFoundException('not found');
    const input = dto.user;
    if (input.username !== undefined && input.username !== user.username) {
      const existing = await this.userRepository.findOneBy({ username: input.username });
      if (existing && existing.id !== user.id) {
        throw new UnprocessableEntityException({ errors: { username: ['has already been taken'] } });
      }
      user.username = input.username;
    }
    if (input.email !== undefined && input.email !== user.email) {
      const existing = await this.getUserByEmail(input.email);
      if (existing && existing.id !== user.id) {
        throw new UnprocessableEntityException({ errors: { email: ['has already been taken'] } });
      }
      user.email = input.email;
      user.emailVerified = false;
    }
    if (input.bio !== undefined) user.bio = input.bio;
    if (input.image !== undefined) user.image = input.image;
    if (image) user.image = image;
    if (input.password) user.password = await this.hashPassword(input.password);
    return this.userRepository.save(user);
  }

  async getUserByToken(token: string): Promise<User | null> {
    if (!token) return null;
    const cleanToken = token.replace(/^(Token|Bearer)\s+/i, '');
    try {
      const { JwtVerifier } = await import('@nestjs/authentication');
      const verifier = new JwtVerifier({
        key: process.env.JWT_SECRET ?? '63ab69f21d6966c50dafd3f7c607ddd8',
      });
      const result = await verifier.verify(cleanToken);
      return result?.sub ? this.getUserById(result.sub) : null;
    } catch {
      return null;
    }
  }
  async banUser(email: string) {
    const user = await this.userRepository.findOneBy({ email });
    if (!user) throw new NotFoundException('not found');
    user.is_banned = true;
    await this.userRepository.save(user);
    return { message: `${user.email} Р·Р°Р±Р°РЅРµРЅ` };
  }

  async unbanUser(email: string) {
    const user = await this.userRepository.findOneBy({ email });
    if (!user) throw new NotFoundException('not found');
    user.is_banned = false;
    await this.userRepository.save(user);
    return { message: `${user.email} СЂР°Р·Р±Р°РЅРµРЅ` };
  }
}
