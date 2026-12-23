import { describe, expect, it, beforeEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  BrapiProviderAdapter,
  YahooProviderAdapter,
  ProviderCircuitBreaker,
  HttpRequestBudget,
  beginHttpBudget,
  endHttpBudget,
  parseRetryAfter,
  type MarketDataAssetRef,
} from '@atlas/market-data';
import { LocalDate, Asset } from '@atlas/domain';
import { PrismaMarketQuoteRepository } from '../../packages/database/src/repositories/market-quote.repository';
import { getTestPrismaClient, cleanDatabase } from '../database/setup';

const ref = (ticker: string, exchange = 'BVMF', currency: 'BRL' | 'USD' = 'BRL'): MarketDataAssetRef =>
  ({
    assetId: randomUUID() as never,
    ticker,
    exchange,
    currency,
    assetType: 'STOCK',
  }) as MarketDataAssetRef;

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

describe('APP-26H-R1-HV01 resilience primitives (synthetic)', () => {
  it('H13-H15 parseRetryAfter: seconds, HTTP-date, invalid/absent', () => {
    const now = Date.parse('2026-12-21T12:00:00Z');
    expect(parseRetryAfter('45', now)).toBe(45);
    expect(parseRetryAfter('0', now)).toBe(0);
    expect(parseRetryAfter(new Date(now + 90_000).toUTCString(), now)).toBe(90);
    expect(parseRetryAfter('garbage', now)).toBeNull();
    expect(parseRetryAfter('-5', now)).toBeNull();
    expect(parseRetryAfter(null, now)).toBeNull();
    expect(parseRetryAfter('', now)).toBeNull();
  });

  it('H17-H20 circuit breaker: opens at threshold, half-open probe, recovery', () => {
    let t = 1_000_000;
    const cb = new ProviderCircuitBreaker({ failureThreshold: 3, cooldownMs: 30_000, now: () => t });
    expect(cb.tryAcquire()).toBe(true);
    cb.recordRateLimited();
    expect(cb.getState()).toBe('CLOSED');
    cb.recordRateLimited();
    cb.recordRateLimited();
    expect(cb.getState()).toBe('OPEN');
    expect(cb.tryAcquire()).toBe(false); // H18: no dispatch while open
    t += 30_000;
    expect(cb.getState()).toBe('HALF_OPEN');
    expect(cb.tryAcquire()).toBe(true); // probe
    expect(cb.tryAcquire()).toBe(false); // single probe only
    cb.recordRateLimited();
    expect(cb.getState()).toBe('OPEN');
    t += 30_000;
    expect(cb.tryAcquire()).toBe(true);
    cb.recordSuccess();
    expect(cb.getState()).toBe('CLOSED');
  });

  it('H27-H34 HttpRequestBudget: reserve-before-dispatch accounting stays distinct', () => {
    const b = new HttpRequestBudget(3);
    expect(b.reserve()).toBe(true);
    b.recordDispatch();
    b.recordResponse(429);
    expect(b.reserve()).toBe(true);
    b.recordDispatch(true);
    b.recordResponse(200);
    expect(b.reserve()).toBe(true);
    expect(b.reserve()).toBe(false); // limit imposed at reservation time
    const snap = b.snapshot();
    expect(snap).toMatchObject({ limit: 3, reserved: 3, dispatchAttempts: 2, responsesReceived: 2, retries: 1, rateLimitedResponses: 1, remaining: 0 });
  });

  it('H03-H08 BRAPI batch partial: identity-matched results, duplicate refs deduped, wrong symbol rejected', async () => {
    let calls = 0;
    const fetchFn = async (url: string) => {
      calls++;
      const sym = decodeURIComponent(String(url).split('/quote/')[1]);
      if (sym === 'WRONG3') {
        return jsonResponse(200, { results: [{ symbol: 'OTHER3', currency: 'BRL', regularMarketPrice: 9.99 }] });
      }
      return jsonResponse(200, {
        results: [{ symbol: sym, currency: 'BRL', regularMarketPrice: 10.5, regularMarketTime: '2026-12-21T13:00:00Z' }],
      });
    };
    const adapter = new BrapiProviderAdapter({ token: 'test-token', fetchFn: fetchFn as never });
    const a = ref('PETR4');
    const b = ref('VALE3');
    const wrong = ref('WRONG3');
    const res = await adapter.getQuotes([b, a, wrong, a]); // out of order + duplicate ref
    expect(calls).toBe(3); // duplicate assetId never dispatched twice
    expect(res.quotes.map((q) => q.assetId).sort()).toEqual([a.assetId, b.assetId].sort());
    expect(res.unavailable).toHaveLength(1);
    expect(res.unavailable[0]!.code).toBe('MARKET_DATA.INVALID_RESPONSE');
  });

  it('H16-H18 BRAPI 429 with long Retry-After: no blind retry, breaker opens, later assets not dispatched', async () => {
    let calls = 0;
    const fetchFn = async () => {
      calls++;
      return jsonResponse(429, {}, { 'retry-after': '60' });
    };
    const breaker = new ProviderCircuitBreaker({ failureThreshold: 3, cooldownMs: 60_000 });
    const adapter = new BrapiProviderAdapter({ token: 't', fetchFn: fetchFn as never, circuitBreaker: breaker, maxRetryWaitMs: 5000 });
    const res = await adapter.getQuotes([ref('AAAA3'), ref('BBBB3'), ref('CCCC3'), ref('DDDD3'), ref('EEEE3')]);
    // Retry-After present -> breaker opens on first 429; remaining = CIRCUIT_OPEN without dispatch.
    expect(calls).toBe(1);
    expect(res.unavailable[0]!.code).toBe('MARKET_DATA.RATE_LIMITED');
    expect(res.unavailable[0]!.retryAfterSeconds).toBe(60);
    expect(res.unavailable.slice(1).every((u) => u.code === 'MARKET_DATA.CIRCUIT_OPEN')).toBe(true);
  });

  it('H29/H32 transport budget exhausted before dispatch (zero extra HTTP)', async () => {
    let calls = 0;
    const fetchFn = async (url: string) => {
      calls++;
      const sym = decodeURIComponent(String(url).split('/quote/')[1]);
      return jsonResponse(200, { results: [{ symbol: sym, currency: 'BRL', regularMarketPrice: 1.5 }] });
    };
    const adapter = new BrapiProviderAdapter({ token: 't', fetchFn: fetchFn as never });
    beginHttpBudget(2);
    try {
      const res = await adapter.getQuotes([ref('AAAA3'), ref('BBBB3'), ref('CCCC3')]);
    } finally {
      var snap = endHttpBudget();
    }
    expect(calls).toBe(2);
    expect(snap).toMatchObject({ limit: 2, dispatchAttempts: 2, responsesReceived: 2, retries: 0 });
  });

  it('H21 Yahoo independence + symbol validation (synthetic)', async () => {
    const fetchFn = async (url: string) => {
      const sym = decodeURIComponent(String(url).split('/chart/')[1].split('?')[0]);
      const metaSymbol = sym === 'BAD' ? 'OTHER' : sym;
      return jsonResponse(200, {
        chart: { result: [{ meta: { symbol: metaSymbol, currency: 'USD', regularMarketPrice: 10, regularMarketTime: 1766316000 } }] },
      });
    };
    const adapter = new YahooProviderAdapter({ fetchFn: fetchFn as never });
    const good = ref('XP', 'NASDAQ', 'USD');
    const bad = ref('BAD', 'NASDAQ', 'USD');
    const res = await adapter.getQuotes([good, bad]);
    expect(res.quotes.map((q) => q.assetId)).toEqual([good.assetId]);
    expect(res.unavailable[0]!.code).toBe('MARKET_DATA.INVALID_RESPONSE');
  });
});

