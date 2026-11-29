import { describe, it, expect, vi } from 'vitest';
import type {
  IMarketInstrumentRepository,
  IngestionRunInput,
  IngestionRunRow,
  MarketCatalogSummary,
  MarketInstrumentRow,
  MarketSectorCoverage,
  UpsertInstrumentInput,
} from '@atlas/database';
import {
  MARKET_MAX_PROVIDER_CALLS,
  coverageFor,
  normalizeTicker,
  runMarketIngestion,
  selectCandidates,
  type Candidate,
  type CandidateMeta,
} from '../../apps/api/src/application/market-catalog/ingest-market-catalog';

/**
 * APP-24C-R2 — external coverage expansion.
 *
 * Pure candidate-policy tests plus a deterministic in-memory run loop. No
 * provider, no real database, no financial surfaces.
 */

const TODAY = '2026-11-29';
const NOW = new Date('2026-11-29T12:00:00.000Z');

function candidate(ticker: string, sector: string | null = 'Finance'): Candidate {
  return { ticker, name: ticker, sector, subsector: null };
}

function meta(overrides: Partial<CandidateMeta> = {}): CandidateMeta {
  return {
    coverageState: 'NONE',
    lastQuoteDate: null,
    attemptCount: 0,
    lastAttemptAt: null,
    lastFailureReason: null,
    sector: 'Finance',
    ...overrides,
  };
}

function selection(
  candidates: Candidate[],
  metas: Record<string, CandidateMeta>,
  watchlist?: string[],
) {
  return selectCandidates(candidates, new Map(Object.entries(metas)), {
    today: TODAY,
    now: NOW,
    watchlist: watchlist ? new Set(watchlist) : undefined,
    slots: 5,
  });
}

class MemoryRepository implements IMarketInstrumentRepository {
  readonly rows = new Map<string, MarketInstrumentRow & { historyDays: number }>();
  readonly quotes = new Map<string, number>();
  readonly runs: IngestionRunRow[] = [];

  async findByTickers(tickers: readonly string[]): Promise<Map<string, MarketInstrumentRow>> {
    const result = new Map<string, MarketInstrumentRow>();
    for (const ticker of tickers) {
      const row = this.rows.get(normalizeTicker(ticker));
      if (row) result.set(row.ticker, row);
    }
    return result;
  }

  async getCapability(): Promise<{ batchQuoteSupported: boolean; lastValidatedAt: string } | null> {
    return { batchQuoteSupported: false, lastValidatedAt: NOW.toISOString() };
  }

  async setCapability(): Promise<void> {
    // no-op: capability stays SINGLE_ONLY for this suite
  }

  async sectorCoverage(): Promise<MarketSectorCoverage[]> {
    const map = new Map<string, MarketSectorCoverage>();
    for (const row of this.rows.values()) {
      if (!row.sector) continue;
      const entry = map.get(row.sector) ?? { sector: row.sector, total: 0, eligible: 0 };
      entry.total += 1;
      if (row.coverageState === 'SUFFICIENT_FOR_RADAR') entry.eligible += 1;
      map.set(row.sector, entry);
    }
    return [...map.values()].sort((a, b) => a.sector.localeCompare(b.sector));
  }

  async upsertInstrument(
    input: UpsertInstrumentInput,
  ): Promise<{ assetId: string; inserted: boolean }> {
    const ticker = normalizeTicker(input.ticker);
    const existing = this.rows.get(ticker);
    const row: MarketInstrumentRow & { historyDays: number } = {
      assetId: existing?.assetId ?? `asset-${ticker}`,
      ticker,
      name: input.name,
      exchange: input.exchange,
      assetType: input.assetType,
      currency: input.currency,
      sector: input.sector ?? existing?.sector ?? null,
      subsector: input.subsector ?? existing?.subsector ?? null,
      status: input.status,
      coverageState: input.coverageState,
      historyDays: input.historyDays,
      lastQuoteDate: input.lastQuoteDate,
      source: input.source,
      sourceVersion: input.sourceVersion,
      firstSeenAt: existing?.firstSeenAt ?? input.seenAt.toISOString(),
      lastSeenAt: input.seenAt.toISOString(),
      lastAttemptAt: existing?.lastAttemptAt ?? null,
      lastSuccessAt: existing?.lastSuccessAt ?? null,
      lastFailureReason: existing?.lastFailureReason ?? null,
      attemptCount: existing?.attemptCount ?? 0,
      latestQuote: null,
    };
    this.rows.set(ticker, row);
    return { assetId: row.assetId, inserted: !existing };
  }

