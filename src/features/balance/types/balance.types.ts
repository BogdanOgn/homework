import { BalanceTransaction } from '@generated/prisma/client.js';

export interface IBalanceTransferResponse {
  oldBalance: string;
  newBalance: string;
  senderLogin: string;
  recipientLogin: string;
}

type HistoryMoneyField =
  'senderOldBalance' | 'senderNewBalance' | 'sendedBalance';

export type BalanceTransferHistoryResponse = Omit<
  BalanceTransaction,
  'idempotencyKey' | HistoryMoneyField
> & { sendedBalance: string } & Partial<
    Record<Exclude<HistoryMoneyField, 'sendedBalance'>, string>
  >;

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
