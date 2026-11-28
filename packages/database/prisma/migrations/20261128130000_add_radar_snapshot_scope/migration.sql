-- APP-24B-R2 - cross-universe snapshots.
-- Adds the universe scope and the comparable market score to snapshots.
ALTER TABLE "radar_snapshots"
    ADD COLUMN "scope" VARCHAR(16) NOT NULL DEFAULT 'OWNED',
    ADD COLUMN "market_score" DECIMAL(10,2);

ALTER TABLE "radar_snapshots"
    ADD CONSTRAINT "radar_snapshot_scope_check" CHECK ("scope" IN ('OWNED', 'EXTERNAL'));

CREATE INDEX "radar_snapshot_scope_idx"
    ON "radar_snapshots"("portfolio_id", "asset_id", "scope", "analyzed_at" DESC);
