import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type {
  LatestRadarChangeDto,
  OpportunityRadarItemDto,
  OpportunityRadarResponseDto,
} from '../../apps/atlas-app/src/features/portfolio/types';
import {
  allScreenerItems,
  applyScreenerPreset,
  buildSectorByAssetId,
  buildSectorEligibleCounts,
  DEFAULT_SCREENER_STATE,
  filterScreenerItems,
  getActivePresetIds,
  isPresetActive,
  isScreenerActive,
  parseScreenerState,
  screenerStateToParams,
  sortScreenerItems,
  type ScreenerContext,
  type ScreenerItem,
  type ScreenerState,
} from '../../apps/atlas-app/src/features/assets/screener-model';
import { computeLatestMarketScoreChange } from '../../apps/api/src/application/portfolios/opportunity-radar/latest-radar-change';

/**
 * APP-24B-R3 — advanced screeners are pure projections.
 * No provider, no DB, no financial mutation.
 */

function item(
  overrides: Partial<OpportunityRadarItemDto> & {
    sector?: string | null;
    source?: string;
  } = {},
): ScreenerItem {
  const ticker = overrides.ticker ?? 'TEST3';
  return {
    ticker,
    name: overrides.name ?? `Company ${ticker}`,
    assetId: overrides.assetId ?? `asset-${ticker}`,
    assetType: 'STOCK',
    currentPrice: '10.00',
    dailyChangePercent: 0,
    portfolioWeight: 0,
    portfolioQuantity: '0',
    marketValue: '0',
    score: 50,
    marketScore: 50,
    confidence: 'MEDIUM',
    components: {
      portfolioFit: 50,
      valuation: null,
      momentum: 50,
      priceOpportunity: 50,
      news: null,
      outlook: null,
    },
    positives: [],
    risks: [],
    news: [],
    dataFreshness: 'FRESH',
    updatedAt: '2026-11-30T12:00:00.000Z',
    ...overrides,
  };
}

function external(
  ticker: string,
  sector: string | null,
  overrides: Partial<OpportunityRadarItemDto> = {},
): ScreenerItem {
  return item({
    ticker,
    assetId: `asset-${ticker}`,
    source: 'EXTERNAL',
    sector,
    marketScore: 60,
    ...overrides,
  });
}

function change(overrides: Partial<LatestRadarChangeDto> = {}): LatestRadarChangeDto {
  return {
    deltaPoints: null,
    direction: null,
    hasComparableHistory: false,
    reason: 'INSUFFICIENT_HISTORY',
    latestAnalyzedAt: null,
    previousAnalyzedAt: null,
    modelVersion: null,
    ...overrides,
  };
}

function context(overrides: Partial<ScreenerContext> = {}): ScreenerContext {
  return {
    ownedAssetIds: new Set(),
    watchedAssetIds: new Set(),
    sectorByAssetId: new Map(),
    sectorEligibleCounts: new Map(),
    latestChanges: {},
    ...overrides,
  };
}

function state(overrides: Partial<ScreenerState> = {}): ScreenerState {
  return { ...DEFAULT_SCREENER_STATE, ...overrides };
}

