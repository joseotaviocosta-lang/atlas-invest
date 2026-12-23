-- APP-26D-R2: Migration #66 — Assisted canonical income write contract.
-- Additive tables only. NEVER applied to Owner DB in R2 (scratch validation only).
-- Decisions and applications are append-only; uniqueness barriers enforce
-- idempotency and single-application semantics at the persistence boundary.

CREATE TABLE IF NOT EXISTS "income_assisted_candidates" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "portfolio_id" UUID NOT NULL,
  "candidate_id" VARCHAR(80) NOT NULL,
  "observation_fingerprint" VARCHAR(64) NOT NULL,
  "ticker" VARCHAR(32) NOT NULL,
  "candidate_type" VARCHAR(40) NOT NULL,
  "temporal_classification" VARCHAR(40) NOT NULL,
  "proposed_canonical_status" VARCHAR(24),
  "economic_identity_key" VARCHAR(128),
  "approvable" BOOLEAN NOT NULL DEFAULT false,
  "blocking_reasons" JSONB NOT NULL,
  "preview_fingerprint" VARCHAR(64) NOT NULL,
  "evaluation_version" VARCHAR(48) NOT NULL,
  "snapshot_json" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "income_assisted_candidates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "income_candidates_portfolio_candidate_uniq"
  ON "income_assisted_candidates"("portfolio_id", "candidate_id");
CREATE UNIQUE INDEX IF NOT EXISTS "income_candidates_portfolio_obs_eval_uniq"
  ON "income_assisted_candidates"("portfolio_id", "observation_fingerprint", "evaluation_version");
CREATE INDEX IF NOT EXISTS "income_candidates_portfolio_approvable_idx"
  ON "income_assisted_candidates"("portfolio_id", "approvable");

CREATE TABLE IF NOT EXISTS "income_candidate_decisions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "portfolio_id" UUID NOT NULL,
  "candidate_id" VARCHAR(80) NOT NULL,
  "decision" VARCHAR(24) NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "snapshot_fingerprint" VARCHAR(64),
  "reason" VARCHAR(500),
  "idempotency_key" VARCHAR(128) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "income_candidate_decisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "income_candidate_decisions_portfolio_idem_uniq"
  ON "income_candidate_decisions"("portfolio_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "income_candidate_decisions_portfolio_candidate_idx"
  ON "income_candidate_decisions"("portfolio_id", "candidate_id");

CREATE TABLE IF NOT EXISTS "income_candidate_applications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "portfolio_id" UUID NOT NULL,
  "candidate_id" VARCHAR(80) NOT NULL,
  "candidate_row_id" UUID NOT NULL,
  "decision_id" UUID NOT NULL,
  "idempotency_key" VARCHAR(128) NOT NULL,
  "applied_identity_key" VARCHAR(128) NOT NULL,
  "revision_id" UUID NOT NULL,
  "revision_number" INTEGER NOT NULL,
  "snapshot_fingerprint" VARCHAR(64) NOT NULL,
  "status" VARCHAR(24) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "income_candidate_applications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "income_candidate_applications_candidate_fk"
    FOREIGN KEY ("candidate_row_id") REFERENCES "income_assisted_candidates"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "income_candidate_applications_portfolio_idem_uniq"
  ON "income_candidate_applications"("portfolio_id", "idempotency_key");
CREATE UNIQUE INDEX IF NOT EXISTS "income_candidate_applications_portfolio_candidate_uniq"
  ON "income_candidate_applications"("portfolio_id", "candidate_id");
