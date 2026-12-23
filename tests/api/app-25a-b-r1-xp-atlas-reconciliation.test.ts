import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Money } from '@atlas/domain';
import {
  XP_OFFICIAL_2026_11_30,
  runRealReconciliation,
  validateXpSourceData,
  type OwnerSnapshot,
  type SnapshotPosition,
  type XpOfficialSourceData,
  type XpPositionEntry,
} from '../../scripts/app-25a-b-r1-xp-atlas-reconcile';

/**
 * APP-25A-B-R1 — real XP × Atlas Brazil position reconciliation.
 *
 * The XP source fixture is the exact consolidated position of 30/11/2026
 * extracted from `historico_30_11_2026.pdf`. The real Atlas side is the
 * read-only owner snapshot produced by APP-25A. Tests are pure: no Prisma, no
 * provider, no writes.
 */

function position(overrides: Partial<SnapshotPosition> & { ticker: string }): SnapshotPosition {
  return {
    assetId: `asset-${overrides.ticker}`,
    ticker: overrides.ticker,
    name: overrides.ticker,
    assetType: 'STOCK',
    exchange: 'BVMF',
    currency: 'BRL',
    quantity: '0',
    storedQuote: {
      close: '0',
      currency: 'BRL',
      tradingDate: '2026-11-29',
      provider: 'BRAPI',
    },
    storedMarketValue: '0',
    ...overrides,
  };
}

function snapshot(positions: SnapshotPosition[]): OwnerSnapshot {
  const brl = positions.filter((p) => p.currency === 'BRL');
  const total = brl.reduce(
    (acc, p) => Money.from(acc, 'BRL').add(Money.from(p.storedMarketValue ?? '0', 'BRL')).amount,
    '0',
  );
  return {
    generatedAt: '2026-12-04T15:18:43.361Z',
    portfolioId: '00000000-0000-4000-8000-000000000002',
    baseline: { transactions: 172, reconstructions: 1, reconstructionLots: 3 },
    totals: {
      brlDomesticStoredQuoteMarketValue: total,
      usdInternationalStoredQuoteMarketValue: '0',
    },
    positions,
  };
}

function minimalXp(stocks: XpPositionEntry[]): XpOfficialSourceData {
  const stocksSum = stocks.reduce(
    (acc, row) => Money.from(acc, 'BRL').add(Money.from(row.marketValue, 'BRL')).amount,
    '0',
  );
  return {
    documentName: 'synthetic-test.pdf',
    accountNumber: 'TEST',
    referenceDate: '2026-11-30',
    consultationTimestamp: '2026-12-04 13:39',
    declaredTotals: {
      stocks: stocksSum,
      fiis: '0',
      proventos: '0',
      projectedBalance: '0',
      totalPatrimony: stocksSum,
    },
    cash: {
      availableBalance: '0',
      guarantee: '0',
      pendingFundRedemption: '0',
      pendingClubRedemption: '0',
      maturingTerms: '0',
      marginAccountUsage: '0',
      futureEntries: '0',
      settlementD1: '0',
      settlementD2: '0',
      totalProjectedBalance: '0',
    },
    remuneratedCustody: [],
    stocks,
    fiis: [],
    proventos: [],
  };
}

