-- APP-21C: Asset Fiscal Identity & Paying-Source Foundation
-- Creates asset_fiscal_profiles for storing canonical issuer/fund identities and user overrides.
-- Fully non-destructive: additive only, foreign keys with ON DELETE CASCADE.

-- CreateTable
CREATE TABLE "asset_fiscal_profiles" (
    "id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "entity_role" VARCHAR(30) NOT NULL,
    "tax_id" VARCHAR(14) NOT NULL,
    "legal_name" VARCHAR(255) NOT NULL,
    "source" VARCHAR(30) NOT NULL,
    "source_reference" VARCHAR(255),
    "user_id" UUID,
    "is_confirmed" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "asset_fiscal_profiles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "asset_fiscal_profiles_entity_role_check" CHECK ("entity_role" IN ('ISSUER', 'FUND', 'FUND_ADMINISTRATOR', 'PAYING_SOURCE', 'BRAZILIAN_CUSTODIAN', 'TREASURY_ENTITY')),
    CONSTRAINT "asset_fiscal_profiles_source_check" CHECK ("source" IN ('CANONICAL_INTERNAL', 'USER_ENTERED', 'PROVIDER_ENRICHED')),
    CONSTRAINT "asset_fiscal_profiles_tax_id_check" CHECK (length("tax_id") = 14)
);

-- CreateIndex
CREATE UNIQUE INDEX "asset_fiscal_profile_unique_source_idx"
ON "asset_fiscal_profiles"("asset_id", "entity_role", "source", "user_id");

-- CreateIndex
CREATE INDEX "asset_fiscal_profile_asset_role_idx"
ON "asset_fiscal_profiles"("asset_id", "entity_role");

-- CreateIndex
CREATE INDEX "asset_fiscal_profile_tax_id_idx"
ON "asset_fiscal_profiles"("tax_id");

-- CreateIndex
CREATE INDEX "asset_fiscal_profile_user_idx"
ON "asset_fiscal_profiles"("user_id");

-- AddForeignKey
ALTER TABLE "asset_fiscal_profiles"
ADD CONSTRAINT "asset_fiscal_profiles_asset_id_fkey"
FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_fiscal_profiles"
ADD CONSTRAINT "asset_fiscal_profiles_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
