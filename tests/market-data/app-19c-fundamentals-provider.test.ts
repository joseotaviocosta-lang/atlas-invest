import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  normalizeAssetFundamentals,
  validateAndNormalizeTicker,
  normalizeDividendYieldPercentage,
  normalizeReturnOnEquityPercentage,
  InMemoryFundamentalsCache,
  AssetFundamentalsService,
  AssetFundamentalsResult,
} from '../../packages/market-data/src/fundamentals';

describe('APP-19C: Fundamentals Provider Contract, Resilient Cache & Offline Data Foundation', () => {
  describe('Gate L: Ticker Validation & Normalization', () => {
    it('validates and normalizes valid B3 stock tickers', () => {
      expect(validateAndNormalizeTicker('petr4')).toBe('PETR4');
      expect(validateAndNormalizeTicker('  vale3  ')).toBe('VALE3');
      expect(validateAndNormalizeTicker('ITUB4')).toBe('ITUB4');
    });

    it('validates and normalizes FIIs, ETFs, BDRs', () => {
      expect(validateAndNormalizeTicker('hglg11')).toBe('HGLG11');
      expect(validateAndNormalizeTicker('bova11')).toBe('BOVA11');
      expect(validateAndNormalizeTicker('aapl34')).toBe('AAPL34');
    });

    it('rejects invalid ticker strings, whitespace-only, special characters, or extreme lengths', () => {
      expect(validateAndNormalizeTicker('')).toBeNull();
      expect(validateAndNormalizeTicker('   ')).toBeNull();
      expect(validateAndNormalizeTicker(null)).toBeNull();
      expect(validateAndNormalizeTicker(undefined)).toBeNull();
      expect(validateAndNormalizeTicker('PETR4;DROP TABLE')).toBeNull();
      expect(validateAndNormalizeTicker('AB')).toBeNull(); // Less than 3 chars
      expect(validateAndNormalizeTicker('TOOLONGAST12345')).toBeNull(); // More than 10 chars
    });
  });

  describe('Gate S: Unit Tests for Normalizer (Equities, FIIs, Units, Nullability, Missing!=Zero)', () => {
    it('normalizes a complete stock with all fundamental metrics', () => {
      const raw = {
        symbol: 'PETR4',
        priceEarnings: 4.85,
        priceToBook: 1.15,
        dividendYield: 14.5,
        returnOnEquity: 24.2,
        marketCap: 450000000000,
      };

      const result = normalizeAssetFundamentals({
        ticker: 'PETR4',
        assetType: 'STOCK',
        rawItem: raw,
      });

      expect(result.ticker).toBe('PETR4');
      expect(result.priceEarnings).toBe('4.85');
      expect(result.priceToBook).toBe('1.15');
      expect(result.dividendYield).toBe('14.5');
      expect(result.returnOnEquity).toBe('24.2');
      expect(result.marketCap).toBe('450000000000');
    });

    it('normalizes DY when provided as ratio fraction (e.g. 0.0825 -> "8.25")', () => {
      expect(normalizeDividendYieldPercentage(0.0825)).toBe('8.25');
      expect(normalizeDividendYieldPercentage('0.124')).toBe('12.4');
      expect(normalizeDividendYieldPercentage(12.4)).toBe('12.4');
      expect(normalizeDividendYieldPercentage(null)).toBeNull();
      expect(normalizeDividendYieldPercentage(-0.05)).toBeNull(); // Negative DY is nonsensical
    });

    it('normalizes ROE preserving legitimate negative values', () => {
      expect(normalizeReturnOnEquityPercentage(0.18)).toBe('18');
      expect(normalizeReturnOnEquityPercentage(-0.15)).toBe('-15');
      expect(normalizeReturnOnEquityPercentage('25.5')).toBe('25.5');
      expect(normalizeReturnOnEquityPercentage(null)).toBeNull();
    });

    it('Gate D: FII Mapping - maps fiiPriceToBook and fiiDividendYield to canonical fields', () => {
      const rawFii = {
        symbol: 'HGLG11',
        fiiPriceToBook: 0.98,
        fiiDividendYield: 8.75,
        priceEarnings: null,
        returnOnEquity: null,
      };

      const result = normalizeAssetFundamentals({
        ticker: 'HGLG11',
        assetType: 'FII',
        rawItem: rawFii,
      });

      expect(result.ticker).toBe('HGLG11');
      expect(result.priceToBook).toBe('0.98');
      expect(result.dividendYield).toBe('8.75');
      expect(result.priceEarnings).toBeNull();
      expect(result.returnOnEquity).toBeNull();
    });

    it('Gate J: Partial Data - keeps missing fields as strictly null (missing != zero)', () => {
      const partialRaw = {
        symbol: 'MGLU3',
        priceEarnings: null, // Loss-making company
        priceToBook: 1.05,
        dividendYield: null, // No dividends
        returnOnEquity: -8.5,
      };

      const result = normalizeAssetFundamentals({
        ticker: 'MGLU3',
        assetType: 'STOCK',
        rawItem: partialRaw,
      });

      expect(result.priceEarnings).toBeNull();
      expect(result.priceToBook).toBe('1.05');
      expect(result.dividendYield).toBeNull();
      expect(result.returnOnEquity).toBe('-8.5');
      expect(result.marketCap).toBeNull();
    });

    it('handles ETFs and Treasuries returning all nulls for company fundamentals', () => {
      const etfResult = normalizeAssetFundamentals({
        ticker: 'BOVA11',
        assetType: 'ETF',
        rawItem: { priceEarnings: 10, priceToBook: 2 },
      });
      expect(etfResult.priceEarnings).toBeNull();
      expect(etfResult.priceToBook).toBeNull();

      const treasuryResult = normalizeAssetFundamentals({
        ticker: 'NTNB2035',
        assetType: 'TREASURY',
        rawItem: { priceEarnings: 5 },
      });
      expect(treasuryResult.priceEarnings).toBeNull();
    });
  });

  describe('Gate T: Cache Tests (Fresh, Cached, Stale, Isolation & Expiration)', () => {
    let mockTime = 1000000;
    const now = () => mockTime;

    it('manages Fresh, Cached, and Stale lifecycles correctly', () => {
      const cache = new InMemoryFundamentalsCache({
        ttlSeconds: 100, // 100s TTL
        staleGraceSeconds: 500, // 500s Stale grace
        now,
      });

      const payload: AssetFundamentalsResult = {
        ticker: 'PETR4',
        fundamentals: {
          ticker: 'PETR4',
          priceEarnings: '5.0',
          priceToBook: '1.2',
          dividendYield: '10.0',
          returnOnEquity: '20.0',
          marketCap: '400B',
        },
        source: {
          provider: 'BRAPI',
          status: 'FRESH',
          asOf: new Date(mockTime).toISOString(),
        },
      };

      // Set in cache
      cache.set('PETR4', payload);
      expect(cache.size()).toBe(1);

      // Hit within Fresh window (mockTime + 50s)
      mockTime += 50000;
      const freshHit = cache.get('PETR4');
      expect(freshHit).not.toBeNull();
      expect(freshHit!.source.status).toBe('CACHED');

      // Beyond TTL (mockTime + 120s from start) -> expired for fresh, but available for stale
      mockTime += 70000;
      const expiredFresh = cache.get('PETR4', { allowStale: false });
      expect(expiredFresh).toBeNull();

      const staleHit = cache.get('PETR4', { allowStale: true });
      expect(staleHit).not.toBeNull();
      expect(staleHit!.source.status).toBe('STALE');

      // Beyond Stale Grace (mockTime + 700s) -> totally expired and pruned
      mockTime += 600000;
      const totallyExpired = cache.get('PETR4', { allowStale: true });
      expect(totallyExpired).toBeNull();
      expect(cache.size()).toBe(0);
    });

    it('Gate N: Cache Isolation - strictly isolates different tickers', () => {
      const cache = new InMemoryFundamentalsCache({ now });
      cache.set('PETR4', {
        ticker: 'PETR4',
        fundamentals: { ticker: 'PETR4', priceEarnings: '4.5', priceToBook: null, dividendYield: null, returnOnEquity: null, marketCap: null },
        source: { provider: 'BRAPI', status: 'FRESH', asOf: new Date(mockTime).toISOString() },
      });

      expect(cache.get('PETR3')).toBeNull();
      expect(cache.get('VALE3')).toBeNull();
      expect(cache.get('PETR4')).not.toBeNull();
    });
  });

  describe('Gate K, V, U: Service Flow, Offline Resilience & Deduplication', () => {
    let mockFetch: any;

    beforeEach(() => {
      mockFetch = vi.fn();
    });

    it('fetches from BRAPI, normalizes, caches, and returns FRESH data', async () => {
      const mockRaw = {
        results: [
          {
            symbol: 'VALE3',
            priceEarnings: 6.2,
            priceToBook: 1.45,
            dividendYield: 7.8,
            returnOnEquity: 18.5,
            marketCap: 280000000000,
          },
        ],
      };

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(mockRaw), { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );

      const service = new AssetFundamentalsService({
        fetchFn: mockFetch,
        token: 'secret-token',
      });

      const res = await service.getAssetFundamentals({ ticker: 'VALE3', assetType: 'STOCK' });

      expect(res.ticker).toBe('VALE3');
      expect(res.source.status).toBe('FRESH');
      expect(res.fundamentals.priceEarnings).toBe('6.2');
      expect(res.fundamentals.priceToBook).toBe('1.45');
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Second call should hit in-memory CACHED without secondary network request
      const cachedRes = await service.getAssetFundamentals({ ticker: 'VALE3' });
      expect(cachedRes.source.status).toBe('CACHED');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('Gate V: Offline / Provider Failure with cached data returns STALE without breaking', async () => {
      let currentTime = 1000000;
      const now = () => currentTime;

      const cache = new InMemoryFundamentalsCache({
        ttlSeconds: 60, // 60s TTL
        staleGraceSeconds: 3600,
        now,
      });

      // Pre-populate cache
      cache.set('WEGE3', {
        ticker: 'WEGE3',
        fundamentals: {
          ticker: 'WEGE3',
          priceEarnings: '32.5',
          priceToBook: '8.1',
          dividendYield: '2.1',
          returnOnEquity: '26.0',
          marketCap: '180B',
        },
        source: {
          provider: 'BRAPI',
          status: 'FRESH',
          asOf: new Date(currentTime).toISOString(),
        },
      });

      // Advance time past TTL (70 seconds)
      currentTime += 70000;

      // Simulate provider network failure (e.g. offline, timeout, 500)
      mockFetch.mockRejectedValue(new Error('Network offline'));

      const service = new AssetFundamentalsService({
        cache,
        fetchFn: mockFetch,
        now,
      });

      const res = await service.getAssetFundamentals({ ticker: 'WEGE3' });

      expect(res.ticker).toBe('WEGE3');
      expect(res.source.status).toBe('STALE');
      expect(res.fundamentals.priceEarnings).toBe('32.5');
    });

    it('Gate I: Offline / Provider Failure with NO cache returns honest UNAVAILABLE (no crash)', async () => {
      mockFetch.mockRejectedValue(new Error('Network offline'));

      const service = new AssetFundamentalsService({
        fetchFn: mockFetch,
      });

      const res = await service.getAssetFundamentals({ ticker: 'UNKNOWN4' });

      expect(res.ticker).toBe('UNKNOWN4');
      expect(res.source.status).toBe('UNAVAILABLE');
      expect(res.fundamentals.priceEarnings).toBeNull();
      expect(res.fundamentals.priceToBook).toBeNull();
      expect(res.fundamentals.dividendYield).toBeNull();
      expect(res.fundamentals.returnOnEquity).toBeNull();
    });

    it('Gate O: Concurrency Deduplication - simultaneous calls for the same ticker coalesce into 1 fetch', async () => {
      let fetchResolve: any;
      const fetchPromise = new Promise((resolve) => {
        fetchResolve = resolve;
      });

      mockFetch.mockImplementation(() => fetchPromise);

      const service = new AssetFundamentalsService({
        fetchFn: mockFetch,
      });

      const p1 = service.getAssetFundamentals({ ticker: 'B3SA3' });
      const p2 = service.getAssetFundamentals({ ticker: 'B3SA3' });
      const p3 = service.getAssetFundamentals({ ticker: 'B3SA3' });

      // Resolve the single network call
      fetchResolve(
        new Response(
          JSON.stringify({
            results: [{ symbol: 'B3SA3', priceEarnings: 14.2, priceToBook: 3.1 }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const [r1, r2, r3] = await Promise.all([p1, p2, p3]);

      expect(r1.fundamentals.priceEarnings).toBe('14.2');
      expect(r2.fundamentals.priceEarnings).toBe('14.2');
      expect(r3.fundamentals.priceEarnings).toBe('14.2');
      expect(mockFetch).toHaveBeenCalledTimes(1); // Exactly 1 HTTP request executed
    });

    it('Gate P: Security - Token is never in URL and never leaks into response or error', async () => {
      let requestedUrl = '';
      let authHeader = '';

      mockFetch.mockImplementation(async (input: any, init: any) => {
        requestedUrl = String(input);
        authHeader = init?.headers?.['Authorization'] || '';
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      });

      const service = new AssetFundamentalsService({
        fetchFn: mockFetch,
        token: 'super-sensitive-secret-token-12345',
      });

      const res = await service.getAssetFundamentals({ ticker: 'PETR4' });

      // Token in header only
      expect(authHeader).toBe('Bearer super-sensitive-secret-token-12345');
      expect(requestedUrl).not.toContain('super-sensitive-secret-token-12345');
      expect(requestedUrl).not.toContain('token=');

      // Response contains no secrets
      const serialized = JSON.stringify(res);
      expect(serialized).not.toContain('super-sensitive-secret-token-12345');
      expect(serialized).not.toContain('Bearer');
    });
  });
});
