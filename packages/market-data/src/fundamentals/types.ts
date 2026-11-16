/**
 * Canonical Data Contracts and Invariants for Asset Fundamentals (Phase 0.2.0 - APP-19C).
 *
 * ARCHITECTURAL INVARIANTS:
 * 1. DESCRIPTIVE_INFORMATION_NOT_RECOMMENDATION:
 *    Fundamentals reflect descriptive metrics reported by the market data provider.
 *    Atlas NEVER computes scores, buy/sell signals, target prices or qualitative ratings here.
 * 2. MISSING_IS_NOT_ZERO:
 *    When a provider does not supply a metric, or when an asset class does not support it,
 *    the value MUST be strictly `null` (never fabricated as 0, 0.00 or "0").
 * 3. ARBITRARY_PRECISION_PRESERVATION:
 *    Underlying numeric values are preserved as exact canonical decimal strings.
 *    No premature visual rounding (e.g. 2 decimal places) inside this layer.
 * 4. CANONICAL_PERCENTAGE_RATIO:
 *    Dividend Yield and ROE are represented as decimal percentage values in canonical string form
 *    (e.g., "12.4" for 12.4% or "0.124" as normalized ratio; here we standardize on percentage string "12.4"
 *    compatible with formatPercentage() and the Opportunity Radar convention).
 * 5. FRESHNESS_AND_STALE_HONESTY:
 *    Source metadata clearly distinguishes FRESH (from online provider), CACHED (from active TTL),
 *    STALE (from expired cache served in degraded/offline mode), and UNAVAILABLE.
 */

export type FundamentalsSourceStatus = 'FRESH' | 'CACHED' | 'STALE' | 'UNAVAILABLE';

export interface CanonicalAssetFundamentals {
  /** Canonical instrument ticker (e.g. PETR4, HGLG11, IVVB11) */
  readonly ticker: string;
  /** Price-to-Earnings ratio (P/L), or null if unavailable / negative / not applicable */
  readonly priceEarnings: string | null;
  /** Price-to-Book ratio (P/VP), or null if unavailable */
  readonly priceToBook: string | null;
  /** Dividend Yield annualized percentage string (e.g. "8.50" for 8.5%), or null */
  readonly dividendYield: string | null;
  /** Return on Equity percentage string (e.g. "21.5" for 21.5%), or null */
  readonly returnOnEquity: string | null;
  /** Market Capitalization string (in base currency), or null if not provided */
  readonly marketCap: string | null;
}

export interface FundamentalsProvenance {
  readonly provider: string;
  readonly status: FundamentalsSourceStatus;
  readonly asOf: string; // ISO 8601 timestamp
  readonly cachedAt?: string | null;
  readonly isFallback?: boolean;
}

export interface AssetFundamentalsResult {
  readonly ticker: string;
  readonly fundamentals: CanonicalAssetFundamentals;
  readonly source: FundamentalsProvenance;
}

/**
 * Raw input shape accepted by the fundamentals normalizer.
 * Accommodates BRAPI quote responses with modules=defaultKeyStatistics,financialData,summaryProfile
 * as well as existing FetchedAssetIntelligence representations.
 */
export interface RawBrapiQuoteFundamentalsItem {
  symbol?: string | null;
  priceEarnings?: number | string | null;
  priceToBook?: number | string | null;
  fiiPriceToBook?: number | string | null;
  dividendYield?: number | string | null;
  fiiDividendYield?: number | string | null;
  returnOnEquity?: number | string | null;
  marketCap?: number | string | null;
  regularMarketTime?: string | null;
  defaultKeyStatistics?: {
    priceToBook?: number | string | null;
    returnOnEquity?: number | string | null;
    trailingEps?: number | string | null;
    forwardEps?: number | string | null;
  } | null;
  financialData?: {
    returnOnEquity?: number | string | null;
    currentPrice?: number | string | null;
    totalRevenue?: number | string | null;
  } | null;
  summaryProfile?: {
    sector?: string | null;
    industry?: string | null;
    listingSegment?: string | null;
  } | null;
}
