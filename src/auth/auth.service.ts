import { argon2 } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { UserCreateRequestDto } from "./dtos/user-create.dto.js";
import { User } from "./entities/user.entity.js";
import { Role } from "./entities/role.entity.js";

import { ConfigService } from "@nestjs/config";
import { PasswordHasher } from "@nestjs/authentication";

import { UserUpdateRequestDto } from "./dtos/user-create.dto.js";

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly configService: ConfigService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async hashPassword(plainPassword: string): Promise<string> {
    return new Promise((resolve, reject) => {
      argon2(
        "argon2id",
        {
          message: plainPassword,
          nonce: this.configService.getOrThrow<string>("ARGON2_KEY"),
          parallelism: 4,
          tagLength: 64,
          memory: 65536,
          passes: 3,
        },
        (error, result) => {
          if (error) {
            reject(error);
          }
          resolve(result.toString("hex"));
        },
      );
    });
  }

  async markVerified(userId: string, email: string): Promise<boolean> {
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
    return this.userRepository.find();
  }

  async getUserById(userId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    const user = await this.getUserById(userId);

    if (!user) {
      return;
    }

    user.password = passwordHash;

    await this.userRepository.save(user);
  }

  async getUserByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email },
      relations: { role: true },
    });
  }

  async getUserByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOneBy({ username });
  }

  async verifyPassword(
    plainPassword: string,
    correctHashedPassword: string,
  ): Promise<boolean> {
    if (correctHashedPassword.startsWith("$scrypt$")) {
      return this.passwordHasher.verify(plainPassword, correctHashedPassword);
    }

    const hashedPassword = await this.hashPassword(plainPassword);

    return hashedPassword === correctHashedPassword;
  }

  async register(createUserDto: UserCreateRequestDto): Promise<User> {
    const hashedPassword = await this.hashPassword(createUserDto.user.password);

    const role = await this.roleRepository.findOneOrFail({
      where: {
        id: createUserDto.user.role ?? "author",
      },
    });

    const userToCreate = this.userRepository.create({
      ...createUserDto.user,
      password: hashedPassword,
      role,
    });

    return await this.userRepository.save(userToCreate);
  }

  async updateUser(userId: string, dto: UserUpdateRequestDto): Promise<User> {
    const user = await this.userRepository.findOneByOrFail({
      id: userId,
    });

    const data = dto.user;

    if (data.username !== undefined) {
      user.username = data.username;
    }

    if (data.email !== undefined && data.email !== user.email) {
      user.email = data.email;
      user.emailVerified = false;
    }

    if (data.bio !== undefined) {
      user.bio = data.bio === "" ? null : data.bio;
    }

    if (data.image !== undefined) {
      user.image = data.image === "" ? null : data.image;
    }

    if (data.password !== undefined) {
      user.password = await this.hashPassword(data.password);
    }

    return this.userRepository.save(user);
  }
}
