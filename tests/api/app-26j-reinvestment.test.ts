import { describe, expect, it } from 'vitest';
import {
  runReinvestmentSimulation,
  compareReinvestmentRates,
  buildPassiveIncomeProjection,
  type PortfolioProjection,
  type SimulationAssetState,
  type SimulationAssumptions,
} from '@atlas/income-engine';

function projection(): PortfolioProjection {
  const months = Array.from({ length: 12 }, (_, i) => {
    const idx = 2026 * 12 + 0 + i; // Jan/2027..
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    return `${y}-${String(m).padStart(2, '0')}`;
  });
  // Directly craft via engine for consistency: delegate to buildPassiveIncomeProjection in caller tests.
  void months;
  throw new Error('unused');
}

function makeProjection(monthlyBase: string): PortfolioProjection {
  const monthly = Array.from({ length: 12 }, (_, i) => {
    const idx = 2027 * 12 + i;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    const period = `${y}-${String(m).padStart(2, '0')}`;
    return { period, announced: null, announcedUnknown: 0, conservative: monthlyBase, base: monthlyBase, upper: monthlyBase };
  });
  return {
    currency: 'BRL',
    referenceDate: '2026-12-21',
    horizonMonths: 12,
    projectionStart: '2027-01',
    historicalWindowStart: '2025-01-01',
    assets: [],
    timeline: monthly.map((m) => ({
      period: m.period,
      realized: null,
      announced: null,
      announcedUnknownCount: 0,
      projected: { conservative: m.conservative, base: m.base, upper: m.upper },
      coverage: 'PROJECTED',
    })),
    summary: {
      eligibleAssets: 1,
      projectedAssets: 1,
      insufficientAssets: 0,
      announcedKnownTotal: '0',
      announcedUnknownCount: 0,
      projectedTotals: { conservative: '1200', base: '1200', upper: '1200' },
      realizedLast12Months: '1200',
      coverageByQuality: { HIGH: 1, MEDIUM: 0, LOW: 0, INSUFFICIENT: 0 },
    },
    limitations: [],
  } as unknown as PortfolioProjection;
}

const baseAsset = (over: Partial<SimulationAssetState> = {}): SimulationAssetState => ({
  assetId: 'a1',
  ticker: 'TEST3',
  appliedClass: 'STOCK',
  initialQuantity: '1000',
  unitBasisProven: true,
  price: { assetId: 'a1', close: '10', currency: 'BRL', tradingDate: '2026-12-21', temporalState: 'CURRENT_EXPECTED_SESSION' },
  ...over,
});

const assumptions = (over: Partial<SimulationAssumptions> = {}): SimulationAssumptions => ({
  referenceDate: '2026-12-21',
  currency: 'BRL',
  horizonMonths: 12,
  scenario: 'BASE',
  reinvestmentRatePercent: '100',
  monthlyContribution: '0',
  contributionTiming: 'END',
  strategy: 'CURRENT_PORTFOLIO_PROPORTIONAL',
  granularity: 'FRACTIONAL_HYPOTHETICAL',
  feeRatePercent: '0',
  annualPriceGrowthPercent: '0',
  annualIncomeGrowthPercent: '0',
  pricePolicy: 'STRICT',
  ...over,
});

