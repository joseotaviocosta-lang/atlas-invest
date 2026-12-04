-- APP-24B-R4 - per-user saved Radar screener views.
-- Additive only. Stores filter/sort criteria, never results or financial facts.
-- Unique case-insensitive name per user is enforced by normalized_name.

CREATE TABLE "radar_saved_views" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "normalized_name" VARCHAR(60) NOT NULL,
    "state" JSONB NOT NULL,
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "radar_saved_views_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "radar_saved_views_user_normalized_name_key"
    ON "radar_saved_views"("user_id", "normalized_name");

CREATE INDEX "radar_saved_views_user_updated_idx"
    ON "radar_saved_views"("user_id", "updated_at" DESC);

ALTER TABLE "radar_saved_views"
    ADD CONSTRAINT "radar_saved_views_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
