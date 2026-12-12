import {
  SignInService,
  EmailVerificationService,
  TokenService,
} from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { User } from './entities/user.entity.js';

vi.mock('argon2', () => ({
  default: {
    hash: vi.fn(),
    verify: vi.fn(),
    argon2id: 2,
  },
}));

describe('AuthController', () => {
  let controller: AuthController;

  const authService = {
    getUsers: vi.fn(),
    getUserByEmail: vi.fn(),
    register: vi.fn(),
    verifyPassword: vi.fn(),
    banUser: vi.fn(),
    unbanUser: vi.fn(),
  };

  const signInService = {
    signIn: vi.fn(),
  };

  const emailVerificationService = {
    verify: vi.fn(),
  };

  const jwtTokenService = {
    issue: vi.fn(),
    refresh: vi.fn(),
  };

  const user = {
    id: '1',
    username: 'test',
    email: 'test@example.com',
    password: 'hashed-password',
    emailVerified: true,
    is_banned: false,
    bio: null,
    image: 'default-avatar.png',
  };

  const loginDto = {
    user: {
      email: user.email,
      password: 'password123',
    },
  };

  const registerDto = {
    user: {
      username: user.username,
      email: user.email,
      password: 'password123',
    },
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authService,
        },
        {
          provide: SignInService,
          useValue: signInService,
        },
        {
          provide: EmailVerificationService,
          useValue: emailVerificationService,
        },
        {
          provide: TokenService,
          useValue: jwtTokenService,
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return users', async () => {
    authService.getUsers.mockResolvedValue([user]);

    const result = await controller.users();

    expect(result.users).toHaveLength(1);
    expect(result.users[0].email).toBe(user.email);
  });

  it('should register user', async () => {
    authService.getUserByEmail.mockResolvedValue(null);
    authService.register.mockResolvedValue(user);
    jwtTokenService.issue.mockResolvedValue({
      accessToken: 'test-token',
    });

    const result = await controller.register(registerDto);

    expect(result.user.email).toBe(user.email);
    expect(result.user.token).toBe('test-token');
    expect(authService.register).toHaveBeenCalledWith(registerDto);
  });

  it('should reject existing user', async () => {
    authService.getUserByEmail.mockResolvedValue(user);

    await expect(
      controller.register(registerDto),
    ).rejects.toMatchObject({
      status: 422,
    });

    expect(authService.register).not.toHaveBeenCalled();
  });

  it('should verify email', async () => {
    emailVerificationService.verify.mockResolvedValue({
      email: user.email,
    });

    expect(await controller.verify('test-token')).toEqual({
      email: user.email,
      emailVerified: true,
    });
  });

  it('should reject invalid verification token', async () => {
    emailVerificationService.verify.mockResolvedValue(null);

    await expect(
      controller.verify('invalid-token'),
    ).rejects.toMatchObject({
      status: 401,
    });
  });

  it('should login user', async () => {
    authService.getUserByEmail.mockResolvedValue(user);
    authService.verifyPassword.mockResolvedValue(true);
    jwtTokenService.issue.mockResolvedValue({
      accessToken: 'test-token',
    });

    const result = await controller.login(loginDto);

    expect(result.user.email).toBe(user.email);
    expect(result.user.token).toBe('test-token');
  });

  it('should reject missing user', async () => {
    authService.getUserByEmail.mockResolvedValue(null);

    await expect(controller.login(loginDto)).rejects.toMatchObject({
      status: 401,
    });
  });

  it('should reject banned user', async () => {
    authService.getUserByEmail.mockResolvedValue({
      ...user,
      is_banned: true,
    });

    await expect(controller.login(loginDto)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('should reject unverified user', async () => {
    authService.getUserByEmail.mockResolvedValue({
      ...user,
      emailVerified: false,
    });

    await expect(controller.login(loginDto)).rejects.toMatchObject({
      status: 401,
    });
  });

  it('should reject incorrect password', async () => {
    authService.getUserByEmail.mockResolvedValue(user);
    authService.verifyPassword.mockResolvedValue(false);

    await expect(controller.login(loginDto)).rejects.toMatchObject({
      status: 401,
    });

    expect(jwtTokenService.issue).not.toHaveBeenCalled();
  });

  it('should return current user', async () => {
    jwtTokenService.issue.mockResolvedValue({
      accessToken: 'test-token',
    });

    const result = await controller.me(user as User);

    expect(result.user.email).toBe(user.email);
    expect(result.user.token).toBe('test-token');
  });

  it('should issue token', async () => {
    authService.getUserByEmail.mockResolvedValue(user);
    authService.verifyPassword.mockResolvedValue(true);

    const tokens = {
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    };

    jwtTokenService.issue.mockResolvedValue(tokens);

    expect(await controller.issue(loginDto)).toEqual(tokens);
  });

  it('should reject token issue with incorrect password', async () => {
    authService.getUserByEmail.mockResolvedValue(user);
    authService.verifyPassword.mockResolvedValue(false);

    await expect(controller.issue(loginDto)).rejects.toMatchObject({
      status: 401,
    });
  });

  it('should refresh token', async () => {
    const tokens = {
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
    };

    jwtTokenService.refresh.mockResolvedValue(tokens);

    expect(await controller.refresh('refresh-token')).toEqual(tokens);
  });

  it('should ban user', async () => {
    const result = { message: 'User banned' };

    authService.banUser.mockResolvedValue(result);

    expect(await controller.banUser(user.email)).toEqual(result);
    expect(authService.banUser).toHaveBeenCalledWith(user.email);
  });

  it('should unban user', async () => {
    const result = { message: 'User unbanned' };

    authService.unbanUser.mockResolvedValue(result);

    expect(await controller.unbanUser(user.email)).toEqual(result);
    expect(authService.unbanUser).toHaveBeenCalledWith(user.email);
  });
});
