-- APP-26D-R1: Migration #65 — Additive provider observation & sync-run tables.
-- Strictly isolated from canonical `income_event_revisions` and `transactions`.

CREATE TABLE IF NOT EXISTS "income_provider_sync_runs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "portfolio_id" UUID NOT NULL,
  "provider" VARCHAR(64) NOT NULL,
  "mode" VARCHAR(24) NOT NULL,
  "status" VARCHAR(24) NOT NULL,
  "started_at" TIMESTAMPTZ(6) NOT NULL,
  "finished_at" TIMESTAMPTZ(6),
  "requested_assets" JSONB NOT NULL,
  "fetched_count" INTEGER NOT NULL DEFAULT 0,
  "normalized_count" INTEGER NOT NULL DEFAULT 0,
  "matched_count" INTEGER NOT NULL DEFAULT 0,
  "new_candidate_count" INTEGER NOT NULL DEFAULT 0,
  "revision_candidate_count" INTEGER NOT NULL DEFAULT 0,
  "no_entitlement_count" INTEGER NOT NULL DEFAULT 0,
  "ambiguous_count" INTEGER NOT NULL DEFAULT 0,
  "conflict_count" INTEGER NOT NULL DEFAULT 0,
  "unresolved_count" INTEGER NOT NULL DEFAULT 0,
  "rejected_count" INTEGER NOT NULL DEFAULT 0,
  "projected_receivable_delta" DECIMAL(38, 18) NOT NULL DEFAULT 0,
  "anomaly_flags" JSONB,
  "error_summary" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "income_provider_sync_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "income_provider_sync_runs_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "income_provider_sync_runs_portfolio_started_idx"
  ON "income_provider_sync_runs"("portfolio_id", "started_at");
CREATE INDEX IF NOT EXISTS "income_provider_sync_runs_provider_status_idx"
  ON "income_provider_sync_runs"("provider", "status");

CREATE TABLE IF NOT EXISTS "income_event_observations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "portfolio_id" UUID NOT NULL,
  "sync_run_id" UUID NOT NULL,
  "observation_fingerprint" VARCHAR(64) NOT NULL,
  "provider" VARCHAR(64) NOT NULL,
  "provider_event_id" VARCHAR(255),
  "provider_source_type" VARCHAR(40) NOT NULL,
  "source_authority_tier" INTEGER NOT NULL,
  "ticker" VARCHAR(32) NOT NULL,
  "asset_id" UUID,
  "normalized_income_type" VARCHAR(32) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "declared_date" DATE,
  "record_date" DATE,
  "ex_date" DATE,
  "payment_date" DATE,
  "raw_rate" DECIMAL(38, 18),
  "gross_amount" DECIMAL(38, 18),
  "withholding_tax" DECIMAL(38, 18),
  "raw_payload_hash" VARCHAR(64) NOT NULL,
  "adapter_version" VARCHAR(48) NOT NULL,
  "observed_at" TIMESTAMPTZ(6) NOT NULL,
  "normalized_payload" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "income_event_observations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "income_event_observations_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "income_event_observations_sync_run_id_fkey"
    FOREIGN KEY ("sync_run_id") REFERENCES "income_provider_sync_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "income_event_observations_portfolio_fingerprint_uniq"
  ON "income_event_observations"("portfolio_id", "observation_fingerprint");
CREATE INDEX IF NOT EXISTS "income_event_observations_portfolio_provider_ticker_idx"
  ON "income_event_observations"("portfolio_id", "provider", "ticker");
CREATE INDEX IF NOT EXISTS "income_event_observations_sync_run_idx"
  ON "income_event_observations"("sync_run_id");
CREATE INDEX IF NOT EXISTS "income_event_observations_record_date_idx"
  ON "income_event_observations"("record_date");
