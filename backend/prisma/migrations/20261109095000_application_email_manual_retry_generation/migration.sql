-- Manual retries use a new provider idempotency key only after the prior key's
-- retention window expires. Existing rows remain in generation zero.
ALTER TABLE "ApplicationNotificationOutbox"
  ADD COLUMN "emailRetryGeneration" INTEGER NOT NULL DEFAULT 0;
