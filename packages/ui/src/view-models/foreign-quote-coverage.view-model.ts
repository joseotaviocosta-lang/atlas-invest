export type ForeignQuoteCoverageStatus = 'COMPLETE' | 'PARTIAL' | 'NONE';

export interface ForeignAssetQuoteSummary {
  assetId: string;
  ticker: string;
  price: string | null;
  currency: string;
  asOf: string | null;
  source: string | null;
  freshness: string | null;
  status: string;
  marketValue: string | null;
  totalCost: string | null;
  unrealizedGainLoss: string | null;
  unrealizedGainLossPercent: string | null;
}

export interface ForeignQuoteCoverageViewModel {
  status: ForeignQuoteCoverageStatus;
  totalForeignPositions: number;
  quotedPositions: number;
  unquotedPositions: number;
  stalePositions: number;
  coveragePercent: string;
  summaryLabel: string;
  nativeTotals: {
    currency: string;
    totalMarketValue: string | null;
    totalCost: string | null;
    totalUnrealizedGainLoss: string | null;
    totalUnrealizedGainLossPercent: string | null;
  } | null;
  positions: ForeignAssetQuoteSummary[];
}

export interface PositionValuationLike {
  assetId: string;
  ticker?: string | null;
  currency: string;
  quantity?: string | null;
  totalCost?: { amount: string; currency: string } | null;
  averageCost?: { amount: string; currency: string } | null;
  quote?: {
    price: string;
    currency: string;
    asOf?: string | null;
    source?: string | null;
    freshness?: string | null;
    status?: string | null;
  } | null;
  marketValue?: { amount: string; currency: string } | null;
  unrealizedGainLoss?: { amount: string; currency: string } | null;
  unrealizedGainLossPercent?: string | null;
  status?: string | null;
  quoteFreshness?: string | null;
  quoteStatus?: string | null;
}

export interface TotalsByCurrencyLike {
  [currency: string]: {
    currency: string;
    marketValue?: { amount: string; currency: string } | null;
    costBasis?: { amount: string; currency: string } | null;
    knownCost?: { amount: string; currency: string } | null;
    unrealizedGainLoss?: { amount: string; currency: string } | null;
    unrealizedGainLossPercent?: string | null;
    valuedPositionsCount?: number;
    unvaluedPositionsCount?: number;
    stalePositionsCount?: number;
  };
}

/**
 * Pure derivation function for foreign quote coverage.
 * Filters positions for foreign currencies (non-BRL, typically USD) and computes
 * coverage status, counts, and native subtotal.
 *
 * Invariants:
 * - Decoupled from documentary completeness (R12).
 * - Multi-currency ready (not hardcoded to USD only).
 * - Zero floats: formats via pure string formatters.
 */
export function deriveForeignQuoteCoverage(
  positions: PositionValuationLike[] | null | undefined,
  totalsByCurrency?: TotalsByCurrencyLike | null,
  foreignCurrency: string = 'USD',
): ForeignQuoteCoverageViewModel {
  if (!positions || positions.length === 0) {
    return {
      status: 'NONE',
      totalForeignPositions: 0,
      quotedPositions: 0,
      unquotedPositions: 0,
      stalePositions: 0,
      coveragePercent: '0%',
      summaryLabel: 'Nenhuma posição estrangeira encontrada',
      nativeTotals: null,
      positions: [],
    };
  }

  const foreignPositions = positions.filter((p) => p.currency === foreignCurrency);
  const total = foreignPositions.length;

  if (total === 0) {
    return {
      status: 'NONE',
      totalForeignPositions: 0,
      quotedPositions: 0,
      unquotedPositions: 0,
      stalePositions: 0,
      coveragePercent: '0%',
      summaryLabel: 'Nenhuma posição na moeda informada',
      nativeTotals: null,
      positions: [],
    };
  }

  const summaries: ForeignAssetQuoteSummary[] = [];
  let quotedCount = 0;
  let staleCount = 0;

  for (const pos of foreignPositions) {
    const hasQuote = Boolean(pos.quote && pos.quote.price);
    const isStale = pos.quoteFreshness === 'STALE' || pos.quote?.freshness === 'STALE';

    if (hasQuote) {
      quotedCount++;
      if (isStale) staleCount++;
    }

    summaries.push({
      assetId: pos.assetId,
      ticker: pos.ticker || '—',
      price: pos.quote?.price ?? null,
      currency: pos.currency,
      asOf: pos.quote?.asOf ?? null,
      source: pos.quote?.source ?? null,
      freshness: isStale ? 'STALE' : pos.quote ? 'FRESH' : null,
      status: pos.status ?? (hasQuote ? 'VALUED' : 'QUOTE_UNAVAILABLE'),
      marketValue: pos.marketValue?.amount ?? null,
      totalCost: pos.totalCost?.amount ?? null,
      unrealizedGainLoss: pos.unrealizedGainLoss?.amount ?? null,
      unrealizedGainLossPercent: pos.unrealizedGainLossPercent ?? null,
    });
  }

  const unquotedCount = total - quotedCount;

  let status: ForeignQuoteCoverageStatus = 'NONE';
  if (quotedCount === total) {
    status = 'COMPLETE';
  } else if (quotedCount > 0) {
    status = 'PARTIAL';
  }

  const rawPercent = ((quotedCount / total) * 100).toFixed(0);
  const coveragePercent = `${rawPercent}%`;
  const summaryLabel = `Cotações internacionais: ${quotedCount} de ${total} disponíveis`;

  // Native totals
  let nativeTotals = null;
  const curTotals = totalsByCurrency?.[foreignCurrency];
  if (curTotals) {
    nativeTotals = {
      currency: foreignCurrency,
      totalMarketValue: curTotals.marketValue?.amount ?? null,
      totalCost: curTotals.knownCost?.amount ?? curTotals.costBasis?.amount ?? null,
      totalUnrealizedGainLoss: curTotals.unrealizedGainLoss?.amount ?? null,
      totalUnrealizedGainLossPercent: curTotals.unrealizedGainLossPercent ?? null,
    };
  }

  return {
    status,
    totalForeignPositions: total,
    quotedPositions: quotedCount,
    unquotedPositions: unquotedCount,
    stalePositions: staleCount,
    coveragePercent,
    summaryLabel,
    nativeTotals,
    positions: summaries,
  };
}
