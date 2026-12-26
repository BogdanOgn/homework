import { BalanceTransaction } from '@generated/prisma/client.js';

export interface IBalanceTransferResponse {
  oldBalance: string;
  newBalance: string;
  senderLogin: string;
  recipientLogin: string;
}

export type SuccessfulTransfer = {
  isReplay: boolean;
  response: IBalanceTransferResponse;
};

type HistoryMoneyField =
  'senderOldBalance' | 'senderNewBalance' | 'sendedBalance';

export type BalanceTransferHistoryResponse = Omit<
  BalanceTransaction,
  'idempotencyKey' | HistoryMoneyField
> & { sendedBalance: string } & Partial<
    Record<Exclude<HistoryMoneyField, 'sendedBalance'>, string>
  >;

export type BalanceTransferResult =
  | SuccessfulTransfer
  | { balanceException: true }
  | { idempotencyKeyException: true }
  | { senderNotFound: true }
  | { recipientNotFound: true }
  | { isConflict: true }
  | { recipientBalanceExceeded: true };

export type ExistingTransferResult =
  SuccessfulTransfer | { idempotencyKeyException: true } | null;
