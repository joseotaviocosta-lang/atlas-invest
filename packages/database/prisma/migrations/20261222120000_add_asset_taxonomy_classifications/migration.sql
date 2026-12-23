-- APP-26H-R2-R1 — Migration #67: versioned analytical taxonomy classifications.
-- Additive table only. NEVER mutates assets.type (legacy/fiscal identity).
-- One ACTIVE record per (asset_id, dimension); supersession preserves history.
-- Prepared and rehearsed in scratch/isolation only during R1-A; Owner application
-- requires explicit Gate R1-B authorization (schema evolution + nominal application).

CREATE TABLE "asset_taxonomy_classifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "asset_id" UUID NOT NULL,
  "dimension" VARCHAR(40) NOT NULL,
  "value" VARCHAR(64) NOT NULL,
  "state" VARCHAR(16) NOT NULL,
  "effective_from" DATE,
  "fingerprint" VARCHAR(64) NOT NULL,
  "supersedes_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "asset_taxonomy_classifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asset_taxonomy_classifications_state_check" CHECK ("state" IN ('ACTIVE', 'SUPERSEDED'))
);

CREATE UNIQUE INDEX "asset_taxonomy_one_active_uniq"
  ON "asset_taxonomy_classifications"("asset_id", "dimension")
  WHERE "state" = 'ACTIVE';

CREATE INDEX "asset_taxonomy_asset_dim_idx"
  ON "asset_taxonomy_classifications"("asset_id", "dimension");

ALTER TABLE "asset_taxonomy_classifications"
  ADD CONSTRAINT "asset_taxonomy_classifications_asset_id_fkey"
  FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "asset_taxonomy_classifications"
  ADD CONSTRAINT "asset_taxonomy_classifications_supersedes_id_fkey"
  FOREIGN KEY ("supersedes_id") REFERENCES "asset_taxonomy_classifications"("id") ON DELETE SET NULL ON UPDATE CASCADE;
