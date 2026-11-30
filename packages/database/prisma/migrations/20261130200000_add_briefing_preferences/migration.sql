-- APP-24E-R2 — per-user briefing presentation preferences.
-- Additive only. No existing table is altered; defaults reproduce Today's
-- current behavior for every existing user.

CREATE TABLE "briefing_preferences" (
    "user_id" UUID NOT NULL,
    "density" VARCHAR(16) NOT NULL DEFAULT 'STANDARD',
    "focus" VARCHAR(16) NOT NULL DEFAULT 'BALANCED',
    "watchlist_priority_enabled" BOOLEAN NOT NULL DEFAULT true,
    "news_priority" VARCHAR(16) NOT NULL DEFAULT 'BALANCED',
    "show_external_discoveries" BOOLEAN NOT NULL DEFAULT true,
    "show_important_news" BOOLEAN NOT NULL DEFAULT true,
    "show_watching" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "briefing_preferences_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "briefing_preferences"
    ADD CONSTRAINT "briefing_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
