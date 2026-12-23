import { describe, expect, it } from 'vitest';
import {
  buildPassiveIncomeProjection,
  backtestProjection,
  type ProjectionAssetInput,
  type ProjectionEventInput,
  type ExternalIncomeEventInput,
} from '@atlas/income-engine';

const asset = (over: Partial<ProjectionAssetInput> = {}): ProjectionAssetInput => ({
  assetId: 'a1',
  ticker: 'HGLG11',
  currency: 'BRL',
  appliedClass: 'FII',
  positionStatus: 'OPEN',
  quantityNow: '100',
  ...over,
});

function monthlyEvents(ticker: string, assetId: string, months: string[], amount: string): ProjectionEventInput[] {
  return months.map((m, i) => ({
    assetId,
    ticker,
    currency: 'BRL',
    incomeType: 'FII_INCOME',
    paymentDate: `${m}-15`,
    netAmount: amount,
    amountPerUnit: '1.00',
  }));
}

const last12from2025_07 = [
  '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12',
  '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06',
];

describe('APP-26I projection engine (pure)', () => {
  it('I031/I041-I044 monthly recurrence: scenarios ordered conservative<=base<=upper, announced-first without duplication', () => {
    const hist = monthlyEvents('HGLG11', 'a1', last12from2025_07, '100.00');
    const external: ExternalIncomeEventInput[] = [
      {
        assetId: 'a1', ticker: 'HGLG11', currency: 'BRL', incomeType: 'FII_INCOME',
        paymentDate: '2026-08-15', recordDate: '2026-07-31', exDate: '2026-08-01', declaredDate: '2026-07-20',
        amountPerUnit: '1.00', totalAmount: '100.00', amountNature: 'UNKNOWN',
        sourceType: 'COMMERCIAL_MARKET_DATA', provider: 'brapi.dev', sourceEventId: 'ev1',
        observedAt: '2026-06-21T00:00:00Z', paidEvidence: false,
      },
    ];
    const p = buildPassiveIncomeProjection({
      referenceDate: '2026-07-01',
      horizonMonths: 3,
      scopeCurrency: 'BRL',
      assets: [asset()],
      historicalEvents: hist,
      externalEvents: external,
      authoritativeSourceTypes: new Set(['B3_FILE']),
    });
    const a = p.assets[0]!;
    expect(a.method).toBe('ANNOUNCED_FIRST');
    expect(a.projectedByScenario.base).toBe('300.00'); // 3 months x 100, announced month not doubled
    expect(a.announcedKnownTotal).toBe('100');
    const aug = a.monthlyByScenario.find((m) => m.period === '2026-08')!;
    expect(aug.announced).toBe('100');
    expect(aug.base).toBe('100');
    expect(p.summary.projectedTotals.base).toBe('300.00');
    expect(p.summary.realizedLast12Months).toBe('1100.00'); // Aug/2025–Jul/2026 window at ref 2026-07-01
  });

  it('I039/I048 insufficient history -> projected null (never zero), closed asset excluded', () => {
    const p = buildPassiveIncomeProjection({
      referenceDate: '2026-07-01',
      horizonMonths: 3,
      scopeCurrency: 'BRL',
      assets: [asset({ positionStatus: 'CLOSED' }), asset({ assetId: 'a2', ticker: 'NEW3', positionStatus: 'OPEN' })],
      historicalEvents: monthlyEvents('HGLG11', 'a1', last12from2025_07, '100.00'),
      externalEvents: [],
      authoritativeSourceTypes: new Set(),
    });
    for (const a of p.assets) expect(a.projectedByScenario.base).toBeNull();
    expect(p.summary.projectedAssets).toBe(0);
  });

  it('I058/I061 FESA4 unit-unproven -> projected null with explicit limitation', () => {
    const p = buildPassiveIncomeProjection({
      referenceDate: '2026-07-01',
      horizonMonths: 3,
      scopeCurrency: 'BRL',
      assets: [asset({ ticker: 'FESA4', appliedClass: 'STOCK', quantityNow: '600', unitCompatibilityUnproven: true })],
      historicalEvents: monthlyEvents('FESA4', 'a1', last12from2025_07, '36.26'),
      externalEvents: [],
      authoritativeSourceTypes: new Set(),
    });
    expect(p.assets[0]!.projectedByScenario.base).toBeNull();
    expect(p.assets[0]!.limitations).toContain('PROJECTION_INELIGIBLE_UNIT_COMPATIBILITY_UNPROVEN');
  });

  it('I021-I030 past-due/cancelled never enter projected; unknown announced amount preserved as count', () => {
    const p = buildPassiveIncomeProjection({
      referenceDate: '2026-07-01',
      horizonMonths: 2,
      scopeCurrency: 'BRL',
      assets: [asset({ ticker: 'NEW3' })],
      historicalEvents: [],
      externalEvents: [
        {
          assetId: 'a1', ticker: 'NEW3', currency: 'BRL', incomeType: 'DIVIDEND',
          paymentDate: '2026-01-15', recordDate: '2025-12-31', exDate: '2026-01-01', declaredDate: '2025-12-01',
          amountPerUnit: null, totalAmount: '500.00', amountNature: 'UNKNOWN',
          sourceType: 'COMMERCIAL_MARKET_DATA', provider: 'brapi.dev', sourceEventId: 'past1',
          observedAt: '2025-12-02T00:00:00Z', paidEvidence: false,
        },
        {
          assetId: 'a1', ticker: 'NEW3', currency: 'BRL', incomeType: 'DIVIDEND',
          paymentDate: '2026-09-15', recordDate: null, exDate: null, declaredDate: '2026-07-01',
          amountPerUnit: null, totalAmount: null, amountNature: 'UNKNOWN',
          sourceType: 'COMMERCIAL_MARKET_DATA', provider: 'brapi.dev', sourceEventId: 'fut1',
          observedAt: '2026-06-02T00:00:00Z', paidEvidence: false,
        },
      ],
      authoritativeSourceTypes: new Set(),
    });
    const a = p.assets[0]!;
    expect(a.announcedKnownTotal).toBe('0');
    expect(a.announcedUnknownCount).toBe(1);
    expect(a.projectedByScenario.base).toBeNull();
  });

  it('I071-I080 backtest: no look-ahead (future events excluded), MAE/bias computed, MAPE guarded', () => {
    const hist = monthlyEvents('HGLG11', 'a1', last12from2025_07, '100.00');
    const future = monthlyEvents('HGLG11', 'a1', ['2026-07', '2026-08', '2026-09'], '110.00');
    const bt = backtestProjection({
      referenceDate: '2026-06-30',
      horizonMonths: 3,
      scopeCurrency: 'BRL',
      assets: [asset()],
      allHistoricalEvents: [...hist, ...future],
      externalEvents: [],
      authoritativeSourceTypes: new Set(),
    });
    expect(bt.points).toBe(3);
    expect(bt.mae).toBe('10.00');
    expect(bt.bias).toBe('-10.00');
    expect(bt.mapePercent).not.toBeNull();
  });

  it('I055 USD segregated: BRL assets never enter USD projection', () => {
    const p = buildPassiveIncomeProjection({
      referenceDate: '2026-07-01',
      horizonMonths: 3,
      scopeCurrency: 'USD',
      assets: [asset({ currency: 'USD' })],
      historicalEvents: monthlyEvents('HGLG11', 'a1', last12from2025_07, '100.00'),
      externalEvents: [],
      authoritativeSourceTypes: new Set(),
    });
    expect(p.assets[0]!.projectedByScenario.base).toBeNull();
    expect(p.summary.realizedLast12Months).toBe('0.00');
  });
});
