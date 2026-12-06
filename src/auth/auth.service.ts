import { ConfigService } from '@nestjs/config';
import { PasswordHasher } from '@nestjs/authentication';
import type { UserUpdate } from './dtos/user-update.dto.js';
import { argon2 } from 'node:crypto'
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, QueryFailedError, Not } from 'typeorm';

import { ValidationErrorMessage } from '../common/validation.enum.js';
import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { User } from './entities/user.entity.js';
import { Role } from './entities/role.entity.js';


@Injectable()
export class AuthService {
    constructor(
        private readonly config: ConfigService,
        private readonly hasher: PasswordHasher,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        @InjectRepository(Role)
        private readonly roleRepository: Repository<Role>,
    ) { }

    async hashPassword(plainPassword: string): Promise<string> {
        return new Promise((resolve, reject) => {
            argon2('argon2id', {
                message: plainPassword,
                nonce: this.config.getOrThrow<string>('ARGON2_KEY'),
                parallelism: 4,
                tagLength: 64,
                memory: 65536,
                passes: 3,
            }, (error, result) => {
                if (error) {
                    return reject(error)
                }
                resolve(result.toString('hex'))
            })
        })
    }

    async markVerified(userId: string, email: string): Promise<boolean> {
        const result = await this.userRepository.update({ id: userId, email }, { emailVerified: true })
        return result.affected === 1
    }

    async getUsers(): Promise<User[]> {
        return this.userRepository.find()
    }

    async getUserById(userId: string): Promise<User | null> {
        return this.userRepository.findOneBy({
            id: userId
        })
    }

    getUserByUsername(username: string): Promise<User | null> {
        return this.userRepository.findOneBy({ username })
    }

    async getUserByEmail(email: string): Promise<User | null> {
        return await this.userRepository.findOneBy({ email }) ?? this.userRepository.findOneBy({ email: email.toLowerCase() })
    }

    async verifyPassword(plainPassword: string, correctHashedPassword: string): Promise<boolean> {
        if (correctHashedPassword.startsWith('$scrypt$')) return this.hasher.verify(plainPassword, correctHashedPassword)
        const hashedPassword = await this.hashPassword(plainPassword)

        return hashedPassword === correctHashedPassword
    }

    async register(createUserDto: UserCreateRequestDto): Promise<User> {
        const hashedPassword = await this.hashPassword(createUserDto.user.password)

        const role = await this.roleRepository.findOneOrFail({
            where: {
                id: 'author'
            }
        })

        const userToCreate = this.userRepository.create({
            ...createUserDto.user,
            email: createUserDto.user.email.toLowerCase(),
            password: hashedPassword,
            role
        })

        return this.saveUser(userToCreate)
    }

    async update(user: User, changes: UserUpdate) {
        const updates = { ...changes }
        if (updates.email) updates.email = updates.email.toLowerCase()
        if (updates.password) updates.password = await this.hashPassword(updates.password)
        if (updates.email && updates.email !== user.email) user.emailVerified = false
        return this.saveUser(this.userRepository.merge(user, updates))
    }

    async storePassword(userId: string, hash: string) {
        await this.userRepository.update(userId, { password: hash })
    }

    private async saveUser(userToCreate: User) {
        try {
            return await this.userRepository.save(userToCreate)
        } catch (error) {
            if (error instanceof QueryFailedError && error.driverError.code === '23505') {
                for (const field of ['username', 'email'] as const) {
                    if (await this.userRepository.existsBy({ [field]: userToCreate[field], ...(userToCreate.id && { id: Not(userToCreate.id) }) })) {
                        throw new ConflictException({ errors: { [field]: [ValidationErrorMessage.CONFLICT] } })
                    }
                }
            }
            throw error
        }
    }
}
