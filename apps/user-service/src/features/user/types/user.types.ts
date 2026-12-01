import { Avatar, BalanceTransaction, User } from '@generated/prisma/client.js';
import { UserAvatarFilters } from '../dto/user-avatar-filters.dto.js';

export interface ICreateUserData {
  login: string;
  email: string;
  password: string;
  age: number;
  aboutDescription?: string | null;
}

export type BalanceTransfer = BalanceTransaction;

export interface IBalanceTransferClientResponse {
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

export type PublicUserResponse = Omit<UserResponse, 'role' | 'balance'>;

export type UserResponseWithPassword = User;

export type AuthorizedUser = UserResponse;

export type RefreshAuthorizedUser = UserResponse & { refreshToken: string };

export type RequestUser = AuthorizedUser & { refreshToken?: string };

export type deletedAvatarPaths = {
  Key: string;
  id: string;
  cleanupStartedAt: Date;
};

export type findAllAvatarsProps = {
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
