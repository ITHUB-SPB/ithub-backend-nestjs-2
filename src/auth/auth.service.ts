import { argon2 } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { PasswordHasher } from "@nestjs/authentication";

import { UserCreateRequestDto } from "./dtos/user-create.dto.js";
import { User } from "./entities/user.entity.js";

@Injectable()
export class AuthService {
    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    private readonly passwordHasher = new PasswordHasher();

    async hashPassword(plainPassword: string): Promise<string> {
        const argon2Key = process.env.ARGON2_KEY;

        if (!argon2Key) {
            throw new Error("ARGON2_KEY is missing");
        }

        return new Promise((resolve, reject) => {
            argon2(
                "argon2id",
                {
                    message: plainPassword,
                    nonce: argon2Key,
                    parallelism: 4,
                    tagLength: 64,
                    memory: 65536,
                    passes: 3,
                },
                (error, result) => {
                    if (error) {
                        return reject(error);
                    }

                    resolve(result.toString("hex"));
                },
            );
        });
    }

    async verifyPassword(
        plainPassword: string,
        correctHashedPassword: string,
    ): Promise<boolean> {
        if (correctHashedPassword.startsWith("$scrypt$")) {
            return this.passwordHasher.verify(
                plainPassword,
                correctHashedPassword,
            );
        }

        const hashedPassword =
            await this.hashPassword(plainPassword);

        return hashedPassword === correctHashedPassword;
    }

    async getUsers(): Promise<User[]> {
        return this.userRepository.find();
    }

    async getUserById(userId: string): Promise<User | null> {
        return this.userRepository.findOneBy({
            id: userId,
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

        user.emailVerified = true;

        await this.userRepository.save(user);

        return true;
    }

    async register(
        createUserDto: UserCreateRequestDto,
    ): Promise<User> {
        const hashedPassword = await this.hashPassword(
            createUserDto.user.password,
        );

        const userToCreate = this.userRepository.create({
            username: createUserDto.user.username,
            email: createUserDto.user.email,
            password: hashedPassword,
            role: {
                id: "author",
            },
        });

        return this.userRepository.save(userToCreate);
    }

    async updateUser(
        userId: string,
        data: {
            username?: string;
            email?: string;
            password?: string;
            bio?: string;
            image?: string;
        },
    ): Promise<User | null> {
        const user = await this.getUserById(userId);

        if (!user) {
            return null;
        }

        if (data.username !== undefined) {
            user.username = data.username;
        }

        if (data.email !== undefined && data.email !== user.email) {
            user.email = data.email;
            user.emailVerified = false;
        }

        if (data.password !== undefined) {
            user.password = await this.hashPassword(data.password);
        }

        if (data.bio !== undefined) {
            user.bio = data.bio;
        }

        if (data.image !== undefined) {
            user.image = data.image;
        }

        return this.userRepository.save(user);
    }

    async resetPassword(
        userId: string,
        passwordHash: string,
    ): Promise<void> {
        await this.userRepository.update(userId, {
            password: passwordHash,
        });
    }
}