  async recordQuotes(
    rows: ReadonlyArray<{
      assetId: string;
      tradingDate: string;
      close: string;
      provider: string;
      providerSymbol: string;
    }>,
  ): Promise<number> {
    for (const row of rows) this.quotes.set(row.providerSymbol, Number(row.close));
    return rows.length;
  }

  async markAttempt(input: {
    ticker: string;
    attemptedAt: Date;
    success: boolean;
    reason: string | null;
  }): Promise<void> {
    const row = this.rows.get(normalizeTicker(input.ticker));
    if (!row) return;
    row.attemptCount += 1;
    row.lastAttemptAt = input.attemptedAt.toISOString();
    if (input.success) {
      row.lastSuccessAt = input.attemptedAt.toISOString();
      row.lastFailureReason = null;
    } else {
      row.lastFailureReason = input.reason;
    }
  }

  async appendRun(input: IngestionRunInput): Promise<IngestionRunRow> {
    const row: IngestionRunRow = {
      id: `run-${this.runs.length + 1}`,
      source: input.source,
      mode: input.mode,
      requestedLimit: input.requestedLimit,
      discovered: input.discovered,
      requested: input.requested,
      insertedAssets: input.insertedAssets,
      updatedAssets: input.updatedAssets,
      quotesWritten: input.quotesWritten,
      skipped: input.skipped,
      failed: input.failed,
      providerCalls: input.providerCalls,
      durationMs: input.durationMs,
      startedAt: input.startedAt.toISOString(),
      completedAt: input.completedAt.toISOString(),
      errorSummary: input.errorSummary,
    };
    this.runs.push(row);
    return row;
  }

  async latestRun(): Promise<IngestionRunRow | null> {
    return this.runs.at(-1) ?? null;
  }

  async summary(): Promise<MarketCatalogSummary> {
    const sectors = await this.sectorCoverage();
    return {
      cataloged: this.rows.size,
      withQuote: [...this.rows.values()].filter((row) => row.lastQuoteDate).length,
      eligibleForRadar: [...this.rows.values()].filter(
        (row) => row.coverageState === 'SUFFICIENT_FOR_RADAR',
      ).length,
      byAssetType: { STOCK: this.rows.size },
      sectorCoveragePercent: 100,
      sectorsTotal: sectors.length,
      sectorsWithPeers: sectors.filter((sector) => sector.eligible >= 2).length,
      pending: 0,
      retryable: 0,
      neverAttempted: 0,
      terminal: 0,
      lastRun: await this.latestRun(),
    };
  }

  async list(): Promise<MarketInstrumentRow[]> {
    return [...this.rows.values()];
  }

  async findByAssetId(): Promise<MarketInstrumentRow | null> {
    return null;
  }
}

function history(today = TODAY): Array<{ date: number; close: number }> {
  const end = Date.parse(`${today}T00:00:00.000Z`);
  return Array.from({ length: 61 }, (_, index) => ({
    date: Math.floor((end - (60 - index) * 86_400_000) / 1000),
    close: 10 + index * 0.01,
  }));
}

function fakeList(tickers: string[], sectors: Record<string, string> = {}) {
  return {
    stocks: tickers.map((ticker) => ({
      stock: ticker,
      name: ticker,
      type: 'stock',
      subType: 'stock',
      sector: sectors[ticker] ?? 'Finance',
    })),
  };
}

