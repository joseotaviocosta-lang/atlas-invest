import type { Transaction } from '@atlas/domain';
import { isBrazilianTaxAsset } from '@atlas/domain';

/**
 * APP-23E — canonical fiscal routing filter.
 *
 * Only transactions whose asset is provably admitted on a Brazilian venue reach
 * the Brazilian tax engines. Foreign assets (and unknown ones) are excluded
 * before projection, so they never create a category, a loss bucket or a
 * liability — and never degrade the Brazilian month status either.
 *
 * Events without an asset (deposit, withdrawal, fee, cash flow) are kept: they
 * carry no tax category and are ignored by the liability engine.
 */
export interface AssetJurisdictionRef {
  readonly id: string;
  readonly exchange: string;
  readonly currency: string;
}

export function toAssetJurisdictionMap(
  assets: readonly AssetJurisdictionRef[],
): Map<string, AssetJurisdictionRef> {
  return new Map(assets.map((asset) => [String(asset.id), asset]));
}

export function filterBrazilianTaxTransactions(
  transactions: readonly Transaction[],
  assetsById: ReadonlyMap<string, AssetJurisdictionRef>,
): Transaction[] {
  return transactions.filter((transaction) => {
    const rawAssetId = (transaction as { assetId?: unknown }).assetId;
    if (!rawAssetId) return true; // not asset-scoped (cash/fee/deposit)
    const asset = assetsById.get(String(rawAssetId));
    if (!asset) return false; // fail closed: unknown asset is never Brazilian
    return isBrazilianTaxAsset({ exchange: asset.exchange, currency: asset.currency });
  });
}

/** Keeps only Brazilian assets in the type map consumed by the projection. */
export function filterBrazilianAssetTypes(
  assetTypeByAssetId: ReadonlyMap<string, string>,
  assetsById: ReadonlyMap<string, AssetJurisdictionRef>,
): Map<string, string> {
  const filtered = new Map<string, string>();
  for (const [assetId, type] of assetTypeByAssetId) {
    const asset = assetsById.get(assetId);
    if (asset && isBrazilianTaxAsset({ exchange: asset.exchange, currency: asset.currency })) {
      filtered.set(assetId, type);
    }
  }
  return filtered;
}

/**
 * Batched loader for use cases that only need the ledger: resolves the distinct
 * asset ids once and returns the Brazilian-only transaction slice.
 */
export async function loadBrazilianTaxTransactions(
  transactions: readonly Transaction[],
  assetRepository: {
    findByIds(ids: string[]): Promise<
      Array<{ id: unknown; type?: string; exchange?: string; currency?: string }>
    >;
  },
): Promise<{ transactions: Transaction[]; assetTypeByAssetId: Map<string, string> }> {
  const assetIds = new Set<string>();
  for (const transaction of transactions) {
    const assetId = (transaction as { assetId?: unknown }).assetId;
    if (assetId) assetIds.add(String(assetId));
  }
  if (assetIds.size === 0) return { transactions: [...transactions], assetTypeByAssetId: new Map() };

  const assets = await assetRepository.findByIds([...assetIds]);
  const jurisdictionByAssetId = toAssetJurisdictionMap(
    assets.map((asset) => ({
      id: String(asset.id),
      exchange: String(asset.exchange ?? ''),
      currency: String(asset.currency ?? ''),
    })),
  );
  const assetTypeByAssetId = new Map<string, string>();
  for (const asset of assets) {
    if (asset.type) assetTypeByAssetId.set(String(asset.id), asset.type);
  }
  return {
    transactions: filterBrazilianTaxTransactions(transactions, jurisdictionByAssetId),
    assetTypeByAssetId: filterBrazilianAssetTypes(assetTypeByAssetId, jurisdictionByAssetId),
  };
}