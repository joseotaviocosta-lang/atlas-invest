-- APP-26B — Append-Only Canonical Income Event Revisions (Option C Hybrid)
-- Additive migration only: creates `income_event_revisions` with strict constraints,
-- cross-portfolio FK protection, and conservative ON DELETE RESTRICT on financial audit trails.

CREATE TABLE IF NOT EXISTS "income_event_revisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "portfolio_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "identity_key" VARCHAR(128) NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "income_type" VARCHAR(32) NOT NULL,
    "status" VARCHAR(32) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "declared_date" DATE,
    "record_date" DATE,
    "ex_date" DATE,
    "payment_date" DATE,
    "eligible_quantity" DECIMAL(38,18),
    "amount_per_unit" DECIMAL(38,18),
    "gross_amount" DECIMAL(38,18) NOT NULL,
    "withholding_tax" DECIMAL(38,18),
    "net_amount" DECIMAL(38,18) NOT NULL,
    "paid_transaction_id" UUID,
    "source_type" VARCHAR(32) NOT NULL,
    "source_name" VARCHAR(120) NOT NULL,
    "source_reference" VARCHAR(255),
    "external_id" VARCHAR(255),
    "observed_at" TIMESTAMPTZ(6) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "income_event_revisions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "income_event_revisions_rev_positive_chk" CHECK ("revision_number" >= 1),
    CONSTRAINT "income_event_revisions_type_chk" CHECK ("income_type" IN ('DIVIDEND', 'JCP', 'FII_INCOME', 'OTHER_INCOME')),
    CONSTRAINT "income_event_revisions_status_chk" CHECK ("status" IN ('ANNOUNCED', 'ENTITLED', 'PAYABLE', 'PAID', 'CANCELLED')),
    CONSTRAINT "income_event_revisions_gross_nonneg_chk" CHECK ("gross_amount" >= 0),
    CONSTRAINT "income_event_revisions_net_nonneg_chk" CHECK ("net_amount" >= 0),
    CONSTRAINT "income_event_revisions_tax_nonneg_chk" CHECK ("withholding_tax" IS NULL OR "withholding_tax" >= 0),
    CONSTRAINT "income_event_revisions_qty_nonneg_chk" CHECK ("eligible_quantity" IS NULL OR "eligible_quantity" >= 0)
);

-- Foreign keys (cross-portfolio safe + conservative audit trail preservation)
ALTER TABLE "income_event_revisions"
  ADD CONSTRAINT "income_event_revisions_portfolio_id_fkey"
  FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "income_event_revisions"
  ADD CONSTRAINT "income_event_revisions_account_portfolio_fkey"
  FOREIGN KEY ("account_id", "portfolio_id") REFERENCES "accounts"("id", "portfolio_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "income_event_revisions"
  ADD CONSTRAINT "income_event_revisions_asset_id_fkey"
  FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "income_event_revisions"
  ADD CONSTRAINT "income_event_revisions_paid_transaction_id_fkey"
  FOREIGN KEY ("paid_transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Uniqueness & idempotency constraints
CREATE UNIQUE INDEX IF NOT EXISTS "income_event_revisions_portfolio_identity_rev_uniq"
  ON "income_event_revisions"("portfolio_id", "identity_key", "revision_number");

-- Partial unique index: a ledger transaction can be linked to at most ONE PAID income revision per portfolio
CREATE UNIQUE INDEX IF NOT EXISTS "income_event_revisions_paid_tx_uniq"
  ON "income_event_revisions"("portfolio_id", "paid_transaction_id")
  WHERE "paid_transaction_id" IS NOT NULL AND "status" = 'PAID';

-- Query indexes
CREATE INDEX IF NOT EXISTS "income_event_revisions_portfolio_identity_idx"
  ON "income_event_revisions"("portfolio_id", "identity_key");

CREATE INDEX IF NOT EXISTS "income_event_revisions_portfolio_payment_date_idx"
  ON "income_event_revisions"("portfolio_id", "payment_date");

CREATE INDEX IF NOT EXISTS "income_event_revisions_portfolio_asset_idx"
  ON "income_event_revisions"("portfolio_id", "asset_id");

CREATE INDEX IF NOT EXISTS "income_event_revisions_portfolio_status_idx"
  ON "income_event_revisions"("portfolio_id", "status");

CREATE INDEX IF NOT EXISTS "income_event_revisions_portfolio_currency_idx"
  ON "income_event_revisions"("portfolio_id", "currency");

CREATE INDEX IF NOT EXISTS "income_event_revisions_paid_tx_idx"
  ON "income_event_revisions"("paid_transaction_id");
