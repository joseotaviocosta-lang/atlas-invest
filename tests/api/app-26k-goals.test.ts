import { describe, expect, it } from 'vitest';
import {
  evaluateFinancialGoal,
  validateFinancialGoal,
  compareGoalScenarios,
  runReinvestmentSimulation,
  buildPassiveIncomeProjection,
  type SimulationResult,
  type FinancialGoal,
} from '@atlas/income-engine';

function simWithIncomes(incomes: string[]): SimulationResult {
  const months = incomes.map((income, i) => ({
    period: `2027-${String((i % 12) + 1).padStart(2, '0')}`,
    openingCash: '0',
    income,
    reinvested: '0',
    withdrawn: income,
    contribution: '0',
    purchaseCost: '0',
    fees: '0',
    closingCash: '0',
    virtualWealth: '100000',
    investedValue: '100000',
  }));
  // Adjust periods sequentially across years for >12 fixtures
  months.forEach((m, i) => {
    const y = 2027 + Math.floor(i / 12);
    m.period = `${y}-${String((i % 12) + 1).padStart(2, '0')}`;
  });
  return {
    kind: 'SIMULATED',
    engineVersion: '0.1.0',
    assumptions: {} as never,
    inputFingerprint: 'test-fp',
    months,
    assets: [],
    totals: {
      initialInvestedValue: '100000',
      finalInvestedValue: '100000',
      finalCash: '0',
      finalVirtualWealth: '100000',
      cumulativeIncome: incomes.reduce((s, v) => String(Number(s) + Number(v)), '0'),
      cumulativeReinvested: '0',
      cumulativeWithdrawn: '0',
      cumulativeContributions: '0',
      cumulativeFees: '0',
      lastMonthIncome: incomes[incomes.length - 1] ?? null,
      avgMonthlyIncomeLast12: null,
    },
    coverage: { eligiblePurchaseAssets: 0, incomeScalingAssets: 0, excludedAssets: 0, renormalized: false, longHorizonAssumptionDependent: false, limitations: [] },
  } as unknown as SimulationResult;
}

const goal = (over: Partial<FinancialGoal> = {}): FinancialGoal => ({
  goalType: 'MONTHLY_PASSIVE_INCOME',
  targetAmount: '5000',
  currency: 'BRL',
  maxHorizonMonths: 120,
  sustainabilityRule: 'TRAILING_12M_AVERAGE',
  ...over,
});

