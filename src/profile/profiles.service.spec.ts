import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { NotFoundException } from "@nestjs/common";

import { ProfilesService } from "./profiles.service.js";
import { User } from "../auth/entities/user.entity.js";
import { Follow } from "./entities/follow.entity.js";

describe("ProfilesService", () => {
    let service: ProfilesService;

    const mockUserRepository = {
        findOneBy: vi.fn(),
    };

    const mockFollowRepository = {
        findOne: vi.fn(),
        create: vi.fn(),
        save: vi.fn(),
        delete: vi.fn(),
    };

    const user = {
        id: "user-id",
        username: "test_user",
        bio: null,
    };

    const currentUserId = "current-user-id";

    const followWhere = {
        follower: { id: currentUserId },
        following: { id: user.id },
    };

    beforeEach(async () => {
        vi.resetAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ProfilesService,
                {
                    provide: getRepositoryToken(User),
                    useValue: mockUserRepository,
                },
                {
                    provide: getRepositoryToken(Follow),
                    useValue: mockFollowRepository,
                },
            ],
        }).compile();

        service = module.get<ProfilesService>(ProfilesService);
    });

    it("should be defined", () => {
        expect(service).toBeDefined();
    });

    describe("getProfile", () => {
        it("returns profile without authorization", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(user);

            const result = await service.getProfile(user.username);

            expect(result).toEqual({
                username: user.username,
                bio: null,
                image: null,
                following: false,
            });

            expect(mockUserRepository.findOneBy).toHaveBeenCalledWith({
                username: user.username,
            });

            expect(mockFollowRepository.findOne).not.toHaveBeenCalled();
        });

        it("returns profile with following true", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(user);
            mockFollowRepository.findOne.mockResolvedValue(followWhere);

            const result = await service.getProfile(
                user.username,
                currentUserId,
            );

            expect(result.following).toBe(true);

            expect(mockFollowRepository.findOne).toHaveBeenCalledWith({
                where: followWhere,
            });
        });

        it("returns profile with following false", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(user);
            mockFollowRepository.findOne.mockResolvedValue(null);

            const result = await service.getProfile(
                user.username,
                currentUserId,
            );

            expect(result.following).toBe(false);
        });

        it("throws NotFoundException for unknown user", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(null);

            await expect(
                service.getProfile("unknown"),
            ).rejects.toThrow(NotFoundException);
        });
    });

    describe("follow", () => {
        it("creates a new follow", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(user);
            mockFollowRepository.findOne.mockResolvedValue(null);
            mockFollowRepository.create.mockReturnValue(followWhere);
            mockFollowRepository.save.mockResolvedValue(followWhere);

            const result = await service.follow(
                user.username,
                currentUserId,
            );

            expect(mockFollowRepository.create).toHaveBeenCalledWith(
                followWhere,
            );

            expect(mockFollowRepository.save).toHaveBeenCalledWith(
                followWhere,
            );

            expect(result).toEqual({
                username: user.username,
                bio: null,
                image: null,
                following: true,
            });
        });

        it("does not create an existing follow again", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(user);
            mockFollowRepository.findOne.mockResolvedValue(followWhere);

            const result = await service.follow(
                user.username,
                currentUserId,
            );

            expect(result.following).toBe(true);
            expect(mockFollowRepository.create).not.toHaveBeenCalled();
            expect(mockFollowRepository.save).not.toHaveBeenCalled();
        });

        it("throws NotFoundException for unknown user", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(null);

            await expect(
                service.follow("unknown", currentUserId),
            ).rejects.toThrow(NotFoundException);
        });
    });

    describe("unfollow", () => {
        it("removes existing follow", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(user);

            const result = await service.unfollow(
                user.username,
                currentUserId,
            );

            expect(mockFollowRepository.delete).toHaveBeenCalledWith(
                followWhere,
            );

            expect(result).toEqual({
                username: user.username,
                bio: null,
                image: null,
                following: false,
            });
        });

        it("throws NotFoundException for unknown user", async () => {
            mockUserRepository.findOneBy.mockResolvedValue(null);

            await expect(
                service.unfollow("unknown", currentUserId),
            ).rejects.toThrow(NotFoundException);
        });
    });
});