describe('APP-25A-B-R1: XP official source', () => {
  it('validates the exact declared totals and composition', () => {
    const totals = validateXpSourceData(XP_OFFICIAL_2026_11_30);
    expect(totals.stocksSum).toBe('173797.71');
    expect(totals.fiisSum).toBe('130519.27');
    expect(totals.investedAssetsSum).toBe('304316.98');
    expect(totals.proventosSum).toBe('1609.01');
    expect(totals.cashSum).toBe('683.96');
    expect(totals.totalSum).toBe('306609.95');
    expect(`${totals.stocksSum}+${totals.fiisSum}+${totals.proventosSum}+${totals.cashSum}`).toBe(
      '173797.71+130519.27+1609.01+683.96',
    );
  });

  it('contains the expected position counts and remunerated custody rows', () => {
    expect(XP_OFFICIAL_2026_11_30.stocks).toHaveLength(23);
    expect(XP_OFFICIAL_2026_11_30.fiis).toHaveLength(16);
    expect(XP_OFFICIAL_2026_11_30.proventos).toHaveLength(25);
    expect(XP_OFFICIAL_2026_11_30.remuneratedCustody.map((r) => r.ticker)).toEqual([
      'VIVT3',
      'ISAE4',
      'MBRF3',
      'EZTC3',
    ]);
    // Remunerated custody is a detail, not an extra position.
    const allTickers = [...XP_OFFICIAL_2026_11_30.stocks, ...XP_OFFICIAL_2026_11_30.fiis].map(
      (r) => r.ticker,
    );
    for (const custody of XP_OFFICIAL_2026_11_30.remuneratedCustody) {
      expect(allTickers.filter((t) => t === custody.ticker)).toHaveLength(1);
    }
  });

  it('keeps cash and settlement exactly as declared (no hidden balance)', () => {
    expect(XP_OFFICIAL_2026_11_30.cash.availableBalance).toBe('683.96');
    expect(XP_OFFICIAL_2026_11_30.cash.totalProjectedBalance).toBe('683.96');
    for (const value of [
      XP_OFFICIAL_2026_11_30.cash.guarantee,
      XP_OFFICIAL_2026_11_30.cash.pendingFundRedemption,
      XP_OFFICIAL_2026_11_30.cash.pendingClubRedemption,
      XP_OFFICIAL_2026_11_30.cash.maturingTerms,
      XP_OFFICIAL_2026_11_30.cash.marginAccountUsage,
      XP_OFFICIAL_2026_11_30.cash.futureEntries,
      XP_OFFICIAL_2026_11_30.cash.settlementD1,
      XP_OFFICIAL_2026_11_30.cash.settlementD2,
    ]) {
      expect(value).toBe('0.00');
    }
  });
});

describe('APP-25A-B-R1: real owner snapshot reconciliation', () => {
  const snapshotPath = resolve(process.cwd(), 'hv-logs/app-25a-owner-snapshot.json');
  const hasSnapshot = existsSync(snapshotPath);

  it.skipIf(!hasSnapshot)('balances the real gross gap exactly to zero unexplained', () => {
    const realSnapshot = JSON.parse(readFileSync(snapshotPath, 'utf8')) as OwnerSnapshot;
    const result = runRealReconciliation(realSnapshot, XP_OFFICIAL_2026_11_30);

    expect(result.waterfall.xpTotalPatrimony).toBe('306609.95');
    expect(result.waterfall.xpInvestedAssets).toBe('304316.98');
    expect(result.waterfall.atlasDomesticMarketValue).toBe('254350.5086');
    expect(result.waterfall.grossGap).toBe('52259.4414');
    expect(result.waterfall.assetsGapExCashAndIncome).toBe('49966.4714');
    expect(result.waterfall.explainedTotal).toBe('52259.4414');
    expect(result.waterfall.unexplainedGap).toBe('0');
    expect(result.waterfall.balancesExact).toBe(true);
  });

  it.skipIf(!hasSnapshot)('classifies the real gaps without double counting', () => {
    const realSnapshot = JSON.parse(readFileSync(snapshotPath, 'utf8')) as OwnerSnapshot;
    const result = runRealReconciliation(realSnapshot, XP_OFFICIAL_2026_11_30);

    expect(result.waterfall.components.quantityGaps.count).toBe(16);
    expect(result.waterfall.components.quantityGaps.totalValueDiff).toBe('53151.2214');
    expect(result.waterfall.components.corporateActionGaps.count).toBe(2);
    expect(result.waterfall.components.corporateActionGaps.totalValueDiff).toBe('-36414.14');
    expect(result.waterfall.components.assetMappingGaps.count).toBe(2);
    expect(result.waterfall.components.assetMappingGaps.totalValueDiff).toBe('134.48');
    expect(result.waterfall.components.missingInAtlas.count).toBe(5);
    expect(result.waterfall.components.missingInAtlas.totalValueDiff).toBe('40342.21');
    expect(result.waterfall.components.missingInXp.count).toBe(2);
    expect(result.waterfall.components.missingInXp.totalValueDiff).toBe('-8023.73');
    expect(result.waterfall.components.staleQuoteOnMatchedQty.count).toBe(12);
    expect(result.waterfall.components.staleQuoteOnMatchedQty.totalValueDiff).toBe('776.43');
    expect(result.waterfall.components.priceGapOnMatchedQty.count).toBe(0);
  });

  it.skipIf(!hasSnapshot)('maps MBRF3->MRFG3 and PMLL11->MALL11 explicitly', () => {
    const realSnapshot = JSON.parse(readFileSync(snapshotPath, 'utf8')) as OwnerSnapshot;
    const result = runRealReconciliation(realSnapshot, XP_OFFICIAL_2026_11_30);
    const mapping = new Map(
      result.lists.assetMappingGaps.map((row) => [row.tickerXp, row.tickerAtlas]),
    );
    expect(mapping.get('MBRF3')).toBe('MRFG3');
    expect(mapping.get('PMLL11')).toBe('MALL11');
    expect(result.lists.xpPresentAtlasAbsent.map((r) => r.tickerXp)).not.toContain('PMLL11');
    expect(result.lists.atlasPresentXpAbsent.map((r) => r.tickerAtlas)).not.toContain('MALL11');
  });

  it.skipIf(!hasSnapshot)('keeps Avenue/USD outside the BRL reconciliation', () => {
    const realSnapshot = JSON.parse(readFileSync(snapshotPath, 'utf8')) as OwnerSnapshot;
    const result = runRealReconciliation(realSnapshot, XP_OFFICIAL_2026_11_30);
    expect(result.excludedAvenuePortfolio.count).toBe(7);
    expect(result.excludedAvenuePortfolio.totalUsdMarketValue).toBe('1791.7969792');
    expect(result.excludedAvenuePortfolio.tickers).toEqual([
      'BRKB',
      'CRM',
      'DIS',
      'GOOGL',
      'JNJ',
      'STNE',
      'XP',
    ]);
    expect(result.rows.some((row) => row.tickerXp === 'GOOGL')).toBe(false);
    expect(result.rows.some((row) => row.tickerAtlas === 'GOOGL')).toBe(false);
  });

  it.skipIf(!hasSnapshot)('declares zero owner DB writes and zero provider calls', () => {
    const realSnapshot = JSON.parse(readFileSync(snapshotPath, 'utf8')) as OwnerSnapshot;
    const result = runRealReconciliation(realSnapshot, XP_OFFICIAL_2026_11_30);
    expect(result.meta.zeroOwnerDbWrites).toBe(true);
    expect(result.meta.zeroProviderCalls).toBe(true);
    expect(result.meta.avenueExcluded).toBe(true);
  });
});

