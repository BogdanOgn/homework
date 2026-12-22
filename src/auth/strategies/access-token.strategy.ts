import { Inject, Injectable } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthService } from '../auth.service.js';
import type { AuthorizedUser } from '@features/user/types/user.types.js';
import { ITokenPayload } from '@features/token/types/token.types.js';
import { JWTConfig } from '@configs/jwt.config.js';

@Injectable()
export class AccessTokenStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(JWTConfig.KEY) jwtEnv: ConfigType<typeof JWTConfig>,
    private readonly authService: AuthService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtEnv.accessSecret,
    });
  }

  validate(payload: ITokenPayload): Promise<AuthorizedUser> {
    return this.authService.validate(payload.id);
  }
}