describe('APP-26H-R1-HV01 historical as-of selection (test DB)', () => {
  let prisma: ReturnType<typeof getTestPrismaClient>;
  let repo: PrismaMarketQuoteRepository;

  beforeEach(async () => {
    prisma = getTestPrismaClient();
    repo = new PrismaMarketQuoteRepository(prisma);
    await cleanDatabase();
  });

  async function seedAsset(ticker: string): Promise<string> {
    const asset = Asset.create({ ticker, name: ticker, type: 'STOCK', currency: 'BRL', exchange: 'B3' });
    await prisma.asset.create({ data: { id: asset.id, ticker: asset.ticker, name: asset.name, type: asset.type, currency: asset.currency, exchange: asset.exchange } });
    return String(asset.id);
  }

  it('H41-H47/H49 latest-as-of excludes future rows and picks latest eligible <= reference (deterministic)', async () => {
    const assetId = await seedAsset('HV01T3');
    const up = (date: string, close: string) =>
      repo.upsertQuote({ assetId: assetId as never, tradingDate: LocalDate.from(date), currency: 'BRL', close, provider: 'BRAPI', providerSymbol: 'HV01T3' });
    await up('2026-12-17', '39.00');
    await up('2026-12-18', '40.69');
    await up('2026-12-21', '41.22');
    const asOf19 = await repo.findLatestAsOfByAssets([assetId], LocalDate.from('2026-12-19'));
    expect(asOf19.get(assetId)?.close).toBe('40.69');
    expect(asOf19.get(assetId)?.tradingDate.toString()).toBe('2026-12-18');
    const asOf21 = await repo.findLatestAsOfByAssets([assetId], LocalDate.from('2026-12-21'));
    expect(asOf21.get(assetId)?.close).toBe('41.22');
    const beforeAll = await repo.findLatestAsOfByAssets([assetId], LocalDate.from('2026-12-16'));
    expect(beforeAll.get(assetId)).toBeUndefined();
  });
});