describe('APP-25A-B-R1: quantity-first classification', () => {
  it('classifies a quantity divergence as QUANTITY_GAP even when value matches', () => {
    const xp = minimalXp([
      {
        ticker: 'ABC3',
        assetType: 'STOCK',
        quantity: '20',
        quote: '10.00',
        marketValue: '200.00',
        referenceDate: '2026-11-30',
      },
    ]);
    const result = runRealReconciliation(
      snapshot([
        position({
          ticker: 'ABC3',
          quantity: '10',
          storedQuote: {
            close: '10.00',
            currency: 'BRL',
            tradingDate: '2026-11-30',
            provider: 'BRAPI',
          },
          storedMarketValue: '100.00',
        }),
      ]),
      xp,
    );
    const row = result.rows.find((r) => r.tickerXp === 'ABC3');
    expect(row?.primaryClassification).toBe('QUANTITY_GAP');
    expect(row?.secondaryClassification).toBeNull();
    expect(result.waterfall.balancesExact).toBe(true);
  });

  it('classifies a price-only difference as STALE_QUOTE when the Atlas quote is older', () => {
    const xp = minimalXp([
      {
        ticker: 'XYZ3',
        assetType: 'STOCK',
        quantity: '10',
        quote: '11.00',
        marketValue: '110.00',
        referenceDate: '2026-11-30',
      },
    ]);
    const result = runRealReconciliation(
      snapshot([
        position({
          ticker: 'XYZ3',
          quantity: '10',
          storedQuote: {
            close: '10.00',
            currency: 'BRL',
            tradingDate: '2026-11-29',
            provider: 'BRAPI',
          },
          storedMarketValue: '100.00',
        }),
      ]),
      xp,
    );
    const row = result.rows.find((r) => r.tickerXp === 'XYZ3');
    expect(row?.primaryClassification).toBe('MATCH');
    expect(row?.secondaryClassification).toBe('STALE_QUOTE');
    expect(result.waterfall.balancesExact).toBe(true);
  });
});
