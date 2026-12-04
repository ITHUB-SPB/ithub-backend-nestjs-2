import { Injectable, ConflictException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ConfigService } from "@nestjs/config";

import { UserCreateRequestDto } from "./dtos/user-create.dto.js";
import { User } from "./entities/user.entity.js";

import { JwtSigner, JwtVerifier, PasswordHasher } from "@nestjs/authentication";

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly config: ConfigService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async hashPassword(plainPassword: string): Promise<string> {
    return this.passwordHasher.hash(plainPassword);
  }

  async createAccessToken(payload: User): Promise<string> {
    // быть готовым к ошибкам
    return new JwtSigner({
      key: this.config.getOrThrow<string>("JWT_SECRET"),
    }).sign({
      sub: JSON.stringify(payload),
    });
  }

  async getUserById(id: string): Promise<User | null> {
    return this.userRepository.findOneBy({ id });
  }

  async getUserByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOneBy({
      email,
    });
  }

  async getUserByToken(token: string): Promise<User | null> {
    if (!token) {
      return null;
    }

    const parsedToken = token.match(/^(Token|Bearer) (.+)$/);

    if (!parsedToken || !parsedToken?.at(2)) {
      return null;
    }

    const verifier = new JwtVerifier({
      key: this.config.getOrThrow<string>("JWT_SECRET"),
    });

    try {
      const result = await verifier.verify(parsedToken.at(2)!);
      if (!result.sub) {
        throw new Error("No subject in result");
      }
      return JSON.parse(result.sub);
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  async verifyPassword(
    plainPassword: string,
    correctHashedPassword: string | undefined,
  ): Promise<boolean> {
    return this.passwordHasher.verify(plainPassword, correctHashedPassword);
  }

  async register(createUserDto: UserCreateRequestDto): Promise<User> {
    const { username, email, password } = createUserDto.user;

    const existingByUsername = await this.userRepository.findOneBy({
      username,
    });
    if (existingByUsername) {
      throw new ConflictException({
        errors: { username: ["has already been taken"] },
      });
    }

    const existingByEmail = await this.getUserByEmail(email);
    if (existingByEmail) {
      throw new ConflictException({
        errors: { email: ["has already been taken"] },
      });
    }

    const hashedPassword = await this.hashPassword(password);

    const userToCreate = this.userRepository.create({
      username,
      email,
      password: hashedPassword,
    });

    return await this.userRepository.save(userToCreate);
  }

  async getUserByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { username } });
  }
}
