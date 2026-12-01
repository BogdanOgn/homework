import { afterEach, beforeEach, expect, describe, it, vi } from 'vitest';
import { TokenService } from './token.service.js';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import ms, { type StringValue } from 'ms';
import type { RefreshToken } from '@generated/prisma/client.js';
import { TokenRepository } from './token.repository.js';
import { hashToken } from './utils/hash-token.util.js';
import { accessTokenConfig, IAccessTokenPayload, Role } from '@app/common';
import { appConfig } from '../../configs/app.config.js';
import { JWTConfig } from '../../configs/jwt.config.js';
import type { ConfigType } from '@nestjs/config';

const DAY = 24 * 60 * 60 * 1000;

const NOW = new Date();

const refreshToken = 'refresh-token';

const signedAccessToken = 'signed-access-token';
const signedRefreshToken = 'signed-refresh-token';

const userId = 'fe46a3d6-7f2a-41d4-b008-e7b8265c7de8';

const ACCESS_TTL: StringValue = '1h';
const REFRESH_TTL: StringValue = '7d';

const jwtSettings: ConfigType<typeof JWTConfig> = {
  accessTTL: ACCESS_TTL,
  refreshTTL: REFRESH_TTL,
  refreshSecret: 'refresh-secret',
};

const accessSettings: ConfigType<typeof accessTokenConfig> = {
  accessSecret: 'access-secret',
};

const storedToken: RefreshToken = {
  id: '17d9a801-b868-4e26-afd4-28c9cc72fcd1',
  token: hashToken(refreshToken),
  userId,
  expiresAt: new Date(Date.now() + DAY),
  createdAt: NOW,
};

const expiredStoredToken: RefreshToken = {
  ...storedToken,
  expiresAt: new Date(Date.now() - DAY),
};

const tokenPayload: IAccessTokenPayload = {
  id: userId,
  login: 'user',
  email: 'user@gmail.com',
  role: Role.USER,
};

const tokensResponse = {
  accessToken: signedAccessToken,
  refreshToken: signedRefreshToken,
};

const createTokenData = {
  token: hashToken(signedRefreshToken),
  userId,
  expiresAt: new Date(NOW.getTime() + ms(REFRESH_TTL)),
};

describe('TokenService', () => {
  let tokenService: TokenService;
  let jwtService: JwtService;
  let tokenRepository: TokenRepository;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        TokenService,
        {
          provide: JWTConfig.KEY,
          useValue: jwtSettings,
        },
        {
          provide: accessTokenConfig.KEY,
          useValue: accessSettings,
        },
        {
          provide: appConfig.KEY,
          useValue: { port: 3000, cookieDomain: 'localhost', nodeEnv: 'dev' },
        },
        {
          provide: JwtService,
          useValue: {
            signAsync: vi.fn(),
            verifyAsync: vi.fn(),
          },
        },
        {
          provide: TokenRepository,
          useValue: {
            create: vi.fn(),
            find: vi.fn(),
            deleteManyByToken: vi.fn(),
          },
        },
      ],
    }).compile();

    tokenService = moduleRef.get(TokenService);
    jwtService = moduleRef.get(JwtService);
    tokenRepository = moduleRef.get(TokenRepository);
  });

  describe('validateRefreshToken', () => {
    it('refresh token not found in db', async () => {
      vi.mocked(tokenRepository.find).mockResolvedValue(null);

      await expect(
        tokenService.validateRefreshToken(refreshToken),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    });

    it('refresh token has been expired', async () => {
      vi.mocked(tokenRepository.find).mockResolvedValue(expiredStoredToken);

      await expect(
        tokenService.validateRefreshToken(refreshToken),
      ).rejects.toThrow(UnauthorizedException);

      expect(tokenRepository.deleteManyByToken).toHaveBeenCalledWith(
        hashToken(refreshToken),
      );

      expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    });

    it('refresh token is fail verification', async () => {
      vi.mocked(tokenRepository.find).mockResolvedValue(storedToken);

      vi.mocked(jwtService.verifyAsync).mockRejectedValue(
        new Error('Invalid signature'),
      );

      await expect(
        tokenService.validateRefreshToken(refreshToken),
      ).rejects.toThrow(UnauthorizedException);

      expect(jwtService.verifyAsync).toHaveBeenCalledWith(refreshToken, {
        secret: jwtSettings.refreshSecret,
      });

      expect(tokenRepository.deleteManyByToken).not.toHaveBeenCalled();
    });

    it('refresh token is validated successfully', async () => {
      vi.mocked(tokenRepository.find).mockResolvedValue(storedToken);

      vi.mocked(jwtService.verifyAsync).mockResolvedValue(tokenPayload);

      await expect(
        tokenService.validateRefreshToken(refreshToken),
      ).resolves.toBe(tokenPayload);

      expect(tokenRepository.find).toHaveBeenCalledWith(
        hashToken(refreshToken),
      );

      expect(jwtService.verifyAsync).toHaveBeenCalledWith(refreshToken, {
        secret: jwtSettings.refreshSecret,
      });

      expect(tokenRepository.deleteManyByToken).not.toHaveBeenCalled();
    });
  });

  describe('generateTokens', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('tokens has been generated', async () => {
      vi.mocked(jwtService.signAsync)
        .mockResolvedValueOnce(signedAccessToken)
        .mockResolvedValueOnce(signedRefreshToken);

      await expect(tokenService.generateTokens(tokenPayload)).resolves.toEqual(
        tokensResponse,
      );

      expect(jwtService.signAsync).toHaveBeenNthCalledWith(1, tokenPayload, {
        secret: accessSettings.accessSecret,
        expiresIn: ACCESS_TTL,
      });

      expect(jwtService.signAsync).toHaveBeenNthCalledWith(
        2,
        { ...tokenPayload, jti: expect.any(String) as string },
        {
          secret: jwtSettings.refreshSecret,
          expiresIn: REFRESH_TTL,
        },
      );

      expect(tokenRepository.create).toHaveBeenCalledWith(createTokenData);
    });
  });
});
