-- APP-23D-R3B-R3A-R3 — documentary evidence upgrade flow.
-- Additive only: never rewrites the financial reconstruction or the ledger.
-- Financial state stays in `transfer_cost_reconstructions`; documents evolve in
-- their own append-only tables and are linked by reference.

CREATE TABLE "documentary_evidence_artifacts" (
    "id" UUID NOT NULL,
    "event_id" VARCHAR(64) NOT NULL,
    "portfolio_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "reconstruction_id" UUID,
    "source_transfer_transaction_id" UUID,
    "gap_id" VARCHAR(64) NOT NULL,
    "document_type" VARCHAR(40) NOT NULL,
    "original_filename" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(80) NOT NULL,
    "file_size" BIGINT NOT NULL,
    "content_hash" VARCHAR(64) NOT NULL,
    "storage_reference" VARCHAR(500) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'UPLOADED',
    "source_description" VARCHAR(500),
    "document_date" DATE,
    "institution" VARCHAR(255),
    "notes" VARCHAR(2000),
    "uploaded_by" VARCHAR(255) NOT NULL,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "documentary_evidence_artifacts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "documentary_evidence_artifacts_event_id_key"
    ON "documentary_evidence_artifacts"("event_id");

CREATE UNIQUE INDEX "documentary_evidence_dedupe_uniq"
    ON "documentary_evidence_artifacts"("portfolio_id", "gap_id", "content_hash", "document_type");

CREATE INDEX "documentary_evidence_gap_idx"
    ON "documentary_evidence_artifacts"("portfolio_id", "gap_id");

CREATE INDEX "documentary_evidence_asset_idx"
    ON "documentary_evidence_artifacts"("asset_id");

ALTER TABLE "documentary_evidence_artifacts"
    ADD CONSTRAINT "documentary_evidence_artifacts_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "documentary_evidence_artifacts"
    ADD CONSTRAINT "documentary_evidence_artifacts_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "documentary_evidence_artifacts"
    ADD CONSTRAINT "documentary_evidence_artifacts_reconstruction_id_fkey"
    FOREIGN KEY ("reconstruction_id") REFERENCES "transfer_cost_reconstructions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "documentary_evidence_artifacts"
    ADD CONSTRAINT "documentary_evidence_artifacts_source_transfer_transaction_id_fkey"
    FOREIGN KEY ("source_transfer_transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "documentary_evidence_reviews" (
    "id" UUID NOT NULL,
    "event_id" VARCHAR(64) NOT NULL,
    "artifact_id" UUID NOT NULL,
    "portfolio_id" UUID NOT NULL,
    "reviewer_principal_id" VARCHAR(255) NOT NULL,
    "previous_status" VARCHAR(30) NOT NULL,
    "new_status" VARCHAR(40) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "field_coverage" JSONB,
    "conflict_detected" BOOLEAN NOT NULL DEFAULT false,
    "conflict_summary" VARCHAR(500),
    "policy_version" VARCHAR(80) NOT NULL,
    "notes" VARCHAR(2000),
    "reviewed_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "documentary_evidence_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "documentary_evidence_reviews_event_id_key"
    ON "documentary_evidence_reviews"("event_id");

CREATE INDEX "documentary_review_artifact_idx"
    ON "documentary_evidence_reviews"("artifact_id", "reviewed_at");

ALTER TABLE "documentary_evidence_reviews"
    ADD CONSTRAINT "documentary_evidence_reviews_artifact_id_fkey"
    FOREIGN KEY ("artifact_id") REFERENCES "documentary_evidence_artifacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "documentary_evidence_reviews"
    ADD CONSTRAINT "documentary_evidence_reviews_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Vocabulary and integrity guards (fail closed at the database level).
ALTER TABLE "documentary_evidence_artifacts"
    ADD CONSTRAINT "documentary_artifact_status_check"
    CHECK ("status" IN ('UPLOADED', 'VOIDED'));

ALTER TABLE "documentary_evidence_artifacts"
    ADD CONSTRAINT "documentary_artifact_type_check"
    CHECK ("document_type" IN (
        'BROKER_STATEMENT',
        'TRADE_CONFIRMATION',
        'CUSTODY_TRANSFER_CONFIRMATION',
        'POSITION_STATEMENT',
        'COST_BASIS_STATEMENT',
        'OTHER_PRIMARY_DOCUMENT',
        'OTHER_SUPPORTING_DOCUMENT'
    ));

ALTER TABLE "documentary_evidence_artifacts"
    ADD CONSTRAINT "documentary_artifact_hash_check"
    CHECK ("content_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "documentary_evidence_artifacts"
    ADD CONSTRAINT "documentary_artifact_size_check"
    CHECK ("file_size" > 0);

ALTER TABLE "documentary_evidence_reviews"
    ADD CONSTRAINT "documentary_review_status_check"
    CHECK ("new_status" IN (
        'ACCEPTED_AS_PRIMARY',
        'ACCEPTED_AS_SUPPORTING',
        'REJECTED',
        'SUPERSEDED',
        'CONFLICT_REQUIRES_REVIEW'
    ));

ALTER TABLE "documentary_evidence_reviews"
    ADD CONSTRAINT "documentary_review_reason_check"
    CHECK (length(trim("reason")) >= 10);
