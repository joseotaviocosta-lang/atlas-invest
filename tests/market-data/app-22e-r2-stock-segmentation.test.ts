import { describe, it, expect } from 'vitest';
import { OpportunityRadarEngine, type OpportunityAssetInput } from '@atlas/market-data';

const REF = new Date('2026-11-18T12:00:00.000Z');
const freshNews = [
  {
    id: 'n1',
    headline: 'Companhia reporta lucro líquido recorde e eleva guidance de dividendos',
    source: 'InfoMoney',
    publishedAt: '2026-11-17T14:00:00.000Z',
    sentiment: 'POSITIVE' as const,
    relevance: 1.0,
  },
];

function stock(ticker: string, price = '28.00'): OpportunityAssetInput {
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
    currentPrice: price,
    dailyChangePercent: 0.5,
    quoteFreshness: 'FRESH',
    change5dPercent: 1.2,
    change21dPercent: 4.8,
    fiftyTwoWeekHigh: 32.0,
    fiftyTwoWeekLow: 24.0,
    priceEarnings: 5.0,
    priceToBook: 0.9,
    dividendYield: 8.0,
    returnOnEquity: 20.0,
    recentNews: freshNews,
  };
}

function fii(ticker: string, price = '160.00'): OpportunityAssetInput {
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
    currentPrice: price,
    dailyChangePercent: 0.2,
    quoteFreshness: 'FRESH',
    change5dPercent: 0.8,
    change21dPercent: 2.5,
    fiiPriceToBook: 0.95,
    fiiDividendYield: 9.0,
    fiiSegment: 'Misto',
    recentNews: freshNews,
  };
}

describe('APP-22E-R2: asset-class opportunity segmentation (Geral | Ações | FIIs)', () => {
  it('general view mixes classes in engine order; stocks/FIIs views are pure', () => {
    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [stock('BBAS3'), fii('HGLG11'), stock('PETR4'), fii('MXRF11'), stock('ITSA4')],
      referenceDate: REF,
    });

    expect(res.totalRanked).toBe(5);
    // Stock view: only equities.
    expect(res.totalStockRanked).toBe(3);
    expect(res.stockItems.map((i) => i.ticker).sort()).toEqual(['BBAS3', 'ITSA4', 'PETR4']);
    expect(res.stockItems.every((i) => i.assetType === 'STOCK')).toBe(true);
    // FII view: only FIIs.
    expect(res.totalFiiRanked).toBe(2);
    expect(res.fiiItems.map((i) => i.ticker).sort()).toEqual(['HGLG11', 'MXRF11']);
    expect(res.fiiItems.every((i) => i.assetType === 'FII')).toBe(true);
    // Duplication across views is expected: every ranked asset appears in Geral too.
    const geral = new Set(res.items.map((i) => i.ticker));
    for (const i of [...res.stockItems, ...res.fiiItems]) {
      expect(geral.has(i.ticker)).toBe(true);
    }
  });

  it('canonical classification beats the 11 suffix: STOCK ending in 11 stays in Ações', () => {
    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [{ ...stock('WEGE11'), assetType: 'STOCK' }],
      referenceDate: REF,
    });
    expect(res.totalStockRanked).toBe(1);
    expect(res.stockItems[0]?.ticker).toBe('WEGE11');
    expect(res.totalFiiRanked).toBe(0);
    expect(res.fiiItems).toHaveLength(0);
  });

  it('ordering inside each segment follows score DESC, confidence DESC, ticker ASC', () => {
    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [stock('VALE3'), stock('PETR4'), stock('BBAS3'), fii('MXRF11'), fii('KNIP11')],
      referenceDate: REF,
    });
    const checkOrder = (tickers: string[]) => {
      const items = [...res.stockItems, ...res.fiiItems].filter((i) => tickers.includes(i.ticker));
      const sorted = [...items].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const w = { HIGH: 3, MEDIUM: 2, LOW: 1, INSUFFICIENT_DATA: 0 } as const;
        if (w[b.confidence] !== w[a.confidence]) return w[b.confidence] - w[a.confidence];
        return a.ticker.localeCompare(b.ticker);
      });
      expect(items.map((i) => i.ticker)).toEqual(sorted.map((i) => i.ticker));
    };
    checkOrder(['VALE3', 'PETR4', 'BBAS3']);
    checkOrder(['MXRF11', 'KNIP11']);
    // Segment slices preserve the general relative order.
    const geralOrder = res.items.map((i) => i.ticker);
    const stockOrder = res.stockItems.map((i) => i.ticker);
    expect(geralOrder.filter((t) => stockOrder.includes(t))).toEqual(stockOrder);
  });

  it('empty segments: stocks empty while FIIs rank, and vice versa', () => {
    const onlyFii = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [fii('HGLG11')],
      referenceDate: REF,
    });
    expect(onlyFii.totalStockRanked).toBe(0);
    expect(onlyFii.stockItems).toHaveLength(0);
    expect(onlyFii.totalFiiRanked).toBe(1);
    expect(onlyFii.totalStockEligible).toBe(0);
    expect(onlyFii.totalFiiEligible).toBe(1);

    const noPriceStock = stock('PETR4');
    noPriceStock.currentPrice = '0';
    const onlyStocksPriced = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [fii('HGLG11'), noPriceStock],
      referenceDate: REF,
    });
    expect(onlyStocksPriced.totalFiiRanked).toBe(1);
    expect(onlyStocksPriced.totalStockRanked).toBe(0);
  });

  it('coverage denominators are independent per class', () => {
    const full = stock('BBAS3');
    const partial = stock('ITSA4');
    partial.dailyChangePercent = null;
    partial.recentNews = [];
    delete (partial as Partial<OpportunityAssetInput>).change21dPercent;
    delete (partial as Partial<OpportunityAssetInput>).priceEarnings;

    const res = OpportunityRadarEngine.evaluate({
      portfolioId: 'p1',
      assets: [full, partial, fii('HGLG11')],
      referenceDate: REF,
    });

    // Stock coverage averages over stocks only; FII coverage over FIIs only.
    expect(res.totalStockEligible).toBe(2);
    expect(res.totalFiiEligible).toBe(1);
    expect(res.fiiCoveragePercent).toBe(100);
    expect(res.stockCoveragePercent).toBeGreaterThan(0);
    expect(res.stockCoveragePercent).toBeLessThan(100);
    expect(res.overallCoveragePercent).toBe(
      Math.round((res.stockCoveragePercent * 2 + res.fiiCoveragePercent * 1) / 3),
    );
  });
});
