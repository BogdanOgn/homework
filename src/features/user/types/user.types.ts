import { Avatar, BalanceTransaction, User } from '@generated/prisma/client.js';
import { Request } from 'express';

export interface ICreateUserData {
  login: string;
  email: string;
  password: string;
  age: number;
  aboutDescription?: string;
}

export interface IBalanceTransferResponse {
  oldBalance: number;
  newBalance: number;
  senderLogin: string;
  recipientLogin: string;
}

export type UpdateUserData = Partial<ICreateUserData>;

export type UserUploadAvatarResponse = Avatar;

export type PublicUserResponseWithAvatars = PublicUserResponse & {
  avatars: UserUploadAvatarResponse[];
};

export type UserResponse = Omit<User, 'password'>;

export type PublicUserResponse = Omit<UserResponse, 'role' | 'balance'>;

export type UserResponseWithPassword = User;

export type AuthorizedUser = UserResponse;

export type RefreshAuthorizedUser = UserResponse & { refreshToken: string };

export type RequestUser = AuthorizedUser & { refreshToken?: string };

export type RequestWithUser = Request & { user?: RequestUser };

export type deletedAvatarPaths = { Key: string; id: string };

export type UserBalanceTransferHistoryResponse = Omit<
  BalanceTransaction,
  'idempotencyKey'
>;
