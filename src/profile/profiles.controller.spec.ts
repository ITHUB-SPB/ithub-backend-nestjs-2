import { Test, TestingModule } from "@nestjs/testing";
import { UnauthorizedException } from "@nestjs/common";

import { ProfilesController } from "./profiles.controller.js";
import { ProfilesService } from "./profiles.service.js";
import { AuthService } from "../auth/auth.service.js";

describe("ProfilesController", () => {
    let controller: ProfilesController;

    const mockProfilesService = {
        getProfile: vi.fn(),
        follow: vi.fn(),
        unfollow: vi.fn(),
    };

    const mockAuthService = {
        getUserByToken: vi.fn(),
    };

    const user = {
        id: "user-id",
        username: "current_user",
    };

    const profile = {
        username: "test_user",
        bio: null,
        image: null,
        following: false,
    };

    const token = "test-token";

    beforeEach(async () => {
        vi.resetAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            controllers: [ProfilesController],
            providers: [
                {
                    provide: ProfilesService,
                    useValue: mockProfilesService,
                },
                {
                    provide: AuthService,
                    useValue: mockAuthService,
                },
            ],
        }).compile();

        controller = module.get<ProfilesController>(
            ProfilesController,
        );
    });

    it("should be defined", () => {
        expect(controller).toBeDefined();
    });

    describe("getProfile", () => {
        it("returns profile without token", async () => {
            mockProfilesService.getProfile.mockResolvedValue(profile);

            const result = await controller.getProfile(
                profile.username,
            );

            expect(result.profile).toEqual(profile);

            expect(mockProfilesService.getProfile).toHaveBeenCalledWith(
                profile.username,
                undefined,
            );

            expect(mockAuthService.getUserByToken).not.toHaveBeenCalled();
        });

        it("returns profile with valid token", async () => {
            mockAuthService.getUserByToken.mockResolvedValue(user);
            mockProfilesService.getProfile.mockResolvedValue(profile);

            const result = await controller.getProfile(
                profile.username,
                token,
            );

            expect(mockAuthService.getUserByToken).toHaveBeenCalledWith(
                token,
            );

            expect(mockProfilesService.getProfile).toHaveBeenCalledWith(
                profile.username,
                user.id,
            );

            expect(result.profile).toEqual(profile);
        });

        it("returns public profile with invalid token", async () => {
            mockAuthService.getUserByToken.mockResolvedValue(null);
            mockProfilesService.getProfile.mockResolvedValue(profile);

            const result = await controller.getProfile(
                profile.username,
                "invalid-token",
            );

            expect(mockProfilesService.getProfile).toHaveBeenCalledWith(
                profile.username,
                undefined,
            );

            expect(result.profile).toEqual(profile);
        });
    });

    describe("follow", () => {
        it("follows user with valid token", async () => {
            mockAuthService.getUserByToken.mockResolvedValue(user);

            mockProfilesService.follow.mockResolvedValue({
                ...profile,
                following: true,
            });

            const result = await controller.follow(
                profile.username,
                token,
            );

            expect(mockProfilesService.follow).toHaveBeenCalledWith(
                profile.username,
                user.id,
            );

            expect(result.profile).toEqual({
                ...profile,
                following: true,
            });
        });

        it("throws UnauthorizedException without token", async () => {
            await expect(
                controller.follow(profile.username, ""),
            ).rejects.toThrow(UnauthorizedException);

            expect(mockAuthService.getUserByToken).not.toHaveBeenCalled();
            expect(mockProfilesService.follow).not.toHaveBeenCalled();
        });

        it("throws UnauthorizedException with invalid token", async () => {
            mockAuthService.getUserByToken.mockResolvedValue(null);

            await expect(
                controller.follow(profile.username, "invalid-token"),
            ).rejects.toThrow(UnauthorizedException);

            expect(mockProfilesService.follow).not.toHaveBeenCalled();
        });
    });

    describe("unfollow", () => {
        it("unfollows user with valid token", async () => {
            mockAuthService.getUserByToken.mockResolvedValue(user);
            mockProfilesService.unfollow.mockResolvedValue(profile);

            const result = await controller.unfollow(
                profile.username,
                token,
            );

            expect(mockProfilesService.unfollow).toHaveBeenCalledWith(
                profile.username,
                user.id,
            );

            expect(result.profile).toEqual(profile);
        });

        it("throws UnauthorizedException without token", async () => {
            await expect(
                controller.unfollow(profile.username, ""),
            ).rejects.toThrow(UnauthorizedException);

            expect(mockAuthService.getUserByToken).not.toHaveBeenCalled();
            expect(mockProfilesService.unfollow).not.toHaveBeenCalled();
        });

        it("throws UnauthorizedException with invalid token", async () => {
            mockAuthService.getUserByToken.mockResolvedValue(null);

            await expect(
                controller.unfollow(profile.username, "invalid-token"),
            ).rejects.toThrow(UnauthorizedException);

            expect(mockProfilesService.unfollow).not.toHaveBeenCalled();
        });
    });
});