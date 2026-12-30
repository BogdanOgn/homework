import type { User } from '@generated/prisma/client.js';
import { Request } from 'express';
import type { UploadAvatarResponse } from '@features/avatar/types/avatar.types.js';

export interface ICreateUserData {
  login: string;
  email: string;
  password: string;
  age: number;
  aboutDescription?: string | null;
}

export type UpdateUserData = Partial<Omit<ICreateUserData, 'password'>>;

export type PublicUserResponseWithAvatars = PublicUserResponse & {
  avatars: UploadAvatarResponse[];
};

export type UserResponse = Omit<User, 'password'>;

export type PublicUserResponse = Omit<
  UserResponse,
  'role' | 'balance' | 'email'
>;

export type UserResponseWithPassword = User;

export type AuthorizedUser = Pick<User, 'id' | 'role'>;

export type RefreshAuthorizedUser = UserResponse & { refreshToken: string };

export type RequestUser = AuthorizedUser | RefreshAuthorizedUser;

export type RequestWithUser = Request & { user?: RequestUser };

export type UserWriteResult =
  UserResponse | { userConflict: true } | { userNotFound: true };
