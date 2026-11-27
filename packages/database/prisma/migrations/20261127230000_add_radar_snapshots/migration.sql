-- APP-24B - append-only Radar signal snapshots (explicit analyses only).
CREATE TABLE "radar_snapshots" (
    "id" UUID NOT NULL,
    "portfolio_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "analyzed_at" TIMESTAMPTZ(6) NOT NULL,
    "score" DECIMAL(10,2) NOT NULL,
    "confidence" VARCHAR(24) NOT NULL,
    "rank_position" INTEGER,
    "model_version" VARCHAR(64) NOT NULL,
    "factors" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "radar_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "radar_snapshot_identity"
    ON "radar_snapshots"("portfolio_id", "asset_id", "analyzed_at");

CREATE INDEX "radar_snapshot_asset_idx"
    ON "radar_snapshots"("portfolio_id", "asset_id", "analyzed_at" DESC);

ALTER TABLE "radar_snapshots"
    ADD CONSTRAINT "radar_snapshots_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "radar_snapshots"
    ADD CONSTRAINT "radar_snapshots_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "radar_snapshots"
    ADD CONSTRAINT "radar_snapshot_confidence_check"
    CHECK ("confidence" IN ('HIGH', 'MEDIUM', 'LOW', 'INSUFFICIENT_DATA'));

ALTER TABLE "radar_snapshots"
    ADD CONSTRAINT "radar_snapshot_score_check"
    CHECK ("score" >= 0 AND "score" <= 100);

ALTER TABLE "radar_snapshots"
    ADD CONSTRAINT "radar_snapshot_rank_check"
    CHECK ("rank_position" IS NULL OR "rank_position" >= 1);
