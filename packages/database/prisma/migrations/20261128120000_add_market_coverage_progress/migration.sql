-- APP-24C-R1 - progressive external coverage.
-- Adds per-instrument attempt metadata and a provider capability cache.
ALTER TABLE "market_instruments"
    ADD COLUMN "last_attempt_at" TIMESTAMPTZ(6),
    ADD COLUMN "last_success_at" TIMESTAMPTZ(6),
    ADD COLUMN "last_failure_reason" VARCHAR(40),
    ADD COLUMN "attempt_count" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "market_instruments"
    ADD CONSTRAINT "market_instrument_attempt_count_check" CHECK ("attempt_count" >= 0);

CREATE TABLE "market_provider_capabilities" (
    "provider" VARCHAR(40) NOT NULL,
    "batch_quote_supported" BOOLEAN NOT NULL DEFAULT true,
    "detected_at" TIMESTAMPTZ(6) NOT NULL,
    "last_validated_at" TIMESTAMPTZ(6) NOT NULL,
    "details" VARCHAR(500),
    CONSTRAINT "market_provider_capabilities_pkey" PRIMARY KEY ("provider")
);

CREATE INDEX "market_instrument_attempt_idx"
    ON "market_instruments"("last_attempt_at");
