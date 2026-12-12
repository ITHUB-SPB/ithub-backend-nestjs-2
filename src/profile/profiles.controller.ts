import { Public } from '@nestjs/authentication';
import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  UnauthorizedException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import { AuthService } from '../auth/auth.service.js';
import { ProfileResponseDto } from '../auth/dtos/profile.dto.js';
import AuthToken from '../common/auth-token.decorator.js';
import { ProfilesService } from './profiles.service.js';

@Controller('api/profiles')
export class ProfilesController {
  constructor(
    private readonly profilesService: ProfilesService,
    private readonly authService: AuthService,
  ) {}

  @Public()
  @Get(':username')
  async getProfile(
    @Param('username') username: string,
    @AuthToken() authorizationToken?: string,
  ): Promise<ProfileResponseDto> {
    let currentUserId: string | undefined;
    if (authorizationToken) {
      const user = await this.authService.getUserByToken(
        authorizationToken,
      );
      if (user) currentUserId = user.id;
    }

    const data = await this.profilesService.getProfile(
      username,
      currentUserId,
    );
    return new ProfileResponseDto(data);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post(':username/follow')
  async follow(
    @Param('username') username: string,
    @AuthToken() authorizationToken: string,
  ): Promise<ProfileResponseDto> {
    if (!authorizationToken) {
      throw new UnauthorizedException({
        errors: { token: ['is missing'] },
      });
    }

    const user = await this.authService.getUserByToken(
      authorizationToken,
    );
    if (!user) {
      throw new UnauthorizedException({
        errors: { token: ['is invalid'] },
      });
    }

    const data = await this.profilesService.follow(username, user.id);
    return new ProfileResponseDto(data);
  }

  @Public()
  @Delete(':username/follow')
  async unfollow(
    @Param('username') username: string,
    @AuthToken() authorizationToken: string,
  ): Promise<ProfileResponseDto> {
    if (!authorizationToken) {
      throw new UnauthorizedException({
        errors: { token: ['is missing'] },
      });
    }

    const user = await this.authService.getUserByToken(
      authorizationToken,
    );
    if (!user) {
      throw new UnauthorizedException({
        errors: { token: ['is invalid'] },
      });
    }

    const data = await this.profilesService.unfollow(
      username,
      user.id,
    );
    return new ProfileResponseDto(data);
  }
}
