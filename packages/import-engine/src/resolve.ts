/**
 * Phase 5K — ticker/account resolution helpers (pure).
 *
 * Ticker is NEVER identity: resolution maps display labels to canonical
 * AssetIds through explicit match states. Unknown tickers never become zero
 * and never auto-create assets.
 */

import { findPredecessorEntry } from '@atlas/domain';
import type { AccountRef, AccountResolution, AssetRef, AssetResolution } from './types';

export interface AssetMatch {
  resolution: AssetResolution;
  asset: AssetRef | null;
  candidates: AssetRef[];
  /**
   * True when the ticker resolved through an explicit successor mapping
   * (e.g. MBRF3 → MRFG3 asset row). No asset is created, nothing is renamed;
   * the canonical identity stays the predecessor's AssetId.
   */
  viaSuccessor: boolean;
}

/**
 * Common documented aliases for US dual-class securities where clearing houses
 * or document providers omit punctuation (e.g. BRK.B on NYSE traded as BRKB on Tape B / Apex).
 */
export const US_TICKER_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'BRK.B': 'BRKB',
  'BRK/B': 'BRKB',
  'BRK-B': 'BRKB',
  'BRK.A': 'BRKA',
  'BRK/A': 'BRKA',
  'BRK-A': 'BRKA',
});

export function normalizeUsTickerAlias(rawTicker: string): string {
  const upper = rawTicker.trim().toUpperCase();
  return US_TICKER_ALIASES[upper] ?? upper;
}

export function resolveAsset(
  ticker: string,
  assets: AssetRef[],
  expectedExchange?: string,
): AssetMatch {
  const normalized = ticker.trim().toUpperCase();
  const normalizedExchange = expectedExchange?.trim().toUpperCase();

  const matches = assets.filter((asset) => {
    const tickerMatches = asset.ticker.trim().toUpperCase() === normalized;
    if (!tickerMatches) return false;
    if (normalizedExchange) {
      return asset.exchange.trim().toUpperCase() === normalizedExchange;
    }
    return true;
  });

  // If expectedExchange was specified, but matches by ticker exist on a DIFFERENT exchange:
  if (normalizedExchange && matches.length === 0) {
    const wrongExchangeMatches = assets.filter(
      (asset) => asset.ticker.trim().toUpperCase() === normalized,
    );
    if (wrongExchangeMatches.length > 0) {
      // Must NOT silently resolve to the wrong exchange (Section 45)
      return {
        resolution: 'AMBIGUOUS',
        asset: null,
        candidates: [...wrongExchangeMatches],
        viaSuccessor: false,
      };
    }
  }

  if (matches.length === 0) {
    const aliasTarget = US_TICKER_ALIASES[normalized];
    if (aliasTarget) {
      const aliasMatches = assets.filter((asset) => {
        const tickerMatches =
          asset.ticker.trim().toUpperCase() === aliasTarget ||
          normalizeUsTickerAlias(asset.ticker) === aliasTarget;
        if (!tickerMatches) return false;
        if (normalizedExchange) {
          return asset.exchange.trim().toUpperCase() === normalizedExchange;
        }
        return true;
      });
      if (aliasMatches.length > 0) {
        const active = aliasMatches.filter((asset) => asset.status === 'ACTIVE');
        const pool = active.length > 0 ? active : aliasMatches;
        if (pool.length === 1) {
          return { resolution: 'RESOLVED', asset: pool[0]!, candidates: [], viaSuccessor: false };
        }
        return { resolution: 'AMBIGUOUS', asset: null, candidates: [...pool], viaSuccessor: false };
      }
    }

    return resolveViaSuccessor(normalized, assets);
  }
  const active = matches.filter((asset) => asset.status === 'ACTIVE');
  const pool = active.length > 0 ? active : matches;
  if (pool.length === 1) {
    return { resolution: 'RESOLVED', asset: pool[0]!, candidates: [], viaSuccessor: false };
  }
  return { resolution: 'AMBIGUOUS', asset: null, candidates: [...pool], viaSuccessor: false };
}

/**
 * Successor fallback: a known successor ticker (e.g. MBRF3) resolves to the
 * predecessor's canonical asset row (e.g. MRFG3). Explicit audited mapping
 * only — unknown tickers still return NOT_FOUND, never fuzzy matches, never
 * auto-created assets.
 */
function resolveViaSuccessor(normalizedTicker: string, assets: AssetRef[]): AssetMatch {
  const entry = findPredecessorEntry(normalizedTicker);
  if (!entry) {
    return { resolution: 'NOT_FOUND', asset: null, candidates: [], viaSuccessor: false };
  }
  const predecessor = entry.predecessor.trim().toUpperCase();
  const matches = assets.filter((asset) => asset.ticker.trim().toUpperCase() === predecessor);
  if (matches.length === 0) {
    return { resolution: 'NOT_FOUND', asset: null, candidates: [], viaSuccessor: false };
  }
  const active = matches.filter((asset) => asset.status === 'ACTIVE');
  const pool = active.length > 0 ? active : matches;
  if (pool.length === 1) {
    return { resolution: 'RESOLVED', asset: pool[0]!, candidates: [], viaSuccessor: true };
  }
  return { resolution: 'AMBIGUOUS', asset: null, candidates: [...pool], viaSuccessor: true };
}

export interface AccountMatch {
  resolution: AccountResolution;
  account: AccountRef | null;
  candidates: AccountRef[];
}

/**
 * Real documentary account aliases mapped to canonical account names in the portfolio.
 * Each entry is backed by physical primary documents (Apex Clearing, DriveWealth, Avenue statement).
 * Never guesses, never uses fuzzy matching.
 */
export const DOCUMENTARY_ACCOUNT_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'avse-001-aswa000401': 'avenue securities - conta investimento usd',
  '6au-69434': 'avenue securities - conta investimento usd',
  '025847080': 'avenue securities - conta investimento usd',
});

export function resolveAccount(label: string | undefined, accounts: AccountRef[]): AccountMatch {
  if (label === undefined || label.trim() === '') {
    return { resolution: 'UNSPECIFIED', account: null, candidates: [] };
  }
  const trimmed = label.trim();
  const byId = accounts.find((account) => account.id === trimmed);
  if (byId) {
    return { resolution: 'RESOLVED', account: byId, candidates: [] };
  }
  const normalized = trimmed.toLowerCase();
  const byName = accounts.filter((account) => account.name.trim().toLowerCase() === normalized);
  if (byName.length === 1) {
    return { resolution: 'RESOLVED', account: byName[0]!, candidates: [] };
  }
  if (byName.length > 1) {
    return { resolution: 'AMBIGUOUS', account: null, candidates: [...byName] };
  }

  // Check documentary alias (e.g. legacy DriveWealth or Apex clearing house account numbers)
  const aliasTarget = DOCUMENTARY_ACCOUNT_ALIASES[normalized];
  if (aliasTarget) {
    const byAlias = accounts.filter(
      (account) => account.name.trim().toLowerCase() === aliasTarget,
    );
    if (byAlias.length === 1) {
      return { resolution: 'RESOLVED', account: byAlias[0]!, candidates: [] };
    }
    if (byAlias.length > 1) {
      return { resolution: 'AMBIGUOUS', account: null, candidates: [...byAlias] };
    }
  }

  return { resolution: 'NOT_FOUND', account: null, candidates: [] };
}
