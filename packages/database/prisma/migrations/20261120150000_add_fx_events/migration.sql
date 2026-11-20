-- APP-23G-R1: Canonical two-sided FX conversion event.
-- Additive only: no existing transaction is rewritten, reinterpreted or backfilled.
-- The ledger remains single-currency per transaction; FX gets its own append-only model.

CREATE TABLE "fx_events" (
    "id" UUID NOT NULL,
    "portfolio_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "event_date" DATE NOT NULL,
    "from_currency" VARCHAR(3) NOT NULL,
    "from_amount" DECIMAL(38,18) NOT NULL,
    "to_currency" VARCHAR(3) NOT NULL,
    "to_amount" DECIMAL(38,18) NOT NULL,
    "fee_amount" DECIMAL(38,18),
    "fee_currency" VARCHAR(3),
    "rate" DECIMAL(38,18),
    "source" VARCHAR(50) NOT NULL DEFAULT 'MANUAL',
    "provider" VARCHAR(100),
    "source_reference" VARCHAR(255),
    "external_id" VARCHAR(255),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fx_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fx_events_from_amount_positive" CHECK ("from_amount" > 0),
    CONSTRAINT "fx_events_to_amount_positive" CHECK ("to_amount" > 0),
    CONSTRAINT "fx_events_rate_positive" CHECK ("rate" IS NULL OR "rate" > 0),
    CONSTRAINT "fx_events_fee_non_negative" CHECK ("fee_amount" IS NULL OR "fee_amount" >= 0),
    CONSTRAINT "fx_events_currency_pair" CHECK ("from_currency" <> "to_currency"),
    CONSTRAINT "fx_events_fee_currency_required" CHECK (
        ("fee_amount" IS NULL AND "fee_currency" IS NULL)
        OR ("fee_amount" IS NOT NULL AND "fee_currency" IS NOT NULL)
    )
);

ALTER TABLE "fx_events"
    ADD CONSTRAINT "fx_events_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fx_events"
    ADD CONSTRAINT "fx_events_account_id_portfolio_id_fkey"
    FOREIGN KEY ("account_id", "portfolio_id") REFERENCES "accounts"("id", "portfolio_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "fx_events_portfolio_id_event_date_idx" ON "fx_events"("portfolio_id", "event_date");
CREATE INDEX "fx_events_account_id_idx" ON "fx_events"("account_id");
CREATE UNIQUE INDEX "fx_events_portfolio_id_provider_external_id_key"
    ON "fx_events"("portfolio_id", "provider", "external_id");