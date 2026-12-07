import { argon2 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { User } from './entities/user.entity.js';

import { JwtSigner, JwtVerifier } from '@nestjs/authentication';

const argon2Key = '69f21d6966c50daf';
const jwtSecretKey = process.env.JWT_SECRET ?? 'local-development-secret-key-for-nestjs-kt2';

@Injectable()
export class AuthService {
    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    async hashPassword(plainPassword: string): Promise<string> {
        return new Promise((resolve, reject) => {
            argon2('argon2id', {
                message: plainPassword,
                nonce: argon2Key,
                parallelism: 4,
                tagLength: 64,
                memory: 65536,
                passes: 3,
            }, (error, result) => {
                if (error) {
                    return reject(error);
                }

                resolve(result.toString('hex'));
            });
        });
    }

    async createAccessToken(user: User): Promise<string> {
        return new JwtSigner({ key: jwtSecretKey }).sign({
            sub: user.id
        });
    }

    async getUsers(): Promise<User[]> {
        return this.userRepository.find();
    }

    async getUserById(userId: string): Promise<User | null> {
        return this.userRepository.findOneBy({
            id: userId
        });
    }

    async getUserByEmail(email: string): Promise<User | null> {
        return this.userRepository.findOneBy({
            email
        });
    }

    async getUserByUsername(username: string): Promise<User | null> {
        return this.userRepository.findOneBy({
            username
        });
    }

    async getUserByToken(token: string): Promise<User | null> {
        if (!token) {
            return null;
        }

        const parsedToken = token.match(/^(Token|Bearer) (.+)$/);

        if (!parsedToken) {
            return null;
        }

        const verifier = new JwtVerifier({
            key: jwtSecretKey
        });

        try {
            const result = await verifier.verify(parsedToken[2]);

            if (!result.sub) {
                return null;
            }

            return this.getUserById(result.sub);
        } catch {
            return null;
        }
    }

    async markVerified(
        userId: string,
        email: string
    ): Promise<boolean> {
        const user = await this.userRepository.findOneBy({
            id: userId,
            email
        });

        if (!user) {
            return false;
        }

        user.emailVerified = true;

        await this.userRepository.save(user);

        return true;
    }

    async verifyPassword(
        plainPassword: string,
        correctHashedPassword: string
    ): Promise<boolean> {
        const hashedPassword = await this.hashPassword(plainPassword);

        return hashedPassword === correctHashedPassword;
    }

    async register(
        createUserDto: UserCreateRequestDto
    ): Promise<User> {
        const hashedPassword = await this.hashPassword(
            createUserDto.user.password
        );

        const userToCreate = this.userRepository.create({
            username: createUserDto.user.username,
            email: createUserDto.user.email,
            password: hashedPassword,
            role: {
                id: 'author'
            }
        });

        return await this.userRepository.save(userToCreate);
    }
}