import { Inject, Injectable } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthService } from '../auth.service.js';
import { UserResponse } from '@features/user/types/user.types.js';
import { accessTokenConfig, type IAccessTokenPayload } from '@app/common';

@Injectable()
export class AccessTokenStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(accessTokenConfig.KEY)
    accessEnv: ConfigType<typeof accessTokenConfig>,
    private readonly authService: AuthService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: accessEnv.accessSecret,
    });
  }

  async validate(payload: IAccessTokenPayload): Promise<UserResponse> {
    const { id } = payload;
    return await this.authService.validate(id);
  }
}
