ALTER TABLE "Outbox" ADD COLUMN "processing_until" TIMESTAMPTZ(3);

-- Make unfinished events from before the migration eligible for recovery.
UPDATE "Outbox" SET "processing_until" = CURRENT_TIMESTAMP
WHERE "status" = 'PROCESSING';

CREATE INDEX "outbox_processing_idx" ON "Outbox" ("processing_until")
WHERE "status" = 'PROCESSING';