describe('APP-26K financial goal planner fixtures', () => {
  it('A/J/K028 already achieved at month 0 via initial trailing average', () => {
    const ev = evaluateFinancialGoal({
      simulation: simWithIncomes(['100', '100']),
      goal: goal(),
      initialTrailing12Average: '5500',
    });
    expect(ev.reachedSustainable).toBe(true);
    expect(ev.monthsToSustainable).toBe(0);
    expect(ev.firstCrossingPeriod).toBe('MONTH_0');
  });

  it('B/K024 crossing without sustainability (single spike)', () => {
    const ev = evaluateFinancialGoal({
      simulation: simWithIncomes(['4500', '5200', '4700', '4900']),
      goal: goal(),
    });
    expect(ev.reachedFirstCrossing).toBe(true);
    expect(ev.firstCrossingPeriod).toBe('2027-02');
    expect(ev.reachedSustainable).toBe(false);
    expect(ev.sustainablePeriod).toBeNull();
  });

  it('C/K026 trailing-12 sustainability at exact month', () => {
    const incomes = [...Array(11).fill('4000'), '8000']; // month12 avg = (44000+8000)/12=4333 <5000; add month13 8000 -> avg (40000+16000)/12=4666; month14 -> 5000 exactly? compute: months12-14 = 8000x3, nine 4000s => (36000+24000)/12=5000 at month14
    incomes.push('8000', '8000');
    const ev = evaluateFinancialGoal({ simulation: simWithIncomes(incomes), goal: goal() });
    expect(ev.sustainablePeriod).toBe('2028-02');
    expect(ev.monthsToSustainable).toBe(14);
  });

  it('D/K022/K030 not reached: gaps positive, dates null', () => {
    const ev = evaluateFinancialGoal({ simulation: simWithIncomes(['100', '100', '100']), goal: goal() });
    expect(ev.reachedFirstCrossing).toBe(false);
    expect(ev.sustainablePeriod).toBeNull();
    expect(Number(ev.gapAtEnd)).toBeGreaterThan(0);
  });

  it('K025 N consecutive months rule', () => {
    // NOTE: simWithIncomes assigns period by index from 2027-01: month3 = 2027-03
    const ev = evaluateFinancialGoal({
      simulation: simWithIncomes(['5000', '5000', '5000', '100']),
      goal: goal({ sustainabilityRule: 'N_CONSECUTIVE_MONTHS', consecutiveMonths: 3 }),
    });
    expect(ev.sustainablePeriod).toBe('2027-03');
  });

  it('K013 portfolio target by virtual wealth', () => {
    const sim = simWithIncomes(['100', '100']);
    (sim.months[0] as unknown as { virtualWealth: string }).virtualWealth = '400000';
    (sim.months[1] as unknown as { virtualWealth: string }).virtualWealth = '600000';
    const ev = evaluateFinancialGoal({
      simulation: sim,
      goal: goal({ goalType: 'VIRTUAL_PORTFOLIO_VALUE', targetAmount: '500000' }),
    });
    expect(ev.firstCrossingPeriod).toBe('2027-02');
    expect(ev.reachedSustainable).toBe(true);
  });

  it('K014-K020 invalid goals fail closed', () => {
    expect(() => validateFinancialGoal(goal({ targetAmount: '0' }))).toThrow();
    expect(() => validateFinancialGoal(goal({ targetAmount: '-5' }))).toThrow();
    expect(() => validateFinancialGoal(goal({ maxHorizonMonths: 0 }))).toThrow();
    expect(() => validateFinancialGoal(goal({ maxHorizonMonths: 601 }))).toThrow();
    expect(() => validateFinancialGoal(goal({ sustainabilityRule: 'N_CONSECUTIVE_MONTHS', consecutiveMonths: 0 }))).toThrow();
  });

  it('E/F contribution accelerates via real simulator + comparison ordering', () => {
    const hist = Array.from({ length: 12 }, (_, i) => ({
      assetId: 'a1', ticker: 'TEST3', currency: 'BRL', incomeType: 'DIVIDEND',
      paymentDate: `2026-${String(i + 1).padStart(2, '0')}-15`, netAmount: '100.00', amountPerUnit: '0.10',
    }));
    const proj = buildPassiveIncomeProjection({
      referenceDate: '2026-12-21', horizonMonths: 12, scopeCurrency: 'BRL',
      assets: [{ assetId: 'a1', ticker: 'TEST3', currency: 'BRL', appliedClass: 'STOCK', positionStatus: 'OPEN', quantityNow: '1000' }],
      historicalEvents: hist, externalEvents: [], authoritativeSourceTypes: new Set(),
    });
    const assetState = [{
      assetId: 'a1', ticker: 'TEST3', appliedClass: 'STOCK', initialQuantity: '1000', unitBasisProven: true,
      price: { assetId: 'a1', close: '10', currency: 'BRL', tradingDate: '2026-12-21', temporalState: 'CURRENT_EXPECTED_SESSION' },
    }];
    const mk = (contribution: string) =>
      runReinvestmentSimulation({
        projection: proj,
        assets: assetState,
        assumptions: {
          referenceDate: '2026-12-21', currency: 'BRL', horizonMonths: 12, scenario: 'BASE',
          reinvestmentRatePercent: '100', monthlyContribution: contribution, contributionTiming: 'END',
          strategy: 'CURRENT_PORTFOLIO_PROPORTIONAL', granularity: 'FRACTIONAL_HYPOTHETICAL',
          feeRatePercent: '0', annualPriceGrowthPercent: '0', annualIncomeGrowthPercent: '0', pricePolicy: 'STRICT',
        },
      });
    const s0 = mk('0');
    const s500 = mk('500');
    expect(Number(s500.totals.finalVirtualWealth)).toBeGreaterThan(Number(s0.totals.finalVirtualWealth));
    const cmp = compareGoalScenarios([
      { label: 'zero', evaluation: evaluateFinancialGoal({ simulation: s0, goal: goal({ targetAmount: '150' }) }) },
      { label: 'contrib', evaluation: evaluateFinancialGoal({ simulation: s500, goal: goal({ targetAmount: '150' }) }) },
    ]);
    expect(cmp[0]!.label).toBe('zero');
    expect(cmp[1]!.label).toBe('contrib');
  });

  it('J determinism: same inputs -> same fingerprint and totals', () => {
    const sim = simWithIncomes(['100', '200', '300']);
    const a = evaluateFinancialGoal({ simulation: sim, goal: goal() });
    const b = evaluateFinancialGoal({ simulation: sim, goal: goal() });
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.months).toEqual(b.months);
  });
});
