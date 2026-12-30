export interface OutboxClaim {
  id: string;
  processingUntil: Date;
}
