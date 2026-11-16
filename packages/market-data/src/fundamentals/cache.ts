import { AssetFundamentalsResult } from './types';

export interface FundamentalsCacheEntry {
  readonly result: AssetFundamentalsResult;
  readonly cachedAtMs: number;
  readonly expiresAtMs: number;
  readonly staleUntilMs: number;
}

export interface FundamentalsCacheOptions {
  /** Fresh TTL in seconds (default: 4 hours = 14,400s) */
  readonly ttlSeconds?: number;
  /** Stale usable grace period in seconds (default: 72 hours = 259,200s) */
  readonly staleGraceSeconds?: number;
  /** Time provider function for deterministic testing */
  readonly now?: () => number;
}

export const DEFAULT_FUNDAMENTALS_TTL_SECONDS = 4 * 60 * 60; // 4 hours
export const DEFAULT_FUNDAMENTALS_STALE_GRACE_SECONDS = 72 * 60 * 60; // 3 days

/**
 * Resilient In-Memory Cache for Asset Fundamentals (APP-19C).
 *
 * Rules:
 * 1. Fresh Window (now <= expiresAtMs): returns status 'CACHED' or 'FRESH'.
 * 2. Stale Usable Window (expiresAtMs < now <= staleUntilMs):
 *    When allowStale is true (e.g. offline or provider failure), returns cached data marked explicitly as 'STALE'.
 * 3. Expired / Empty: returns null.
 * 4. Ticker Isolation: Keyed strictly by uppercase normalized ticker.
 */
export class InMemoryFundamentalsCache {
  private readonly entries = new Map<string, FundamentalsCacheEntry>();
  private readonly ttlMs: number;
  private readonly staleGraceMs: number;
  private readonly now: () => number;

  constructor(options: FundamentalsCacheOptions = {}) {
    this.ttlMs = (options.ttlSeconds ?? DEFAULT_FUNDAMENTALS_TTL_SECONDS) * 1000;
    this.staleGraceMs = (options.staleGraceSeconds ?? DEFAULT_FUNDAMENTALS_STALE_GRACE_SECONDS) * 1000;
    this.now = options.now ?? (() => Date.now());
  }

  get(ticker: string, options: { allowStale?: boolean } = {}): AssetFundamentalsResult | null {
    const key = ticker.trim().toUpperCase();
    const entry = this.entries.get(key);
    if (!entry) return null;

    const nowMs = this.now();
    // Fresh window
    if (nowMs <= entry.expiresAtMs) {
      return {
        ...entry.result,
        source: {
          ...entry.result.source,
          status: 'CACHED',
          cachedAt: new Date(entry.cachedAtMs).toISOString(),
        },
      };
    }

    // Stale window
    if (nowMs <= entry.staleUntilMs) {
      if (options.allowStale) {
        return {
          ...entry.result,
          source: {
            ...entry.result.source,
            status: 'STALE',
            cachedAt: new Date(entry.cachedAtMs).toISOString(),
          },
        };
      }
      // If caller doesn't allow stale, do NOT delete yet because it's still in stale window!
      return null;
    }

    // Completely expired beyond stale window
    this.entries.delete(key);
    return null;
  }

  set(ticker: string, result: AssetFundamentalsResult): void {
    const key = ticker.trim().toUpperCase();
    const nowMs = this.now();
    this.entries.set(key, {
      result,
      cachedAtMs: nowMs,
      expiresAtMs: nowMs + this.ttlMs,
      staleUntilMs: nowMs + this.ttlMs + this.staleGraceMs,
    });
  }

  delete(ticker: string): void {
    const key = ticker.trim().toUpperCase();
    this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
  }

  size(): number {
    return this.entries.size;
  }
}
