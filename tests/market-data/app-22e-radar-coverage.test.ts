import { describe, it, expect } from 'vitest';
import {
  OpportunityRadarEngine,
  assessOpportunityConfidence,
  getRadarRejectionReasons,
  type OpportunityAssetInput,
  type OpportunityRadarItem,
} from '@atlas/market-data';

const REF = new Date('2026-11-10T12:00:00.000Z');
const freshNews = [
  {
    id: 'n1',
    headline: 'Banco do Brasil reporta lucro líquido recorde e eleva guidance de dividendos',
    source: 'InfoMoney',
    publishedAt: '2026-11-09T14:00:00.000Z',
    sentiment: 'POSITIVE' as const,
    relevance: 1.0,
  },
];

function equityFull(ticker = 'BBAS3'): OpportunityAssetInput {
  return {
    assetId: `asset-${ticker}`,
    ticker,
    name: `${ticker} Company`,
    assetType: 'STOCK',
    currency: 'BRL',
    quantity: '100',
    marketValue: '2800',
    portfolioWeight: 4.5,
    classWeight: 12.0,
    currentPrice: '28.00',
    dailyChangePercent: 0.5,
    quoteFreshness: 'FRESH',
    change5dPercent: 1.2,
    change21dPercent: 4.8,
    change63dPercent: 8.5,
    fiftyTwoWeekHigh: 32.0,
    fiftyTwoWeekLow: 24.0,
    priceEarnings: 4.5,
    priceToBook: 0.85,
    dividendYield: 9.8,
    returnOnEquity: 21.0,
    debtToEquity: 0.4,
    recentNews: freshNews,
  };
}

function fiiFull(ticker = 'HGLG11'): OpportunityAssetInput {
  return {
    assetId: `asset-${ticker}`,
    ticker,
    name: `${ticker} Fundo`,
    assetType: 'FII',
    currency: 'BRL',
    quantity: '50',
    marketValue: '8000',
    portfolioWeight: 5.0,
    classWeight: 15.0,
    currentPrice: '160.00',
    dailyChangePercent: -0.2,
    quoteFreshness: 'FRESH',
    change5dPercent: 0.8,
    change21dPercent: 2.5,
    fiiPriceToBook: 0.94,
    fiiDividendYield: 9.2,
    fiiSegment: 'Logística',
    recentNews: freshNews,
  };
}

function evaluated(item: Partial<OpportunityRadarItem>): OpportunityRadarItem {
  return {
    ticker: 'TEST4',
    name: 'Test',
    assetId: 'asset-test',
    assetType: 'STOCK',
    currentPrice: '10.00',
    dailyChangePercent: 0.1,
    portfolioWeight: 1,
    portfolioQuantity: '10',
    marketValue: '100',
    score: 50,
    confidence: 'MEDIUM',
    components: {
      portfolioFit: 50,
      valuation: null,
      momentum: null,
      priceOpportunity: null,
      news: null,
      outlook: null,
    },
    positives: [],
    risks: [],
    news: [],
    dataFreshness: 'FRESH',
    updatedAt: REF.toISOString(),
    ...item,
  } as OpportunityRadarItem;
}

