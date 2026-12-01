import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { accessTokenConfig } from '../configs/access-token.config.js';
import { IAccessTokenPayload } from '../types/access-token.types.js';

@Injectable()
export class AccessTokenService {
  constructor(
    @Inject(accessTokenConfig.KEY)
    private readonly config: ConfigType<typeof accessTokenConfig>,
    private readonly jwtService: JwtService,
  ) {}

  async verifyToken(token: string): Promise<IAccessTokenPayload> {
    return await this.jwtService.verifyAsync<IAccessTokenPayload>(token, {
      secret: this.config.accessSecret,
    });
  }
}
