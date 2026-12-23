import { LocalDate, type Transaction } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';

export interface HistoricalEntitlementResult {
  readonly assetId: string;
  readonly accountId: string | null;
  readonly entitlementDate: string;
  readonly eligibleQuantity: string;
  readonly hasEntitlement: boolean;
  readonly costBasisStatus: 'KNOWN' | 'INCOMPLETE' | 'NO_POSITION';
}

/**
 * Deterministic historical holding replay at `entitlementDate` (Data COM / recordDate).
 *
 * INVARIANTS:
 * - Uses `PortfolioReplayEngine.replay({ asOfDate: entitlementDate })` — NEVER current quantity.
 * - Respects splits, reverse splits, bonuses, subscriptions, transfers, buys, sells, and OPENING_POSITION.
 * - Incomplete cost basis (`costBasisStatus === 'INCOMPLETE'`, e.g. FESA4) NEVER blocks entitlement
 *   when quantity at entitlementDate is proven > 0.
 */
export function resolveHistoricalEligibleQuantity(input: {
  readonly portfolioId: string;
  readonly transactions: readonly Transaction[];
  readonly assetId: string;
  readonly accountId?: string;
  readonly entitlementDate: string; // YYYY-MM-DD (Data COM / recordDate)
}): HistoricalEntitlementResult {
  LocalDate.from(input.entitlementDate); // strict civil-date validation

  const replay = replayPortfolio({
    portfolioId: input.portfolioId,
    transactions: input.transactions,
    asOfDate: input.entitlementDate,
  });

  if (input.accountId) {
    const accountState = replay.state.accounts.get(input.accountId);
    const assetState = accountState?.assets.get(input.assetId);
    if (!assetState || !assetState.quantity.isPositive()) {
      return Object.freeze({
        assetId: input.assetId,
        accountId: input.accountId,
        entitlementDate: input.entitlementDate,
        eligibleQuantity: '0',
        hasEntitlement: false,
        costBasisStatus: 'NO_POSITION',
      });
    }
    return Object.freeze({
      assetId: input.assetId,
      accountId: input.accountId,
      entitlementDate: input.entitlementDate,
      eligibleQuantity: assetState.quantity.value,
      hasEntitlement: true,
      costBasisStatus: assetState.costBasisStatus,
    });
  }

  const assetState = replay.state.assets.get(input.assetId);
  if (!assetState || !assetState.quantity.isPositive()) {
    return Object.freeze({
      assetId: input.assetId,
      accountId: null,
      entitlementDate: input.entitlementDate,
      eligibleQuantity: '0',
      hasEntitlement: false,
      costBasisStatus: 'NO_POSITION',
    });
  }

  return Object.freeze({
    assetId: input.assetId,
    accountId: null,
    entitlementDate: input.entitlementDate,
    eligibleQuantity: assetState.quantity.value,
    hasEntitlement: true,
    costBasisStatus: assetState.costBasisStatus,
  });
}
