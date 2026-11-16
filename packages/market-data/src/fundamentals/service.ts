import {
  AssetFundamentalsResult,
  RawBrapiQuoteFundamentalsItem,
} from './types';
import { normalizeAssetFundamentals, validateAndNormalizeTicker } from './normalizer';
import { InMemoryFundamentalsCache } from './cache';

export interface FundamentalsServiceOptions {
  readonly cache?: InMemoryFundamentalsCache;
  readonly fetchFn?: typeof fetch;
  readonly baseUrl?: string;
  readonly token?: string;
  readonly timeoutMs?: number;
  readonly now?: () => number;
}

export class AssetFundamentalsService {
  private readonly cache: InMemoryFundamentalsCache;
  private readonly fetchFn: typeof fetch;
  private readonly baseUrl: string;
  private readonly token?: string;
  private readonly timeoutMs: number;
  private readonly now: () => number;
  // Deduplicate in-flight requests for the same ticker
  private readonly inFlight = new Map<string, Promise<AssetFundamentalsResult>>();

  constructor(options: FundamentalsServiceOptions = {}) {
    this.cache = options.cache ?? new InMemoryFundamentalsCache();
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
    this.baseUrl = (
      options.baseUrl ??
      process.env.BRAPI_BASE_URL ??
      'https://brapi.dev/api'
    ).replace(/\/+$/, '');
    this.token = options.token ?? process.env.BRAPI_API_KEY ?? process.env.MARKET_DATA_API_TOKEN;
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.now = options.now ?? (() => Date.now());
  }

  getCache(): InMemoryFundamentalsCache {
    return this.cache;
  }

  /**
   * Retrieves asset fundamentals with resilient offline and fallback semantics.
   *
   * Flow:
   * 1. Check in-memory cache for FRESH entry. If present -> return CACHED.
   * 2. If MISS or EXPIRED, perform deduplicated fetch from provider (BRAPI).
   * 3. If online fetch succeeds -> cache as FRESH, return FRESH.
   * 4. If provider fails or network is offline -> attempt to serve STALE from cache.
   * 5. If no cached data exists -> return UNAVAILABLE with all null fields (never throw fatal error).
   */
  async getAssetFundamentals(params: {
    ticker: string;
    assetType?: string;
    token?: string;
  }): Promise<AssetFundamentalsResult> {
    const validTicker = validateAndNormalizeTicker(params.ticker);
    if (!validTicker) {
      return this.buildUnavailableResult(
        params.ticker ? params.ticker.trim().toUpperCase() : 'UNKNOWN',
        'INVALID_TICKER',
      );
    }

    // 1. Fresh Cache Check
    const cachedFresh = this.cache.get(validTicker, { allowStale: false });
    if (cachedFresh) {
      return cachedFresh;
    }

    // 2. Concurrency Deduplication
    let pending = this.inFlight.get(validTicker);
    if (!pending) {
      pending = this.fetchAndNormalize({
        ticker: validTicker,
        assetType: params.assetType,
        token: params.token ?? this.token,
      }).finally(() => {
        this.inFlight.delete(validTicker);
      });
      this.inFlight.set(validTicker, pending);
    }

    return pending;
  }

  private async fetchAndNormalize(params: {
    ticker: string;
    assetType?: string;
    token?: string;
  }): Promise<AssetFundamentalsResult> {
    const { ticker, assetType, token } = params;

    try {
      const url = new URL(`${this.baseUrl}/quote/${encodeURIComponent(ticker)}`);
      // Request defaultKeyStatistics and summaryProfile modules if available
      url.searchParams.set('modules', 'defaultKeyStatistics,summaryProfile');

      const headers: Record<string, string> = {
        'User-Agent': 'Atlas-Invest/0.1.0',
        Accept: 'application/json',
      };
      if (token && token.trim()) {
        headers['Authorization'] = `Bearer ${token.trim()}`;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

      let res = await this.fetchFn(url.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal,
      }).catch(() => null);

      clearTimeout(timeout);

      // Fallback: If modules request failed (e.g. 403 Forbidden on basic plan), retry standard quote
      if (!res || !res.ok) {
        const fallbackUrl = new URL(`${this.baseUrl}/quote/${encodeURIComponent(ticker)}`);
        const c2 = new AbortController();
        const t2 = setTimeout(() => c2.abort(), this.timeoutMs);
        res = await this.fetchFn(fallbackUrl.toString(), {
          method: 'GET',
          headers,
          signal: c2.signal,
        }).catch(() => null);
        clearTimeout(t2);
      }

      if (res && res.ok) {
        const data = (await res.json().catch(() => null)) as {
          results?: RawBrapiQuoteFundamentalsItem[];
        };

        const rawItem = data?.results && data.results.length > 0 ? data.results[0] : null;
        if (rawItem) {
          const canonical = normalizeAssetFundamentals({
            ticker,
            assetType,
            rawItem,
          });

          const result: AssetFundamentalsResult = {
            ticker,
            fundamentals: canonical,
            source: {
              provider: 'BRAPI',
              status: 'FRESH',
              asOf: new Date(this.now()).toISOString(),
            },
          };

          this.cache.set(ticker, result);
          return result;
        }
      }
    } catch {
      // Network/provider error falls through to stale/unavailable check
    }

    // 3. Fallback to STALE Cache if available
    const staleCached = this.cache.get(ticker, { allowStale: true });
    if (staleCached) {
      return staleCached;
    }

    // 4. Honest UNAVAILABLE fallback
    return this.buildUnavailableResult(ticker, 'BRAPI_PROVIDER_UNAVAILABLE');
  }

  private buildUnavailableResult(ticker: string, _reason: string): AssetFundamentalsResult {
    return {
      ticker,
      fundamentals: {
        ticker,
        priceEarnings: null,
        priceToBook: null,
        dividendYield: null,
        returnOnEquity: null,
        marketCap: null,
      },
      source: {
        provider: 'BRAPI',
        status: 'UNAVAILABLE',
        asOf: new Date(this.now()).toISOString(),
        isFallback: true,
      },
    };
  }
}