describe('APP-26H-R1-R2 BRAPI batch transport (synthetic)', () => {
  it('P09-P13 batch chunks matched by symbol identity: reversed order, missing symbol, unexpected extra ignored', async () => {
    let calls = 0;
    const fetchFn = async (url: string) => {
      calls++;
      const syms = decodeURIComponent(String(url).split('/quote/')[1]).split(',');
      const prices: Record<string, number> = { AAAA3: 11, BBBB3: 22, CCCC3: 33 };
      const results = syms
        .filter((s) => prices[s] !== undefined)
        .map((s) => ({ symbol: s, currency: 'BRL', regularMarketPrice: prices[s], regularMarketTime: '2026-12-21T13:00:00Z' }))
        .reverse();
      results.push({ symbol: 'EXTRA3', currency: 'BRL', regularMarketPrice: 99 } as never);
      return jsonResponse(200, { results }, { 'ratelimit-remaining': '999', 'ratelimit-reset': '2027-01-01' });
    };
    const adapter = new BrapiProviderAdapter({ token: 't', fetchFn: fetchFn as never, batchSize: 2 });
    const a = ref('AAAA3'); const b = ref('BBBB3'); const c = ref('CCCC3'); const d = ref('DDDD3');
    const res = await adapter.getQuotes([a, b, c, d]);
    expect(calls).toBe(2); // 2 HTTP dispatches for 4 symbols
    expect(res.quotes.map((q) => q.assetId).sort()).toEqual([a.assetId, b.assetId, c.assetId].sort());
    expect(res.quotes.find((q) => q.assetId === a.assetId)?.price.amount).toBe('11');
    expect(res.unavailable).toHaveLength(1);
    expect(res.unavailable[0]!.assetId).toBe(d.assetId);
    expect(res.unavailable[0]!.code).toBe('MARKET_DATA.SYMBOL_NOT_FOUND');
    expect(res.quotaRemaining).toBe('999');
  });

  it('P14-P17/P20 batch 429 with Retry-After: whole chunk rate-limited once, breaker blocks next chunk without dispatch', async () => {
    let calls = 0;
    const fetchFn = async () => {
      calls++;
      return jsonResponse(429, {}, { 'retry-after': '60' });
    };
    const adapter = new BrapiProviderAdapter({ token: 't', fetchFn: fetchFn as never, batchSize: 2, maxRetryWaitMs: 5000 });
    const res = await adapter.getQuotes([ref('AAAA3'), ref('BBBB3'), ref('CCCC3'), ref('DDDD3')]);
    expect(calls).toBe(1);
    expect(res.unavailable.filter((u) => u.code === 'MARKET_DATA.RATE_LIMITED')).toHaveLength(2);
    expect(res.unavailable.filter((u) => u.code === 'MARKET_DATA.CIRCUIT_OPEN')).toHaveLength(2);
    expect(res.unavailable[0]!.retryAfterSeconds).toBe(60);
  });
});
