import { JwtVerifier } from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import argon2 from 'argon2';
import { vi } from 'vitest';

import { AuthService } from './auth.service.js';
import { Role } from './entities/role.entity.js';
import { User } from './entities/user.entity.js';

vi.mock('argon2', () => ({
  default: {
    hash: vi.fn(),
    verify: vi.fn(),
    argon2id: 2,
  },
}));

describe('AuthService', () => {
  let service: AuthService;

  const userRepository = {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    create: vi.fn(),
    save: vi.fn(),
  };

  const roleRepository = {
    findOneOrFail: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
        {
          provide: getRepositoryToken(Role),
          useValue: roleRepository,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should hash password', async () => {
    vi.mocked(argon2.hash).mockResolvedValue('hashed-password');

    const result = await service.hashPassword('password');

    expect(result).toBe('hashed-password');
  });

  it('should verify password', async () => {
    vi.mocked(argon2.verify).mockResolvedValue(true);

    const result = await service.verifyPassword(
      'password',
      'hashed-password',
    );

    expect(result).toBe(true);
  });

  it('should reject incorrect password', async () => {
    vi.mocked(argon2.verify).mockResolvedValue(false);

    const result = await service.verifyPassword(
      'wrong-password',
      'hashed-password',
    );

    expect(result).toBe(false);
  });

  it('should return all users', async () => {
    const users = [{ id: '1' }];

    userRepository.find.mockResolvedValue(users);

    expect(await service.getUsers()).toEqual(users);
  });

  it('should return user by id', async () => {
    const user = { id: '1' };

    userRepository.findOne.mockResolvedValue(user);

    expect(await service.getUserById('1')).toEqual(user);
  });

  it('should return user by email', async () => {
    const user = { email: 'test@example.com' };

    userRepository.findOneBy.mockResolvedValue(user);

    expect(await service.getUserByEmail('test@example.com')).toEqual(
      user,
    );
  });

  it('should verify user email', async () => {
    const user = {
      id: '1',
      email: 'test@example.com',
      emailVerified: false,
    };

    userRepository.findOneBy.mockResolvedValue(user);

    expect(await service.markVerified('1', user.email)).toBe(true);

    expect(userRepository.save).toHaveBeenCalledWith({
      ...user,
      emailVerified: true,
    });
  });

  it('should not verify missing user', async () => {
    userRepository.findOneBy.mockResolvedValue(null);

    expect(await service.markVerified('1', 'test@example.com')).toBe(
      false,
    );

    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('should register user', async () => {
    const dto = {
      user: {
        username: 'test',
        email: 'test@example.com',
        password: 'password123',
      },
    };

    const role = { id: 'author' };

    const user = {
      ...dto.user,
      password: 'hashed-password',
      image: 'default-avatar.png',
      role,
    };

    vi.mocked(argon2.hash).mockResolvedValue('hashed-password');
    roleRepository.findOneOrFail.mockResolvedValue(role);
    userRepository.create.mockReturnValue(user);
    userRepository.save.mockResolvedValue(user);

    expect(await service.register(dto)).toEqual(user);

    expect(roleRepository.findOneOrFail).toHaveBeenCalledWith({
      where: { id: 'author' },
    });

    expect(userRepository.create).toHaveBeenCalledWith(user);
    expect(userRepository.save).toHaveBeenCalledWith(user);
  });

  it('should ban user', async () => {
    const user = {
      email: 'test@example.com',
      is_banned: false,
    };

    userRepository.findOneBy.mockResolvedValue(user);

    await service.banUser(user.email);

    expect(user.is_banned).toBe(true);
    expect(userRepository.save).toHaveBeenCalledWith(user);
  });

  it('should not ban missing user', async () => {
    userRepository.findOneBy.mockResolvedValue(null);

    await expect(service.banUser('test@example.com')).rejects.toThrow(
      'not found',
    );
  });

  it('should unban user', async () => {
    const user = {
      email: 'test@example.com',
      is_banned: true,
    };

    userRepository.findOneBy.mockResolvedValue(user);

    await service.unbanUser(user.email);

    expect(user.is_banned).toBe(false);
    expect(userRepository.save).toHaveBeenCalledWith(user);
  });

  it('should not unban missing user', async () => {
    userRepository.findOneBy.mockResolvedValue(null);

    await expect(
      service.unbanUser('test@example.com'),
    ).rejects.toThrow('not found');
  });

  it('should return null without token', async () => {
    expect(await service.getUserByToken('')).toBeNull();
  });

  it('should return null for invalid token', async () => {
    const verify = vi
      .spyOn(JwtVerifier.prototype, 'verify')
      .mockRejectedValue(new Error('Invalid token'));

    try {
      expect(
        await service.getUserByToken('invalid-token'),
      ).toBeNull();
    } finally {
      verify.mockRestore();
    }
  });

  it('should return user by valid token', async () => {
    const user = { id: '1' };

    const verify = vi
      .spyOn(JwtVerifier.prototype, 'verify')
      .mockResolvedValue({
        sub: '1',
      } as Awaited<ReturnType<JwtVerifier['verify']>>);

    userRepository.findOne.mockResolvedValue(user);

    try {
      expect(
        await service.getUserByToken('Bearer test-token'),
      ).toEqual(user);

      expect(verify).toHaveBeenCalledWith('test-token');
    } finally {
      verify.mockRestore();
    }
  });
});
