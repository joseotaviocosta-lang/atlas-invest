import {
  CanonicalAssetFundamentals,
  RawBrapiQuoteFundamentalsItem,
} from './types';

/**
 * Validates whether a ticker follows canonical B3 / market conventions.
 * Accepts standard equities (PETR4, VALE3), FIIs/ETFs (HGLG11, BOVA11), BDRs (AAPL34).
 * Strips whitespace and normalizes to uppercase.
 */
export function validateAndNormalizeTicker(rawTicker: string | null | undefined): string | null {
  if (!rawTicker || typeof rawTicker !== 'string') {
    return null;
  }
  const clean = rawTicker.trim().toUpperCase();
  if (!clean || !/^[A-Z0-9]{3,10}$/.test(clean)) {
    return null;
  }
  return clean;
}

/**
 * Parses and sanitizes a raw numeric or string value from an external provider into an exact decimal string.
 * Retains negative numbers and zero if legitimate, but converts NaN, Infinity, undefined, null, or empty string to null.
 * Rejects "0" only if non-meaningful, but does NOT treat missing as zero.
 */
function sanitizeDecimalString(val: number | string | null | undefined): string | null {
  if (val === null || val === undefined) {
    return null;
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    return val.toString();
  }
  const str = String(val).trim();
  if (str === '' || str === '—' || str === '-' || str.toLowerCase() === 'nan' || str.toLowerCase() === 'null') {
    return null;
  }
  const parsed = Number(str);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return str;
}

/**
 * Normalizes Dividend Yield to a standardized percentage string (e.g. "12.4" for 12.4%).
 * If BRAPI supplies ratio <= 1.0 (e.g. 0.124), converts to percentage string "12.4".
 * If BRAPI supplies already in percentage (e.g. 12.4), preserves it.
 */
export function normalizeDividendYieldPercentage(val: number | string | null | undefined): string | null {
  const sanitized = sanitizeDecimalString(val);
  if (sanitized === null) return null;

  const num = Number(sanitized);
  // Negative dividend yield is financially nonsensical -> null
  if (num < 0) return null;

  // If provided as a fraction (e.g. 0.0825 representing 8.25%), convert to percent
  if (num > 0 && num <= 1.0) {
    return (num * 100).toString();
  }
  return sanitized;
}

/**
 * Normalizes Return on Equity (ROE) to a standardized percentage string.
 * ROE can be legitimately negative (when net income is negative).
 * If provided as a fraction between -1.0 and 1.0 (e.g. 0.21 representing 21%), convert to percent.
 */
export function normalizeReturnOnEquityPercentage(val: number | string | null | undefined): string | null {
  const sanitized = sanitizeDecimalString(val);
  if (sanitized === null) return null;

  const num = Number(sanitized);
  if (num !== 0 && Math.abs(num) <= 1.0) {
    return (num * 100).toString();
  }
  return sanitized;
}

/**
 * Pure Normalizer: converts raw BRAPI payload item into CanonicalAssetFundamentals.
 *
 * Rules:
 * - Ações (Stocks): P/L, P/VP, DY, ROE, Market Cap.
 * - FIIs: P/VP (prefers fiiPriceToBook, falls back to priceToBook), DY (prefers fiiDividendYield, falls back to dividendYield).
 *   ROE and P/L are typically not applicable to FIIs and resolve to null unless explicitly provided and meaningful.
 * - ETFs / Treasuries: Fundamentals typically not applicable -> all null.
 * - Missing != Zero: Any missing field is strictly null.
 */
export function normalizeAssetFundamentals(params: {
  ticker: string;
  assetType?: 'STOCK' | 'FII' | 'ETF' | 'BDR' | 'TREASURY' | 'OTHER' | string;
  rawItem?: RawBrapiQuoteFundamentalsItem | null;
}): CanonicalAssetFundamentals {
  const normalizedTicker = validateAndNormalizeTicker(params.ticker) ?? params.ticker.trim().toUpperCase();
  const raw = params.rawItem;

  if (!raw) {
    return {
      ticker: normalizedTicker,
      priceEarnings: null,
      priceToBook: null,
      dividendYield: null,
      returnOnEquity: null,
      marketCap: null,
    };
  }

  const isFii = params.assetType === 'FII' || normalizedTicker.endsWith('11') && !normalizedTicker.startsWith('BOVA') && !normalizedTicker.startsWith('IVVB') && !normalizedTicker.startsWith('SMAL');
  const isEtf = params.assetType === 'ETF' || normalizedTicker === 'BOVA11' || normalizedTicker === 'IVVB11' || normalizedTicker === 'SMAL11';
  const isTreasury = params.assetType === 'TREASURY';

  // ETFs and Treasuries do not carry equity fundamentals
  if (isEtf || isTreasury) {
    return {
      ticker: normalizedTicker,
      priceEarnings: null,
      priceToBook: null,
      dividendYield: null,
      returnOnEquity: null,
      marketCap: null,
    };
  }

  let pe: string | null = null;
  let pvp: string | null = null;
  let dy: string | null = null;
  let roe: string | null = null;
  let mc: string | null = null;

  if (isFii) {
    // FII mapping: P/VP from fiiPriceToBook or priceToBook
    pvp = sanitizeDecimalString(raw.fiiPriceToBook ?? raw.priceToBook ?? raw.defaultKeyStatistics?.priceToBook);
    // DY from fiiDividendYield or dividendYield
    dy = normalizeDividendYieldPercentage(raw.fiiDividendYield ?? raw.dividendYield);
    // P/L and ROE are usually null for real-estate funds
    pe = sanitizeDecimalString(raw.priceEarnings);
    roe = normalizeReturnOnEquityPercentage(raw.returnOnEquity ?? raw.defaultKeyStatistics?.returnOnEquity ?? raw.financialData?.returnOnEquity);
    mc = sanitizeDecimalString(raw.marketCap);
  } else {
    // Standard Stock / BDR mapping
    pe = sanitizeDecimalString(raw.priceEarnings);
    pvp = sanitizeDecimalString(raw.priceToBook ?? raw.defaultKeyStatistics?.priceToBook);
    dy = normalizeDividendYieldPercentage(raw.dividendYield);
    roe = normalizeReturnOnEquityPercentage(raw.returnOnEquity ?? raw.defaultKeyStatistics?.returnOnEquity ?? raw.financialData?.returnOnEquity);
    mc = sanitizeDecimalString(raw.marketCap);
  }

  return {
    ticker: normalizedTicker,
    priceEarnings: pe,
    priceToBook: pvp,
    dividendYield: dy,
    returnOnEquity: roe,
    marketCap: mc,
  };
}
