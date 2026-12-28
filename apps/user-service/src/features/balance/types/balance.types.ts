import { BalanceTransaction } from '@generated/prisma/client.js';

export interface IBalanceTransferResponse {
  oldBalance: string;
  newBalance: string;
  senderLogin: string;
  recipientLogin: string;
}

type SavedTransfer = { isReplay: true; response: IBalanceTransferResponse };

export type SuccessfulTransfer =
  | SavedTransfer
  | {
      isReplay: false;
      response: IBalanceTransferResponse;
      transaction: BalanceTransaction;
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
  SavedTransfer | { idempotencyKeyException: true } | null;
