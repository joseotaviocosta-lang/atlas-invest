-- APP-24C - market instrument catalog + bounded ingestion run log.
-- Catalog metadata is additive to `assets` (identity stays in `assets`).
CREATE TABLE "market_instruments" (
    "asset_id" UUID NOT NULL,
    "ticker" VARCHAR(50) NOT NULL,
    "exchange" VARCHAR(50) NOT NULL,
    "asset_type" VARCHAR(50) NOT NULL,
    "sector" VARCHAR(120),
    "subsector" VARCHAR(120),
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "coverage_state" VARCHAR(32) NOT NULL DEFAULT 'NONE',
    "history_days" INTEGER NOT NULL DEFAULT 0,
    "last_quote_date" DATE,
    "source" VARCHAR(40) NOT NULL,
    "source_version" VARCHAR(40) NOT NULL,
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "market_instruments_pkey" PRIMARY KEY ("asset_id")
);

CREATE UNIQUE INDEX "market_instrument_ticker_exchange_uniq"
    ON "market_instruments"("ticker", "exchange");

CREATE INDEX "market_instrument_coverage_idx"
    ON "market_instruments"("coverage_state");

CREATE INDEX "market_instrument_sector_idx"
    ON "market_instruments"("sector");

ALTER TABLE "market_instruments"
    ADD CONSTRAINT "market_instruments_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "market_instruments"
    ADD CONSTRAINT "market_instrument_status_check"
    CHECK ("status" IN ('ACTIVE', 'INACTIVE', 'DELISTED', 'UNKNOWN'));

ALTER TABLE "market_instruments"
    ADD CONSTRAINT "market_instrument_coverage_check"
    CHECK ("coverage_state" IN ('NONE', 'PARTIAL', 'SUFFICIENT_FOR_RADAR'));

CREATE TABLE "market_ingestion_runs" (
    "id" UUID NOT NULL,
    "source" VARCHAR(40) NOT NULL,
    "mode" VARCHAR(16) NOT NULL,
    "requested_limit" INTEGER NOT NULL,
    "discovered" INTEGER NOT NULL DEFAULT 0,
    "requested" INTEGER NOT NULL DEFAULT 0,
    "inserted_assets" INTEGER NOT NULL DEFAULT 0,
    "updated_assets" INTEGER NOT NULL DEFAULT 0,
    "quotes_written" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "provider_calls" INTEGER NOT NULL DEFAULT 0,
    "duration_ms" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "completed_at" TIMESTAMPTZ(6) NOT NULL,
    "error_summary" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "market_ingestion_runs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "market_ingestion_run_started_idx"
    ON "market_ingestion_runs"("started_at" DESC);

ALTER TABLE "market_ingestion_runs"
    ADD CONSTRAINT "market_ingestion_run_mode_check"
    CHECK ("mode" IN ('DRY_RUN', 'LIVE'));

ALTER TABLE "market_ingestion_runs"
    ADD CONSTRAINT "market_ingestion_run_limit_check"
    CHECK ("requested_limit" > 0 AND "requested_limit" <= 100);