describe('APP-26J reinvestment simulator fixtures', () => {
  it('J051 Fixture A compound: 10000*(1.01)^12 with fractional units', () => {
    // Projection assets list is empty in fixture projection; engine schedule derives
    // per-asset from projection.assets — build via buildPassiveIncomeProjection instead.
    const hist = Array.from({ length: 12 }, (_, i) => ({
      assetId: 'a1', ticker: 'TEST3', currency: 'BRL', incomeType: 'DIVIDEND',
      paymentDate: `2026-${String(i + 1).padStart(2, '0')}-15`, netAmount: '100.00', amountPerUnit: '0.10',
    }));
    const proj = buildPassiveIncomeProjection({
      referenceDate: '2026-12-21', horizonMonths: 12, scopeCurrency: 'BRL',
      assets: [{ assetId: 'a1', ticker: 'TEST3', currency: 'BRL', appliedClass: 'STOCK', positionStatus: 'OPEN', quantityNow: '1000' }],
      historicalEvents: hist, externalEvents: [], authoritativeSourceTypes: new Set(),
    });
    const sim = runReinvestmentSimulation({ projection: proj, assets: [baseAsset()], assumptions: assumptions() });
    const expected = 10000 * Math.pow(1.01, 12);
    const finalWealth = Number(sim.totals.finalVirtualWealth);
    expect(Math.abs(finalWealth - expected)).toBeLessThan(0.05);
    expect(Number(sim.totals.cumulativeReinvested)).toBeGreaterThan(1200);
  });

  it('J052 Fixture B no reinvestment: invested stays 10000, withdrawn accumulates', () => {
    const proj = makeProjection('100');
    (proj as { assets: unknown[] }).assets = [{
      assetId: 'a1', ticker: 'TEST3', currency: 'BRL', appliedClass: 'STOCK', positionStatus: 'OPEN',
      method: 'MONTHLY_RECURRENCE', quality: 'HIGH',
      historicalWindow: { start: '2025-01-01', end: '2026-12-21', coveredMonths: 12, paymentCount: 12 },
      announcedKnownTotal: '0', announcedUnknownCount: 0,
      projectedByScenario: { conservative: '1200', base: '1200', upper: '1200' },
      monthlyByScenario: proj.timeline.filter((t) => t.projected.base !== null).map((t) => ({ period: t.period, announced: null, announcedUnknown: 0, conservative: '100', base: '100', upper: '100' })),
      limitations: [],
    }];
    const sim = runReinvestmentSimulation({
      projection: proj,
      assets: [baseAsset()],
      assumptions: assumptions({ reinvestmentRatePercent: '0', strategy: 'NO_REINVESTMENT' }),
    });
    expect(sim.totals.finalInvestedValue).toBe('10000.00');
    expect(sim.totals.cumulativeWithdrawn).toBe('1200.00');
    expect(sim.assets[0]!.finalQuantity).toBe('1000');
  });

  it('J031/J030 whole units leave residual cash, never negative', () => {
    const proj = makeProjection('100');
    (proj as { assets: unknown[] }).assets = [{
      assetId: 'a1', ticker: 'TEST3', currency: 'BRL', appliedClass: 'STOCK', positionStatus: 'OPEN',
      method: 'MONTHLY_RECURRENCE', quality: 'HIGH',
      historicalWindow: { start: '2025-01-01', end: '2026-12-21', coveredMonths: 12, paymentCount: 12 },
      announcedKnownTotal: '0', announcedUnknownCount: 0,
      projectedByScenario: { conservative: '1200', base: '1200', upper: '1200' },
      monthlyByScenario: proj.timeline.filter((t) => t.projected.base !== null).map((t) => ({ period: t.period, announced: null, announcedUnknown: 0, conservative: '100', base: '100', upper: '100' })),
      limitations: [],
    }];
    const sim = runReinvestmentSimulation({
      projection: proj,
      assets: [baseAsset({ price: { assetId: 'a1', close: '32', currency: 'BRL', tradingDate: '2026-12-21', temporalState: 'CURRENT_EXPECTED_SESSION' } })],
      assumptions: assumptions({ granularity: 'WHOLE_UNITS' }),
    });
    for (const m of sim.months) expect(Number(m.closingCash)).toBeGreaterThanOrEqual(0);
    expect(sim.totals.finalCash).not.toBe('0.00'); // residual from indivisible units
  });

  it('J043/J042 unit-unproven asset never scales income with virtual quantity', () => {
    const proj = makeProjection('100');
    (proj as { assets: unknown[] }).assets = [{
      assetId: 'a1', ticker: 'FESA4', currency: 'BRL', appliedClass: 'STOCK', positionStatus: 'OPEN',
      method: 'INSUFFICIENT', quality: 'INSUFFICIENT',
      historicalWindow: { start: '2025-01-01', end: '2026-12-21', coveredMonths: 12, paymentCount: 12 },
      announcedKnownTotal: '0', announcedUnknownCount: 0,
      projectedByScenario: { conservative: null, base: null, upper: null },
      monthlyByScenario: proj.timeline.map((t) => ({ period: t.period, announced: null, announcedUnknown: 0, conservative: null, base: null, upper: null })),
      limitations: ['PROJECTION_INELIGIBLE_UNIT_COMPATIBILITY_UNPROVEN'],
    }];
    const sim = runReinvestmentSimulation({
      projection: proj,
      assets: [baseAsset({ ticker: 'FESA4', unitBasisProven: false, initialQuantity: '600' })],
      assumptions: assumptions(),
    });
    expect(sim.totals.cumulativeIncome).toBe('0.00');
    expect(sim.assets[0]!.limitations).toContain('REINVESTMENT_INELIGIBLE_UNIT_BASIS_UNPROVEN');
  });

  it('J059/J060 comparison monotonic under same assumptions + determinism fingerprint', () => {
    const proj = makeProjection('100');
    (proj as { assets: unknown[] }).assets = [{
      assetId: 'a1', ticker: 'TEST3', currency: 'BRL', appliedClass: 'STOCK', positionStatus: 'OPEN',
      method: 'MONTHLY_RECURRENCE', quality: 'HIGH',
      historicalWindow: { start: '2025-01-01', end: '2026-12-21', coveredMonths: 12, paymentCount: 12 },
      announcedKnownTotal: '0', announcedUnknownCount: 0,
      projectedByScenario: { conservative: '1200', base: '1200', upper: '1200' },
      monthlyByScenario: proj.timeline.filter((t) => t.projected.base !== null).map((t) => ({ period: t.period, announced: null, announcedUnknown: 0, conservative: '100', base: '100', upper: '100' })),
      limitations: [],
    }];
    const [s0, s50, s100] = compareReinvestmentRates({
      projection: proj,
      assets: [baseAsset()],
      assumptions: assumptions(),
      ratesPercent: ['0', '50', '100'],
    });
    expect(Number(s100!.totals.finalVirtualWealth)).toBeGreaterThan(Number(s50!.totals.finalVirtualWealth));
    expect(Number(s50!.totals.finalVirtualWealth)).toBeGreaterThanOrEqual(Number(s0!.totals.finalVirtualWealth));
    const again = runReinvestmentSimulation({ projection: proj, assets: [baseAsset()], assumptions: assumptions() });
    const again2 = runReinvestmentSimulation({ projection: proj, assets: [baseAsset()], assumptions: assumptions() });
    expect(again.inputFingerprint).toBe(again2.inputFingerprint);
    expect(again.totals).toEqual(again2.totals);
  });

  it('J026/J029 invalid assumptions fail closed', () => {
    const proj = makeProjection('100');
    expect(() => runReinvestmentSimulation({ projection: proj, assets: [baseAsset()], assumptions: assumptions({ reinvestmentRatePercent: '150' }) })).toThrow();
    expect(() => runReinvestmentSimulation({ projection: proj, assets: [baseAsset()], assumptions: assumptions({ strategy: 'USER_DEFINED_WEIGHTS', customWeights: { a1: '120' } }) })).toThrow();
    expect(() => runReinvestmentSimulation({ projection: proj, assets: [baseAsset()], assumptions: assumptions({ horizonMonths: 999 }) })).toThrow();
  });
});
