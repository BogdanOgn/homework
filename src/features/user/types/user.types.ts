import { Avatar, BalanceTransaction, User } from '@generated/prisma/client.js';
import { Request } from 'express';
import { UserAvatarFilters } from '../dto/user-avatar-filters.dto.js';

export interface ICreateUserData {
  login: string;
  email: string;
  password: string;
  age: number;
  aboutDescription?: string | null;
}

export interface IBalanceTransferResponse {
  oldBalance: string;
  newBalance: string;
  senderLogin: string;
  recipientLogin: string;
}

export type UpdateUserData = Partial<ICreateUserData>;

export type UserUploadAvatarResponse = Avatar;

export type PublicUserResponseWithAvatars = PublicUserResponse & {
  avatars: UserUploadAvatarResponse[];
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

export type DeletedAvatarPaths = {
  Key: string;
  id: string;
  cleanupStartedAt: Date;
};

export type FindAllAvatarsProps = {
  userId: string;
  currentUserId?: string;
  filters?: UserAvatarFilters;
};

type HistoryMoneyField =
  'senderOldBalance' | 'senderNewBalance' | 'sendedBalance';

export type UserBalanceTransferHistoryResponse = Omit<
  BalanceTransaction,
  'idempotencyKey' | HistoryMoneyField
> & { sendedBalance: string } & Partial<
    Record<Exclude<HistoryMoneyField, 'sendedBalance'>, string>
  >;

export type UserWriteResult = UserResponse | { userConflict: true };

export type AvatarUploadResult =
  | UserUploadAvatarResponse
  | { hasLimit: true }
  | { isConflict: true }
  | { userNotFound: true };

export type AvatarRestoreResult =
  | UserUploadAvatarResponse
  | { hasLimit: true }
  | { isConflict: true }
  | { avatarNotFound: true };

export type BalanceTransferResult =
  | IBalanceTransferResponse
  | { balanceException: true }
  | { idempotencyKeyException: true }
  | { senderNotFound: true }
  | { recipientNotFound: true }
  | { isConflict: true }
  | { recipientBalanceExceeded: true };

export type ExistingTransferResult =
  IBalanceTransferResponse | { idempotencyKeyException: true } | null;
