/**
 * Project Atlas — Asset Fiscal Profile Repository Interface (APP-21C)
 *
 * Repository port for persisting and resolving canonical and user-scoped
 * fiscal identities of assets (issuers, funds, administrators, paying sources).
 */

import {
  AssetFiscalIdentity,
  FiscalEntityRole,
  FiscalDataSource,
} from '@atlas/domain';

export interface UpsertFiscalIdentityInput {
  readonly id?: string;
  readonly assetId: string;
  readonly entityRole: FiscalEntityRole;
  readonly taxId: string;
  readonly legalName: string;
  readonly source: FiscalDataSource;
  readonly sourceReference?: string;
  readonly userId?: string;
  readonly isConfirmed?: boolean;
}

export interface IAssetFiscalProfileRepository {
  findById(id: string): Promise<AssetFiscalIdentity | null>;

  findByAssetId(
    assetId: string,
    options?: { readonly userId?: string },
  ): Promise<AssetFiscalIdentity[]>;

  findByAssetIds(
    assetIds: readonly string[],
    options?: { readonly userId?: string },
  ): Promise<AssetFiscalIdentity[]>;

  findByTaxId(taxId: string): Promise<AssetFiscalIdentity[]>;

  upsert(input: UpsertFiscalIdentityInput): Promise<AssetFiscalIdentity>;

  upsertBatch(
    inputs: readonly UpsertFiscalIdentityInput[],
  ): Promise<AssetFiscalIdentity[]>;

  deleteUserOverride(
    assetId: string,
    entityRole: FiscalEntityRole,
    userId: string,
  ): Promise<boolean>;
}
