import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions } from 'express';
import ms, { StringValue } from 'ms';
import { RefreshToken } from '@generated/prisma/client.js';
import { accessTokenConfig, IAccessTokenPayload, isDev } from '@app/common';
import { appConfig } from '../../configs/app.config.js';
import { JWTConfig } from '../../configs/jwt.config.js';
import { ITokensResponse } from './types/token.types.js';
import { TokenRepository } from './token.repository.js';
import { hashToken } from './utils/hash-token.util.js';
import { randomUUID } from 'crypto';

@Injectable()
export class TokenService {
  private readonly logger = new Logger('TokenService');
  private readonly JWT_ACCESS_TOKEN_TTL: StringValue;
  private readonly JWT_REFRESH_TOKEN_TTL: StringValue;
  private readonly JWT_ACCESS_SECRET: string;
  private readonly JWT_REFRESH_SECRET: string;
  private readonly COOKIE_DOMAIN: string;
  private readonly NODE: string;

  constructor(
    @Inject(JWTConfig.KEY) jwtEnv: ConfigType<typeof JWTConfig>,
    @Inject(accessTokenConfig.KEY)
    accessEnv: ConfigType<typeof accessTokenConfig>,
    @Inject(appConfig.KEY) appEnv: ConfigType<typeof appConfig>,
    private readonly jwtService: JwtService,
    private readonly tokenRepository: TokenRepository,
  ) {
    this.JWT_ACCESS_TOKEN_TTL = jwtEnv.accessTTL;
    this.JWT_REFRESH_TOKEN_TTL = jwtEnv.refreshTTL;
    this.JWT_ACCESS_SECRET = accessEnv.accessSecret;
    this.JWT_REFRESH_SECRET = jwtEnv.refreshSecret;
    this.COOKIE_DOMAIN = appEnv.cookieDomain;
    this.NODE = appEnv.nodeEnv;
  }

  async rotateTokens(
    user: IAccessTokenPayload,
    oldToken: string,
  ): Promise<ITokensResponse> {
    const pair = await this.signPair(user);
    const expiresAt = new Date(Date.now() + ms(this.JWT_REFRESH_TOKEN_TTL));
    const rotated = await this.tokenRepository.rotate(hashToken(oldToken), {
      token: hashToken(pair.refreshToken),
      userId: user.id,
      expiresAt,
    });

    if (!rotated) {
      throw new UnauthorizedException('Session has been expired');
    }

    return pair;
  }

  async generateTokens(payload: IAccessTokenPayload): Promise<ITokensResponse> {
    const { id } = payload;

    const { accessToken, refreshToken } = await this.signPair(payload);

    await this.tokenRepository.create({
      token: hashToken(refreshToken),
      userId: id,
      expiresAt: new Date(Date.now() + ms(this.JWT_REFRESH_TOKEN_TTL)),
    });

    this.logger.log('[Generate Tokens]: Tokens has been sign');
    return { accessToken, refreshToken };
  }

  async validateRefreshToken(token: string): Promise<IAccessTokenPayload> {
    const storedToken = await this.find(token);

    if (!storedToken) {
      this.logger.warn('[Validate Refresh Token]: Token not found in bd');
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (storedToken.expiresAt < new Date()) {
      await this.deleteManyByToken(token);
      this.logger.warn('[Validate Refresh Token]: Token has been expired');
      throw new UnauthorizedException('Invalid refresh token');
    }
    try {
      const payload = await this.jwtService.verifyAsync<IAccessTokenPayload>(
        token,
        {
          secret: this.JWT_REFRESH_SECRET,
        },
      );

      if (!payload) {
        this.logger.warn('[Validate Refresh Token]: Invalid refresh token');
        throw new UnauthorizedException('Invalid refresh token');
      }

      return payload;
    } catch {
      this.logger.warn('[Validate Refresh Token]: Invalid refresh token');
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async find(token: string): Promise<RefreshToken | null> {
    return await this.tokenRepository.find(hashToken(token));
  }

  async deleteManyByToken(token: string): Promise<void> {
    await this.tokenRepository.deleteManyByToken(hashToken(token));
  }

  async deleteManyByExpires(userId: string): Promise<void> {
    await this.tokenRepository.deleteManyByExpires(userId);
  }

  async deleteManyByUserId(userId: string): Promise<void> {
    await this.tokenRepository.deleteManyByUserId(userId);
  }

  getRefreshTokenCookie(): CookieOptions {
    return {
      httpOnly: true,
      domain: this.COOKIE_DOMAIN,
      maxAge: ms(this.JWT_REFRESH_TOKEN_TTL),
      secure: !isDev(this.NODE),
      sameSite: isDev(this.NODE) ? 'lax' : 'none',
    };
  }

  private async signPair(
    payload: IAccessTokenPayload,
  ): Promise<ITokensResponse> {
    const { id, login, email, role } = payload;
    const tokenPayload = { id, login, email, role };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(tokenPayload, {
        secret: this.JWT_ACCESS_SECRET,
        expiresIn: this.JWT_ACCESS_TOKEN_TTL,
      }),
      this.jwtService.signAsync(
        { ...tokenPayload, jti: randomUUID() },
        {
          secret: this.JWT_REFRESH_SECRET,
          expiresIn: this.JWT_REFRESH_TOKEN_TTL,
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }
}
