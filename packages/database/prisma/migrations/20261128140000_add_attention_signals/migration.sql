-- APP-24D - attention signals (append-only events + interaction state).
CREATE TABLE "attention_signals" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "portfolio_id" UUID,
    "asset_id" UUID,
    "type" VARCHAR(40) NOT NULL,
    "severity" VARCHAR(20) NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "summary" VARCHAR(600) NOT NULL,
    "source_type" VARCHAR(40) NOT NULL,
    "source_event_id" VARCHAR(120) NOT NULL,
    "dedup_key" VARCHAR(200) NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seen_at" TIMESTAMPTZ(6),
    "dismissed_at" TIMESTAMPTZ(6),
    "model_version" VARCHAR(64),
    "metadata" JSONB,
    CONSTRAINT "attention_signals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "attention_signal_dedup_uniq"
    ON "attention_signals"("dedup_key");

CREATE INDEX "attention_signal_user_seen_idx"
    ON "attention_signals"("user_id", "seen_at");

CREATE INDEX "attention_signal_created_idx"
    ON "attention_signals"("created_at" DESC);

CREATE INDEX "attention_signal_asset_idx"
    ON "attention_signals"("asset_id");

ALTER TABLE "attention_signals"
    ADD CONSTRAINT "attention_signals_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "attention_signals"
    ADD CONSTRAINT "attention_signals_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "attention_signals"
    ADD CONSTRAINT "attention_signals_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "attention_signals"
    ADD CONSTRAINT "attention_signal_type_check"
    CHECK ("type" IN (
        'RADAR_SCORE_CHANGE',
        'RADAR_ENTERED_HIGHLIGHT',
        'RADAR_LEFT_HIGHLIGHT',
        'IMPORTANT_NEWS',
        'WATCHLIST_CHANGE',
        'EXTERNAL_DISCOVERY'
    ));

ALTER TABLE "attention_signals"
    ADD CONSTRAINT "attention_signal_severity_check"
    CHECK ("severity" IN ('INFO', 'ATTENTION', 'HIGH_ATTENTION'));