describe('APP-22E: radar coverage, equity/FII pipelines and rejection reasons', () => {
  it('equity with full data is scoreable (qualified for Top Geral)', () => {
    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [equityFull()],
      referenceDate: REF,
    });
    expect(res.totalEligible).toBe(1);
    expect(res.totalRanked).toBe(1);
    expect(res.items).toHaveLength(1);
    expect(['HIGH', 'MEDIUM']).toContain(res.items[0]?.confidence);
    expect(res.overallCoveragePercent).toBe(100);
    expect(getRadarRejectionReasons(res.items[0] as OpportunityRadarItem)).toEqual([]);
  });

  it('FII with full data is scoreable (qualified for Top FIIs)', () => {
    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [fiiFull()],
      referenceDate: REF,
    });
    expect(res.totalFiiEligible).toBe(1);
    expect(res.totalFiiRanked).toBe(1);
    expect(res.fiiItems).toHaveLength(1);
    expect(['HIGH', 'MEDIUM']).toContain(res.fiiItems[0]?.confidence);
    expect(res.fiiCoveragePercent).toBe(100);
  });

  it('partial data (price + portfolio only) is withheld from Top 5 but listed', () => {
    const partial = equityFull('ITSA4');
    delete (partial as Partial<OpportunityAssetInput>).change5dPercent;
    delete (partial as Partial<OpportunityAssetInput>).change21dPercent;
    delete (partial as Partial<OpportunityAssetInput>).change63dPercent;
    delete (partial as Partial<OpportunityAssetInput>).priceEarnings;
    delete (partial as Partial<OpportunityAssetInput>).priceToBook;
    delete (partial as Partial<OpportunityAssetInput>).dividendYield;
    delete (partial as Partial<OpportunityAssetInput>).returnOnEquity;
    delete (partial as Partial<OpportunityAssetInput>).debtToEquity;
    delete (partial as Partial<OpportunityAssetInput>).fiftyTwoWeekHigh;
    delete (partial as Partial<OpportunityAssetInput>).fiftyTwoWeekLow;
    partial.recentNews = [];
    partial.dailyChangePercent = null;

    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [partial],
      referenceDate: REF,
    });
    expect(res.totalRanked).toBe(0);
    expect(res.items).toHaveLength(0);
    expect(res.lowConfidenceItems).toHaveLength(1);
    // Price + portfolio context only (honest null daily change, no history,
    // no fundamentals, no news): 1/5 dimensions -> INSUFFICIENT_DATA.
    // Still listed (never silently dropped) with explicit rejection reasons.
    expect(res.lowConfidenceItems?.[0]?.confidence).toBe('INSUFFICIENT_DATA');
    // Honest partial coverage: exactly 1/5 = 20%.
    expect(res.overallCoveragePercent).toBe(20);
  });

  it('missing price skips the asset entirely (PRICE_MISSING, zero contribution)', () => {
    const noPrice = equityFull('WEGE3');
    noPrice.currentPrice = '0';
    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [noPrice],
      referenceDate: REF,
    });
    expect(res.totalRanked).toBe(0);
    expect(res.lowConfidenceItems).toHaveLength(0);
    expect(res.allEvaluatedItems).toHaveLength(0);
    expect(res.overallCoveragePercent).toBe(0);
  });

  it('STALE quotes remain eligible and surface STALE_QUOTE (APP-22E PILOT-003)', () => {
    const stale = equityFull('PETR4');
    stale.quoteFreshness = 'STALE';
    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [stale],
      referenceDate: REF,
    });
    expect(res.totalEligible).toBe(1);
    expect(res.totalRanked).toBe(1);
    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.dataFreshness).toBe('STALE');
    expect(getRadarRejectionReasons(res.items[0] as OpportunityRadarItem)).toContain('STALE_QUOTE');
  });

  it('below-threshold semantics: engine has no score gate — quality floor is confidence only', () => {
    // Two fully valid assets: both qualify regardless of absolute score.
    const a = equityFull('VALE3');
    const b = equityFull('PETR4');
    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [a, b],
      referenceDate: REF,
    });
    expect(res.totalRanked).toBe(2);
    // Empty Top 5 with evaluated assets is impossible by construction here;
    // emptiness always means confidence < MEDIUM (see lowConfidenceItems).
  });

  it('ranking is deterministic under permutation and ties break by ticker', () => {
    const assets = [equityFull('VALE3'), equityFull('PETR4'), fiiFull('MXRF11'), fiiFull('KNIP11')];
    const first = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets,
      referenceDate: REF,
    });
    for (let i = 0; i < 25; i++) {
      const shuffled = [...assets].sort(() => Math.random() - 0.5);
      const res = OpportunityRadarEngine.evaluate({
        portfolioId: 'p1',
        assets: shuffled,
        referenceDate: REF,
      });
      expect(res.items.map((it) => it.ticker)).toEqual(first.items.map((it) => it.ticker));
      expect(res.fiiItems.map((it) => it.ticker)).toEqual(first.fiiItems.map((it) => it.ticker));
    }
  });

  it('coverage formula: mean of per-asset coverage over price-bearing positions', () => {
    const full = equityFull('BBAS3');
    const partial = equityFull('ITSA4');
    partial.dailyChangePercent = null;
    partial.recentNews = [];
    delete (partial as Partial<OpportunityAssetInput>).change21dPercent;
    delete (partial as Partial<OpportunityAssetInput>).priceEarnings;
    delete (partial as Partial<OpportunityAssetInput>).priceToBook;
    delete (partial as Partial<OpportunityAssetInput>).dividendYield;
    delete (partial as Partial<OpportunityAssetInput>).returnOnEquity;
    delete (partial as Partial<OpportunityAssetInput>).debtToEquity;

    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [full, partial],
      referenceDate: REF,
    });
    const fullCov = assessOpportunityConfidence(full, REF).provenance.coveragePercent;
    const partialCov = assessOpportunityConfidence({ ...partial, recentNews: [] }, REF).provenance
      .coveragePercent;
    expect(res.overallCoveragePercent).toBe(Math.round((fullCov + partialCov) / 2));
  });

  it('rejection reasons are exhaustive and stable', () => {
    expect(
      getRadarRejectionReasons(evaluated({ currentPrice: '0', confidence: 'INSUFFICIENT_DATA' })),
    ).toEqual(['PRICE_MISSING']);

    expect(
      getRadarRejectionReasons(
        evaluated({
          confidence: 'LOW',
          dataProvenance: {
            sources: ['B3', 'Ledger'],
            coveragePercent: 40,
            knownDimensionsCount: 2,
            totalDimensionsCount: 5,
            hasRealFundamentals: false,
            hasPriceHistory: false,
            hasVerifiedNews: false,
          },
        }),
      ),
    ).toEqual(['HISTORY_MISSING', 'FUNDAMENTALS_MISSING', 'NEWS_MISSING', 'LOW_CONFIDENCE']);

    expect(
      getRadarRejectionReasons(
        evaluated({
          confidence: 'MEDIUM',
          dataFreshness: 'STALE',
          dataProvenance: {
            sources: ['B3', 'Ledger', 'BRAPI'],
            coveragePercent: 60,
            knownDimensionsCount: 3,
            totalDimensionsCount: 5,
            hasRealFundamentals: true,
            hasPriceHistory: true,
            hasVerifiedNews: false,
          },
        }),
      ),
    ).toEqual(['NEWS_MISSING', 'STALE_QUOTE']);
  });
});
