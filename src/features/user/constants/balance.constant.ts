import { Prisma } from '@generated/prisma/client.js';

export const MAX_BALANCE = new Prisma.Decimal('9999999999.99');
export const BALANCE_PATTERN = /^(?=.*[1-9])(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;
