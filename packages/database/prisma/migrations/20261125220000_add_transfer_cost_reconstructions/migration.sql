-- APP-23D-R3B-R3: append-only TRANSFER_IN owner-declared cost reconstruction.
--
-- Additive only. No existing transaction is updated, deleted or reinterpreted.
-- The reconstruction is a derived-but-immutable provenance event applied at the
-- custody date by the replay input builder; the canonical TRANSFER_IN row stays
-- byte-identical. One ACTIVE reconstruction per (portfolio, source transfer);
-- revisions must be inserted as new rows that supersede the previous one.

CREATE TABLE "transfer_cost_reconstructions" (
    "id" UUID NOT NULL,
    "event_id" VARCHAR(64) NOT NULL,
    "portfolio_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "source_transfer_transaction_id" UUID NOT NULL,
    "gap_id" VARCHAR(64) NOT NULL,
    "quantity_covered" DECIMAL(38,18) NOT NULL,
    "declared_total_cost" DECIMAL(38,18) NOT NULL,
    "declared_unit_cost" DECIMAL(38,18) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "acquisition_date" DATE NOT NULL,
    "evidence_strength" VARCHAR(40) NOT NULL,
    "documentary_status" VARCHAR(40) NOT NULL,
    "evidence_fingerprint" VARCHAR(64) NOT NULL,
    "ledger_fingerprint" VARCHAR(64) NOT NULL,
    "policy_version" VARCHAR(80) NOT NULL,
    "policy_id" VARCHAR(4) NOT NULL,
    "source_type" VARCHAR(50) NOT NULL,
    "source_reference" VARCHAR(255) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "prior_institution_status" VARCHAR(40) NOT NULL,
    "prior_institution_name" VARCHAR(255),
    "actor_principal_id" VARCHAR(255) NOT NULL,
    "acknowledgement_key" VARCHAR(120) NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "supersedes_id" UUID,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transfer_cost_reconstructions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "transfer_cost_reconstructions_quantity_positive" CHECK ("quantity_covered" > 0),
    CONSTRAINT "transfer_cost_reconstructions_total_cost_positive" CHECK ("declared_total_cost" > 0),
    CONSTRAINT "transfer_cost_reconstructions_unit_cost_positive" CHECK ("declared_unit_cost" > 0),
    CONSTRAINT "transfer_cost_reconstructions_status_valid" CHECK ("status" IN ('ACTIVE', 'SUPERSEDED', 'REJECTED')),
    CONSTRAINT "transfer_cost_reconstructions_strength_valid" CHECK ("evidence_strength" = 'OWNER_DECLARATION_ONLY'),
    CONSTRAINT "transfer_cost_reconstructions_documentary_valid" CHECK ("documentary_status" = 'PRIMARY_DOCUMENT_ABSENT')
);

CREATE TABLE "transfer_cost_reconstruction_lots" (
    "id" UUID NOT NULL,
    "reconstruction_id" UUID NOT NULL,
    "evidence_record_id" UUID NOT NULL,
    "evidence_version" INTEGER NOT NULL,
    "quantity_covered" DECIMAL(38,18) NOT NULL,
    "unit_cost" DECIMAL(38,18),
    "total_cost" DECIMAL(38,18) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "acquisition_date" DATE NOT NULL,
    "source" VARCHAR(30) NOT NULL,
    "source_reference" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transfer_cost_reconstruction_lots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "transfer_cost_reconstruction_lots_quantity_positive" CHECK ("quantity_covered" > 0),
    CONSTRAINT "transfer_cost_reconstruction_lots_total_cost_positive" CHECK ("total_cost" > 0),
    CONSTRAINT "transfer_cost_reconstruction_lots_unit_cost_positive" CHECK ("unit_cost" IS NULL OR "unit_cost" > 0)
);

CREATE UNIQUE INDEX "transfer_cost_reconstructions_event_id_key"
    ON "transfer_cost_reconstructions"("event_id");

CREATE UNIQUE INDEX "transfer_cost_reconstruction_active_source_uniq"
    ON "transfer_cost_reconstructions"("portfolio_id", "source_transfer_transaction_id")
    WHERE "status" = 'ACTIVE';

CREATE INDEX "transfer_cost_reconstruction_portfolio_status_idx"
    ON "transfer_cost_reconstructions"("portfolio_id", "status");

CREATE INDEX "transfer_cost_reconstruction_asset_idx"
    ON "transfer_cost_reconstructions"("asset_id");

CREATE INDEX "transfer_cost_reconstruction_lot_reconstruction_idx"
    ON "transfer_cost_reconstruction_lots"("reconstruction_id");

ALTER TABLE "transfer_cost_reconstructions"
    ADD CONSTRAINT "transfer_cost_reconstructions_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "transfer_cost_reconstructions"
    ADD CONSTRAINT "transfer_cost_reconstructions_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "transfer_cost_reconstructions"
    ADD CONSTRAINT "transfer_cost_reconstructions_account_id_portfolio_id_fkey"
    FOREIGN KEY ("account_id", "portfolio_id") REFERENCES "accounts"("id", "portfolio_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "transfer_cost_reconstructions"
    ADD CONSTRAINT "transfer_cost_reconstructions_source_transfer_transaction_id_fkey"
    FOREIGN KEY ("source_transfer_transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "transfer_cost_reconstruction_lots"
    ADD CONSTRAINT "transfer_cost_reconstruction_lots_reconstruction_id_fkey"
    FOREIGN KEY ("reconstruction_id") REFERENCES "transfer_cost_reconstructions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
