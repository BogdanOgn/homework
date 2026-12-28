import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { UserService } from '@features/user/user.service.js';
import type { AuthorizedUser } from '@features/user/types/user.types.js';
import { TokenService } from '@features/token/token.service.js';
import type { IAccessTokenPayload } from '@app/common';
import type { ITokensResponse } from '@features/token/types/token.types.js';
import { bcryptCompare, bcryptHash } from '@common/helpers/bcrypt.js';

@Injectable()
export class AuthService {
  private readonly logger = new Logger('AuthService');
  constructor(
    private readonly userService: UserService,
    private readonly tokenService: TokenService,
  ) {}

  async register(dto: RegisterUserDto): Promise<ITokensResponse> {
    const { login, email, password } = dto;
    const existingUserByEmail = await this.userService.findByEmail(email);
    const existingUserByLogin = await this.userService.findByLogin(login);

    if (existingUserByEmail) {
      this.logger.warn(
        `[Register]: Failed user register - email '${email}' already exist`,
      );
      throw new ConflictException('User with this email already existing');
    }
    if (existingUserByLogin) {
      this.logger.warn(
        `[Register]: Failed user register - login '${login}' already exist`,
      );
      throw new ConflictException('User with this username already existing');
    }

    const hashedPassword = await bcryptHash(password);

    const userRegisterData = { ...dto, password: hashedPassword };

    const user = await this.userService.create(userRegisterData);

    const { accessToken, refreshToken } =
      await this.tokenService.generateTokens(user);

    this.logger.log({ email }, '[Register]: Register user');

    return { accessToken: accessToken, refreshToken: refreshToken };
  }

  async login(dto: LoginUserDto): Promise<ITokensResponse> {
    const { login, password } = dto;

    const user = await this.userService.findByLoginWithPassword(login);

    if (!user) {
      this.logger.warn({ login }, '[Login]: Failed user login');
      throw new UnauthorizedException('Incorrect credentials');
    }

    const verifyPassword = await bcryptCompare(password, user.password);

    if (!verifyPassword) {
      this.logger.warn({ userId: user.id }, '[Login]: Failed user login');
      throw new UnauthorizedException('Incorrect credentials');
    }

    await this.tokenService.deleteManyByExpires(user.id);

    const { accessToken, refreshToken } =
      await this.tokenService.generateTokens(user);

    this.logger.log({ login }, '[Login]: Login user');

    return { accessToken: accessToken, refreshToken: refreshToken };
  }

  async logout(token: string): Promise<string> {
    await this.tokenService.deleteManyByToken(token);
    return 'OK';
  }

  async logoutAll(userId: string): Promise<string> {
    await this.tokenService.deleteManyByUserId(userId);

    return 'OK';
  }

  async refresh(
    user: IAccessTokenPayload,
    token: string,
  ): Promise<ITokensResponse> {
    return this.tokenService.rotateTokens(user, token);
  }

  async validate(id: string): Promise<AuthorizedUser> {
    const user = await this.userService.findAuthorizationUser(id);

    if (!user) {
      this.logger.warn(
        { userId: id },
        '[Validate]: Failed user validate, user not found',
      );
      throw new UnauthorizedException('User not found');
    }

    return user;
  }
}