function fakeFetch(tickers: string[], sectors?: Record<string, string>) {
  return vi.fn(async (url: string) => {
    if (url.includes('/quote/list')) {
      return new Response(JSON.stringify(fakeList(tickers, sectors)), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    const symbol = decodeURIComponent(url.split('/quote/')[1]!.split('?')[0]!);
    return new Response(
      JSON.stringify({
        results: [
          {
            symbol,
            regularMarketPrice: 12,
            historicalDataPrice: history(),
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as unknown as typeof fetch;
}

describe('APP-24C-R2 candidate policy', () => {
  it('prioritizes a watchlisted unquoted external over a never-tried external', () => {
    const result = selection(
      [candidate('AAAA3'), candidate('BBBB3')],
      {
        AAAA3: meta({ coverageState: 'PARTIAL', attemptCount: 1 }),
        // BBBB3 never attempted
      },
      ['AAAA3'],
    );
    expect(result.selected[0]!.ticker).toBe('AAAA3');

    const withoutWatchlist = selection([candidate('AAAA3'), candidate('BBBB3')], {
      AAAA3: meta({ coverageState: 'PARTIAL', attemptCount: 1 }),
    });
    expect(withoutWatchlist.selected[0]!.ticker).toBe('BBBB3');
  });

  it('prioritizes a sector with one eligible peer over an already-covered sector', () => {
    const result = selection(
      [
        candidate('PEER1', 'Finance'),
        candidate('GAP3', 'Finance'),
        candidate('COVER3', 'Utilities'),
        candidate('UTIL1', 'Utilities'),
        candidate('UTIL2', 'Utilities'),
        candidate('UTIL3', 'Utilities'),
      ],
      {
        PEER1: meta({
          coverageState: 'SUFFICIENT_FOR_RADAR',
          lastQuoteDate: TODAY,
          attemptCount: 1,
        }),
        UTIL1: meta({
          coverageState: 'SUFFICIENT_FOR_RADAR',
          lastQuoteDate: TODAY,
          attemptCount: 1,
        }),
        UTIL2: meta({
          coverageState: 'SUFFICIENT_FOR_RADAR',
          lastQuoteDate: TODAY,
          attemptCount: 1,
        }),
        UTIL3: meta({
          coverageState: 'SUFFICIENT_FOR_RADAR',
          lastQuoteDate: TODAY,
          attemptCount: 1,
        }),
      },
    );
    const order = result.selected.map((item) => item.ticker);
    expect(order.indexOf('GAP3')).toBeLessThan(order.indexOf('COVER3'));
  });

  it('skips a fresh sufficiently-covered asset without any provider call', () => {
    const result = selection([candidate('FRESH3')], {
      FRESH3: meta({
        coverageState: 'SUFFICIENT_FOR_RADAR',
        lastQuoteDate: TODAY,
        attemptCount: 1,
      }),
    });
    expect(result.selected).toHaveLength(0);
    expect(result.skippedFresh.map((item) => item.ticker)).toEqual(['FRESH3']);
  });

  it('defers a retryable failure until the cooldown elapses', () => {
    const candidateMeta = meta({
      coverageState: 'PARTIAL',
      attemptCount: 1,
      lastFailureReason: 'PROVIDER_RATE_LIMITED',
      lastAttemptAt: new Date(NOW.getTime() - 60_000).toISOString(),
    });
    const before = selection([candidate('RATE3')], { RATE3: candidateMeta });
    expect(before.selected).toHaveLength(0);
    expect(before.skippedCooldown.map((item) => item.ticker)).toEqual(['RATE3']);

    const after = selectCandidates([candidate('RATE3')], new Map([['RATE3', candidateMeta]]), {
      today: TODAY,
      now: new Date(NOW.getTime() + 11 * 60_000),
      slots: 5,
    });
    expect(after.selected.map((item) => item.ticker)).toEqual(['RATE3']);
  });

  it('never requeues a terminal symbol', () => {
    const result = selection([candidate('DEAD3')], {
      DEAD3: meta({
        coverageState: 'NONE',
        attemptCount: 1,
        lastFailureReason: 'SYMBOL_NOT_RETURNED',
      }),
    });
    expect(result.selected).toHaveLength(0);
    expect(result.skippedTerminal.map((item) => item.ticker)).toEqual(['DEAD3']);
  });

  it('is deterministic for the same data regardless of input order', () => {
    const candidates = ['ZZZ3', 'AAA3', 'MMM3', 'BBB3'].map((ticker) => candidate(ticker));
    const metas = {
      AAA3: meta({ coverageState: 'PARTIAL', attemptCount: 1 }),
      BBB3: meta({ coverageState: 'PARTIAL', attemptCount: 1 }),
    };
    const first = selection(candidates, metas).selected.map((item) => item.ticker);
    const second = selection([...candidates].reverse(), metas).selected.map((item) => item.ticker);
    expect(second).toEqual(first);
  });
});

describe('APP-24C-R2 progressive bounded runs', () => {
  it('advances to different candidates across runs, respects the call budget and idempotent freshness', async () => {
    const tickers = ['AAA3', 'BBB3', 'CCC3', 'DDD3', 'EEE3', 'FFF3', 'GGG3', 'HHH3'];
    const repo = new MemoryRepository();
    const fetchImpl = fakeFetch(tickers, {
      AAA3: 'Finance',
      BBB3: 'Utilities',
      CCC3: 'Retail Trade',
      DDD3: 'Consumer Durables',
      EEE3: 'Energy Minerals',
      FFF3: 'Finance',
      GGG3: 'Finance',
      HHH3: 'Finance',
    });

    const runOne = await runMarketIngestion(
      { repository: repo, fetchImpl, token: 'test-token', now: NOW },
      { limit: 50 },
    );
    expect(runOne.providerCalls).toBeLessThanOrEqual(MARKET_MAX_PROVIDER_CALLS);
    expect(runOne.attempted).toBe(5);
    expect(runOne.insertedAssets).toBe(5);
    expect(runOne.newEligible).toBe(5);
    expect(runOne.callsRemaining).toBe(0);
    const firstBatch = runOne.outcomes
      .filter((outcome) => outcome.status !== 'SKIPPED')
      .map((outcome) => outcome.symbol);

    const runTwo = await runMarketIngestion(
      { repository: repo, fetchImpl, token: 'test-token', now: NOW },
      { limit: 50 },
    );
    expect(runTwo.providerCalls).toBeLessThanOrEqual(MARKET_MAX_PROVIDER_CALLS);
    expect(runTwo.attempted).toBe(3);
    expect(runTwo.insertedAssets).toBe(3);
    expect(runTwo.skippedFresh).toBe(5);
    const secondBatch = runTwo.outcomes
      .filter((outcome) => outcome.status !== 'SKIPPED')
      .map((outcome) => outcome.symbol);
    expect(secondBatch.some((ticker) => firstBatch.includes(ticker))).toBe(false);

    const runThree = await runMarketIngestion(
      { repository: repo, fetchImpl, token: 'test-token', now: NOW },
      { limit: 50 },
    );
    expect(runThree.providerCalls).toBe(1);
    expect(runThree.attempted).toBe(0);
    expect(runThree.skippedFresh).toBe(8);
    expect(repo.rows.size).toBe(8);
    expect(repo.runs).toHaveLength(3);
  });

  it('marks the remaining candidates as budget-exhausted instead of silently dropping them', async () => {
    const tickers = ['AAA3', 'BBB3', 'CCC3', 'DDD3', 'EEE3', 'FFF3', 'GGG3'];
    const repo = new MemoryRepository();
    const fetchImpl = fakeFetch(tickers);
    const result = await runMarketIngestion(
      { repository: repo, fetchImpl, token: 'test-token', now: NOW },
      { limit: 7 },
    );
    expect(result.outcomes.filter((outcome) => outcome.reason === 'BUDGET_EXHAUSTED')).toHaveLength(
      2,
    );
    expect(result.callsUsed + result.callsRemaining).toBe(MARKET_MAX_PROVIDER_CALLS);
  });

  it('classifies coverage exactly as the contract requires', () => {
    expect(coverageFor({ historyDays: 60, lastQuoteDate: TODAY, today: TODAY })).toBe(
      'SUFFICIENT_FOR_RADAR',
    );
    expect(coverageFor({ historyDays: 59, lastQuoteDate: TODAY, today: TODAY })).toBe('PARTIAL');
    expect(coverageFor({ historyDays: 0, lastQuoteDate: TODAY, today: TODAY })).toBe('NONE');
  });
});
