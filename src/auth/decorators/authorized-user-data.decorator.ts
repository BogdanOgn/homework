import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type {
  RequestUser,
  RequestWithUser,
} from '@features/user/types/user.types.js';

export const AuthorizedUserData = createParamDecorator(
  (data: keyof RequestUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();

    const user = request.user;

    return data ? user![data] : user;
  },
);
