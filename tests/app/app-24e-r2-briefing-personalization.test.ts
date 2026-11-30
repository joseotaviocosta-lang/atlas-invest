import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type {
  OpportunityRadarItemDto,
  PortfolioNewsEventDto,
} from '../../apps/atlas-app/src/features/portfolio/types';
import {
  limitBriefingItems,
  mergeBriefingChanges,
  resolveBriefingPersonalization,
} from '../../apps/atlas-app/src/features/briefing/briefing-personalization';
import {
  newsPriority,
  selectBriefingNews,
  selectExternalDiscoveries,
  selectHighlights,
  type BriefingContext,
} from '../../apps/atlas-app/src/features/briefing/briefing-model';
import {
  DEFAULT_BRIEFING_PREFERENCES,
  type BriefingPreferencesDto,
} from '../../apps/atlas-app/src/features/briefing/types';

/**
 * APP-24E-R2 — briefing personalization is a pure presentation projection.
 * It never mutates facts, scores, signals or financial data.
 */

function item(
  ticker: string,
  marketScore: number,
  overrides: Partial<OpportunityRadarItemDto> & { source?: string; sector?: string } = {},
): OpportunityRadarItemDto {
  return {
    ticker,
    name: `Company ${ticker}`,
    assetId: `asset-${ticker}`,
    assetType: 'STOCK',
    currentPrice: '10.00',
    dailyChangePercent: 0,
    portfolioWeight: 0,
    portfolioQuantity: '0',
    marketValue: '0',
    score: 50,
    marketScore,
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

function external(ticker: string, marketScore: number): OpportunityRadarItemDto {
  return item(ticker, marketScore, {
    source: 'EXTERNAL',
    sector: 'Finance',
    confidence: 'HIGH',
  });
}

function news(
  canonicalEventId: string,
  ticker: string,
  publishedAt = new Date().toISOString(),
): PortfolioNewsEventDto {
  return {
    id: canonicalEventId,
    canonicalEventId,
    headline: `${ticker} notícia`,
    summary: 'Resumo',
    publishedAt,
    importance: 3,
    sentiment: 'POSITIVE',
    sentimentScore: 1,
    sentimentMethod: 'lexicon',
    eventType: 'NEWS',
    assets: [ticker],
    primaryTickers: [ticker],
    secondaryTickers: [],
    sources: [{ name: 'Test', url: 'https://example.com' }],
    provider: 'test',
    sourceType: 'NEWS',
    official: false,
    freshness: 'RECENT',
    decayWeight: 1,
  };
}

function prefs(overrides: Partial<BriefingPreferencesDto> = {}): BriefingPreferencesDto {
  return { ...DEFAULT_BRIEFING_PREFERENCES, ...overrides };
}

function context(): BriefingContext {
  return {
    ownedTickers: new Set(['OWN3']),
    watchTickers: new Set(['WATCH3']),
    radarTickers: new Set(['OWN3', 'WATCH3', 'EXT3']),
    now: new Date(),
  };
}

describe('APP-24E-R2 briefing personalization', () => {
  it('preserves the exact Today baseline without preferences', () => {
    const resolved = resolveBriefingPersonalization();
    expect(resolved.limits).toEqual({
      changes: 5,
      highlights: 5,
      external: 3,
      news: 7,
      watching: Number.MAX_SAFE_INTEGER,
    });
    expect(resolved.sectionOrder).toEqual(['highlights', 'external', 'news', 'watching']);
    expect(resolved.show).toEqual({
      changes: true,
      highlights: true,
      external: true,
      news: true,
      watching: true,
      quality: true,
    });
    expect(resolved.ownedFirst).toBe(false);
    expect(resolved.discoveryFirst).toBe(false);
  });

  it('maps compact and detailed densities to bounded limits', () => {
    expect(resolveBriefingPersonalization(prefs({ density: 'COMPACT' })).limits).toEqual({
      changes: 3,
      highlights: 3,
      external: 2,
      news: 4,
      watching: 3,
    });
    expect(resolveBriefingPersonalization(prefs({ density: 'DETAILED' })).limits).toEqual({
      changes: 8,
      highlights: 8,
      external: 5,
      news: 10,
      watching: 10,
    });
  });

  it('orders sections by focus and keeps required sections visible', () => {
    expect(resolveBriefingPersonalization(prefs({ focus: 'OWNED' })).sectionOrder).toEqual([
      'highlights',
      'news',
      'watching',
      'external',
    ]);
    expect(resolveBriefingPersonalization(prefs({ focus: 'DISCOVERY' })).sectionOrder).toEqual([
      'external',
      'highlights',
      'watching',
      'news',
    ]);
    const hidden = resolveBriefingPersonalization(
      prefs({
        showExternalDiscoveries: false,
        showImportantNews: false,
        showWatching: false,
      }),
    );
    expect(hidden.sectionOrder).toEqual(['highlights']);
    expect(hidden.show.changes).toBe(true);
    expect(hidden.show.highlights).toBe(true);
    expect(hidden.show.quality).toBe(true);
  });

  it('applies limits without mutating the source arrays', () => {
    const source = [1, 2, 3, 4, 5];
    expect(limitBriefingItems(source, 3)).toEqual([1, 2, 3]);
    expect(source).toEqual([1, 2, 3, 4, 5]);
    expect(limitBriefingItems(source, Number.MAX_SAFE_INTEGER)).toEqual(source);
  });

  it('merges attention and editorial changes with dedup and limit', () => {
    const merged = mergeBriefingChanges(
      [
        { id: 'signal-1', label: 'Signal' },
        { id: 'duplicate', label: 'Attention duplicate' },
      ],
      [
        { id: 'duplicate', label: 'Editorial duplicate' },
        { id: 'news-owned', label: 'News' },
      ],
      2,
    );
    expect(merged).toEqual([
      { id: 'signal-1', label: 'Signal' },
      { id: 'duplicate', label: 'Attention duplicate' },
    ]);
  });

  it('prioritizes owned or external without changing marketScore', () => {
    const owned = item('OWN3', 40);
    const ext = external('EXT3', 80);
    const before = [owned.marketScore, ext.marketScore];

    expect(
      selectHighlights([owned, ext], { focus: 'OWNED', ownedTickers: new Set(['OWN3']) }).map(
        (entry) => entry.ticker,
      )[0],
    ).toBe('OWN3');
    expect(
      selectHighlights([owned, ext], { focus: 'DISCOVERY' }).map((entry) => entry.ticker)[0],
    ).toBe('EXT3');
    expect([owned.marketScore, ext.marketScore]).toEqual(before);
  });

  it('prioritizes watchlisted assets within presentation', () => {
    const watched = item('WATCH3', 20);
    const other = item('OTHER3', 90);
    expect(
      selectHighlights([watched, other], {
        watchlistPriority: true,
        watchTickers: new Set(['WATCH3']),
      }).map((entry) => entry.ticker)[0],
    ).toBe('WATCH3');
    expect(
      selectExternalDiscoveries([external('EXT3', 20), external('EXT4', 90)], {
        watchlistPriority: true,
        watchTickers: new Set(['EXT3']),
      }).map((entry) => entry.ticker)[0],
    ).toBe('EXT3');
  });

  it('changes news priority without creating an opaque ranking', () => {
    const ctx = context();
    const owned = news('owned', 'OWN3');
    const watched = news('watched', 'WATCH3');
    expect(newsPriority(owned, ctx, 'BALANCED')).toBeGreaterThan(
      newsPriority(watched, ctx, 'BALANCED'),
    );
    expect(newsPriority(watched, ctx, 'WATCHLIST')).toBeGreaterThan(
      newsPriority(owned, ctx, 'WATCHLIST'),
    );
    expect(newsPriority(owned, ctx, 'OWNED')).toBeGreaterThan(newsPriority(watched, ctx, 'OWNED'));
    const mentioned = {
      ...news('mentioned', 'XP'),
      headline: 'Mercado sobe no pregão',
      summary: 'Resumo amplo.',
      primaryTickers: [],
      secondaryTickers: [],
      assets: ['XP'],
    };
    expect(newsPriority(mentioned, ctx, 'BALANCED')).toBe(0);
  });

  it('deduplicates news and applies the density limit', () => {
    const events = [
      news('a', 'OWN3'),
      news('a', 'OWN3'),
      news('b', 'WATCH3'),
      news('c', 'EXT3'),
      news('d', 'OWN3'),
      news('e', 'WATCH3'),
    ];
    const selected = selectBriefingNews(events, context(), { limit: 3 });
    expect(selected.length).toBeLessThanOrEqual(3);
    expect(new Set(selected.map((entry) => entry.event.canonicalEventId)).size).toBe(
      selected.length,
    );
    expect(selected.every((entry) => entry.relation !== ('MENTIONED' as never))).toBe(true);
  });

  it('never calls the provider from personalization', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    try {
      resolveBriefingPersonalization(prefs({ density: 'DETAILED', focus: 'DISCOVERY' }));
      selectHighlights([external('EXT3', 80)], { focus: 'DISCOVERY' });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('has no network or financial imports in the pure personalization module', () => {
    const source = fs.readFileSync(
      path.join(
        __dirname,
        '../../apps/atlas-app/src/features/briefing/briefing-personalization.ts',
      ),
      'utf8',
    );
    expect(source).not.toMatch(/apiClient|fetch\(|transactionRepo|positionRepo|market-ingestion/);
  });
});