describe('APP-24B-R3 advanced screeners', () => {
  it('sorts the mixed universe by marketScore, never by the owned composed score', () => {
    const owned = item({
      ticker: 'OWN3',
      assetId: 'asset-OWN3',
      marketScore: 30,
      score: 99,
      components: {
        portfolioFit: 100,
        valuation: null,
        momentum: 10,
        priceOpportunity: 10,
        news: null,
        outlook: null,
      },
    });
    const ext = external('EXT3', 'Finance', {
      marketScore: 70,
      score: 70,
      components: {
        portfolioFit: 0,
        valuation: null,
        momentum: 90,
        priceOpportunity: 90,
        news: null,
        outlook: null,
      },
    });
    const ctx = context({
      ownedAssetIds: new Set([owned.assetId]),
      sectorEligibleCounts: new Map([['Finance', 2]]),
    });
    const sorted = sortScreenerItems([owned, ext], 'MARKET_SCORE_DESC', ctx);
    expect(sorted.map((entry) => entry.ticker)).toEqual(['EXT3', 'OWN3']);

    // portfolioFit and the composed owned score cannot change the global order.
    const changedContext = {
      ...owned,
      score: 100,
      components: { ...owned.components, portfolioFit: 100 },
    };
    const sortedAgain = sortScreenerItems([changedContext, ext], 'MARKET_SCORE_DESC', ctx);
    expect(sortedAgain.map((entry) => entry.ticker)).toEqual(['EXT3', 'OWN3']);
  });

  it('filters external, owned, watchlist, sector, confidence and minimum score', () => {
    const owned = item({
      ticker: 'OWN3',
      assetId: 'asset-OWN3',
      marketScore: 40,
      confidence: 'HIGH',
    });
    const watched = external('WATCH3', 'Utilities', { marketScore: 80 });
    const finance = external('FIN3', 'Finance', { marketScore: 70 });
    const low = external('LOW3', 'Finance', { marketScore: 20, confidence: 'LOW' });
    const items = [owned, watched, finance, low];
    const ctx = context({
      ownedAssetIds: new Set([owned.assetId]),
      watchedAssetIds: new Set([watched.assetId]),
      sectorEligibleCounts: new Map([
        ['Finance', 2],
        ['Utilities', 2],
      ]),
    });

    expect(
      filterScreenerItems(items, state({ scope: 'UNOWNED' }), ctx).map((entry) => entry.ticker),
    ).toEqual(['WATCH3', 'FIN3', 'LOW3']);
    expect(
      filterScreenerItems(items, state({ scope: 'OWNED' }), ctx).map((entry) => entry.ticker),
    ).toEqual(['OWN3']);
    expect(
      filterScreenerItems(items, state({ scope: 'WATCHING' }), ctx).map((entry) => entry.ticker),
    ).toEqual(['WATCH3']);
    expect(
      filterScreenerItems(items, state({ sector: 'Finance' }), ctx).map((entry) => entry.ticker),
    ).toEqual(['FIN3', 'LOW3']);
    expect(
      filterScreenerItems(items, state({ confidence: 'LOW' }), ctx).map((entry) => entry.ticker),
    ).toEqual(['LOW3']);
    expect(
      filterScreenerItems(items, state({ minMarketScore: 70 }), ctx).map((entry) => entry.ticker),
    ).toEqual(['WATCH3', 'FIN3']);
    expect(filterScreenerItems(items, state({ hasPeers: 'WITH' }), ctx).length).toBe(3);
  });

  it('filters and sorts by recent market-score change with nulls last', () => {
    const up = external('UP3', 'Finance');
    const down = external('DOWN3', 'Finance');
    const unknown = external('UNK3', 'Finance');
    const items = [up, down, unknown];
    const ctx = context({
      latestChanges: {
        [up.assetId]: change({
          deltaPoints: 6.9,
          direction: 'UP',
          hasComparableHistory: true,
          reason: null,
        }),
        [down.assetId]: change({
          deltaPoints: -17.1,
          direction: 'DOWN',
          hasComparableHistory: true,
          reason: null,
        }),
      },
    });

    expect(
      filterScreenerItems(items, state({ recentChange: 'WITH_HISTORY' }), ctx).map(
        (entry) => entry.ticker,
      ),
    ).toEqual(['UP3', 'DOWN3']);
    expect(
      filterScreenerItems(items, state({ recentChange: 'UP' }), ctx).map((entry) => entry.ticker),
    ).toEqual(['UP3']);
    expect(
      filterScreenerItems(items, state({ recentChange: 'DOWN' }), ctx).map((entry) => entry.ticker),
    ).toEqual(['DOWN3']);
    expect(
      filterScreenerItems(items, state({ recentChange: 'INSUFFICIENT' }), ctx).map(
        (entry) => entry.ticker,
      ),
    ).toEqual(['UNK3']);
    expect(
      sortScreenerItems(items, 'RECENT_CHANGE_DESC', ctx).map((entry) => entry.ticker),
    ).toEqual(['UP3', 'DOWN3', 'UNK3']);
  });

  it('does not produce a delta across incompatible model versions', () => {
    const latest = {
      analyzedAt: '2026-11-30T12:00:00.000Z',
      score: '60.00',
      marketScore: '60.00',
      modelVersion: 'v2',
    } as never;
    const previous = {
      analyzedAt: '2026-11-29T12:00:00.000Z',
      score: '55.00',
      marketScore: '55.00',
      modelVersion: 'v1',
    } as never;
    const result = computeLatestMarketScoreChange(latest, previous);
    expect(result.deltaPoints).toBeNull();
    expect(result.hasComparableHistory).toBe(false);
    expect(result.reason).toBe('MODEL_VERSION_MISMATCH');

    const insufficient = computeLatestMarketScoreChange(latest, null);
    expect(insufficient.reason).toBe('INSUFFICIENT_HISTORY');
  });

  it('treats null marketScore/momentum as nulls last without throwing', () => {
    const noScore = item({ ticker: 'NULL3', marketScore: null });
    const noMomentum = external('NOMO3', 'Finance', {
      components: {
        portfolioFit: 0,
        valuation: null,
        momentum: null,
        priceOpportunity: null,
        news: null,
        outlook: null,
      },
    });
    const scored = external('GOOD3', 'Finance', { marketScore: 80 });
    const ctx = context();
    expect(() =>
      sortScreenerItems([noScore, noMomentum, scored], 'MARKET_SCORE_DESC', ctx),
    ).not.toThrow();
    expect(
      sortScreenerItems([noScore, noMomentum, scored], 'MARKET_SCORE_DESC', ctx).map(
        (entry) => entry.ticker,
      ),
    ).toEqual(['GOOD3', 'NOMO3', 'NULL3']);
    expect(
      sortScreenerItems([noScore, noMomentum, scored], 'MOMENTUM_DESC', ctx).map(
        (entry) => entry.ticker,
      )[0],
    ).toBe('GOOD3');
  });

  it('round-trips every filter through the URL and resets to the default', () => {
    const full = state({
      query: 'PETR',
      scope: 'UNOWNED',
      sort: 'MOMENTUM_DESC',
      sector: 'Finance',
      confidence: 'HIGH',
      minMarketScore: 70,
      highlightOnly: true,
      freshness: 'FRESH',
      recentChange: 'UP',
      hasPeers: 'WITH',
    });
    const params = screenerStateToParams(full);
    expect(parseScreenerState(params)).toEqual(full);
    expect(parseScreenerState(screenerStateToParams(DEFAULT_SCREENER_STATE))).toEqual(
      DEFAULT_SCREENER_STATE,
    );
    expect(screenerStateToParams(DEFAULT_SCREENER_STATE).toString()).toBe('');
    expect(isScreenerActive(DEFAULT_SCREENER_STATE)).toBe(false);
    expect(isScreenerActive(full)).toBe(true);
  });

  it('composes presets only from existing filters/sorts', () => {
    const externalPreset = applyScreenerPreset('EXTERNAL');
    expect(externalPreset.scope).toBe('UNOWNED');
    expect(externalPreset.sort).toBe('MARKET_SCORE_DESC');
    expect(isPresetActive('EXTERNAL', externalPreset)).toBe(true);
    expect(isPresetActive('TOP_SCORE', externalPreset)).toBe(true);
    expect(isPresetActive('MOMENTUM', externalPreset)).toBe(false);
    expect(getActivePresetIds(externalPreset)).toEqual(['TOP_SCORE', 'EXTERNAL']);

    const recentPreset = applyScreenerPreset('RECENT_CHANGE');
    expect(recentPreset.sort).toBe('RECENT_CHANGE_DESC');
    expect(recentPreset.recentChange).toBe('WITH_HISTORY');
    expect(isPresetActive('RECENT_CHANGE', recentPreset)).toBe(true);
    expect(isPresetActive('TOP_SCORE', recentPreset)).toBe(false);
    expect(isPresetActive('MOMENTUM', recentPreset)).toBe(false);
    expect(getActivePresetIds(recentPreset)).toEqual(['RECENT_CHANGE']);
  });

  it('builds the screener universe from every eligible external item plus owned items', () => {
    const owned = item({ ticker: 'OWN3', assetId: 'asset-OWN3' });
    const extTop = external('EXT3', 'Finance');
    const extExtra = external('EXT4', 'Utilities');
    const radar = {
      items: [owned],
      allEvaluatedItems: [owned],
      externalItems: [extTop],
      externalUniverse: [extTop, extExtra],
      latestChanges: {},
    } as unknown as OpportunityRadarResponseDto;
    const universe = allScreenerItems(radar);
    expect(universe.map((entry) => entry.ticker)).toEqual(['OWN3', 'EXT3', 'EXT4']);
  });

  it('derives real sector options and peer counts from the catalog read model', () => {
    const rows = [
      { assetId: 'a', sector: 'Finance', coverageState: 'SUFFICIENT_FOR_RADAR' },
      { assetId: 'b', sector: 'Finance', coverageState: 'SUFFICIENT_FOR_RADAR' },
      { assetId: 'c', sector: 'Utilities', coverageState: 'SUFFICIENT_FOR_RADAR' },
      { assetId: 'd', sector: 'Utilities', coverageState: 'NONE' },
      { assetId: 'e', sector: null, coverageState: 'NONE' },
    ];
    expect([...buildSectorEligibleCounts(rows).entries()]).toEqual([
      ['Finance', 2],
      ['Utilities', 1],
    ]);
    expect(buildSectorByAssetId(rows).get('a')).toBe('Finance');
    expect(buildSectorByAssetId(rows).get('e')).toBeNull();
  });

  it('never calls the provider from filtering or sorting', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    try {
      const items = [external('EXT3', 'Finance')];
      const ctx = context();
      filterScreenerItems(items, state({ scope: 'UNOWNED', sector: 'Finance' }), ctx);
      sortScreenerItems(items, 'MARKET_SCORE_DESC', ctx);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('has no network, provider or financial write imports in the pure screener module', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '../../apps/atlas-app/src/features/assets/screener-model.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/apiClient|fetch\(|transactionRepo|positionRepo|market-ingestion/);
  });
});
