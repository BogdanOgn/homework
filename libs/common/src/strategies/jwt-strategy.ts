import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { accessTokenConfig } from '../configs/access-token.config.js';
import type { IAccessTokenPayload, RequestUser } from '../types/index.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(accessTokenConfig.KEY) config: ConfigType<typeof accessTokenConfig>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.accessSecret,
    });
  }

  validate(payload: IAccessTokenPayload): RequestUser {
    const { id, role } = payload;
    return { id, role };
  }
}
