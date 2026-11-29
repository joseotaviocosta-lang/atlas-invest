-- APP-24D-R1 - attention preferences and per-asset mutes.
CREATE TABLE "attention_preferences" (
    "user_id" UUID NOT NULL,
    "score_change_enabled" BOOLEAN NOT NULL DEFAULT true,
    "highlight_enabled" BOOLEAN NOT NULL DEFAULT true,
    "important_news_enabled" BOOLEAN NOT NULL DEFAULT true,
    "external_discovery_enabled" BOOLEAN NOT NULL DEFAULT true,
    "watchlist_priority_enabled" BOOLEAN NOT NULL DEFAULT true,
    "score_sensitivity" VARCHAR(16) NOT NULL DEFAULT 'STANDARD',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "attention_preferences_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "attention_preferences"
    ADD CONSTRAINT "attention_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "attention_preferences"
    ADD CONSTRAINT "attention_preferences_sensitivity_check"
    CHECK ("score_sensitivity" IN ('CONSERVATIVE', 'STANDARD', 'SENSITIVE'));

CREATE TABLE "attention_asset_mutes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "attention_asset_mutes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "attention_asset_mute_uniq"
    ON "attention_asset_mutes"("user_id", "asset_id");

CREATE INDEX "attention_asset_mute_user_idx"
    ON "attention_asset_mutes"("user_id");

ALTER TABLE "attention_asset_mutes"
    ADD CONSTRAINT "attention_asset_mutes_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "attention_asset_mutes"
    ADD CONSTRAINT "attention_asset_mutes_asset_id_fkey"
    FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
