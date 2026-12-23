-- APP-25C-R3-B: Historical Opening Position Foundation (additive, idempotent, reversible)
-- Adds DB-level scope invariant and deterministic idempotency partial unique index
-- for canonical ledger transaction type 'OPENING_POSITION'.
-- Zero mutations to existing rows; zero relaxation of constraints on other types.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transactions_opening_position_scope_check'
  ) THEN
    ALTER TABLE "transactions"
    ADD CONSTRAINT "transactions_opening_position_scope_check"
    CHECK (
      (
        "type" = 'OPENING_POSITION'
        AND "asset_id" IS NOT NULL
        AND "quantity" IS NOT NULL
        AND "quantity" > 0
        AND ("amount" IS NULL OR "amount" >= 0)
        AND "unit_price" IS NULL
        AND "fees" IS NULL
        AND "taxes" IS NULL
        AND "factor" IS NULL
      )
      OR ("type" <> 'OPENING_POSITION')
    );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "transactions_opening_position_idempotency_uq"
  ON "transactions" ("portfolio_id", "account_id", "asset_id", "trade_date", "external_id")
  WHERE "type" = 'OPENING_POSITION' AND "external_id" IS NOT NULL;
