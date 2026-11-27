import { argon2 } from 'node:crypto'
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { UserCreateRequestDto } from './dtos/user-create.dto.js';
import { User } from './entities/user.entity.js';
import { Role } from './entities/role.entity.js';

<<<<<<< HEAD
const argon2Key = '69f21d6966c50daf' // TODO: перенести в env, принимать через ConfigService
=======
import { JwtSigner, JwtVerifier } from '@nestjs/authentication'

const argon2Key = '69f21d6966c50daf'
const jwtSecretKey = '63ab69f21d6966c50dafd3f7c607ddd8'

>>>>>>> 476c346 (я_хочу_плакать)

@Injectable()
export class AuthService {
    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        @InjectRepository(Role)
        private readonly roleRepository: Repository<Role>,
    ) { }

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
                    reject(error)
                    return
                }
                resolve(result.toString('hex'))
            })
        })
    }

    async markVerified(userId: string, email: string): Promise<boolean> {
        const user = await this.userRepository.findOneBy({
            id: userId,
            email
        })

        if (!user) {
            return false
        }

        await this.userRepository.save({
            ...user,
            emailVerified: true
        })

        return true
    }

    async getUsers(): Promise<User[]> {
        return this.userRepository.find()
    }

    async getUserById(userId: string): Promise<User | null> {
        return this.userRepository.findOneBy({
            id: userId
        })
    }

    async getUserByEmail(email: string): Promise<User | null> {
        return this.userRepository.findOneBy({
            email
        })
    }

<<<<<<< HEAD
=======
    async getUserByUsername(username: string): Promise<User | null> {
        return this.userRepository.findOneBy({ username })
    }

    async getUserByToken(token: string): Promise<User | null> {
        if (!token) {
            return null
        }

        const parsedToken = token.match(/^(Token|Bearer) (.+)$/)

        if (!parsedToken || !parsedToken?.at(2)) {
            return null
        }

        const verifier = new JwtVerifier({ key: jwtSecretKey })

        try {
            const result = await verifier.verify(parsedToken.at(2)!)
            if (!result.sub) {
                throw new Error('No subject in result')
            }
            const tokenUser = JSON.parse(result.sub) as Partial<User>
            if (!tokenUser.email) {
                return null
            }
            return this.getUserByEmail(tokenUser.email)
        } catch {
            return null
        }
    }

>>>>>>> 476c346 (я_хочу_плакать)
    async verifyPassword(plainPassword: string, correctHashedPassword: string): Promise<boolean> {
        const hashedPassword = await this.hashPassword(plainPassword)

        return hashedPassword === correctHashedPassword
    }

    async register(createUserDto: UserCreateRequestDto): Promise<User> {
        const hashedPassword = await this.hashPassword(createUserDto.user.password)

        const role = await this.roleRepository.findOneOrFail({
            where: {
                id: createUserDto.user.role
            }
        })

        const userToCreate = this.userRepository.create({
<<<<<<< HEAD
            ...createUserDto.user,
            password: hashedPassword,
            role
=======
            username: createUserDto.user.username,
            email: createUserDto.user.email,
            password: hashedPassword
>>>>>>> 476c346 (я_хочу_плакать)
        })

        return await this.userRepository.save(userToCreate)
    }
}
