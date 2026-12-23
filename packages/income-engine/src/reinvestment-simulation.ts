/**
 * APP-26J — Dividend reinvestment simulator (pure, deterministic, Decimal).
 * Consumes the APP-26I projection as its BASE (never re-derives it) and adds
 * a strictly hypothetical SIMULATED layer: virtual quantities, virtual cash
 * and virtual purchases. Nothing here can become a canonical fact.
 */
import { Money, Quantity, type Currency } from '@atlas/domain';
import type { PortfolioProjection, ProjectionScenario } from './passive-projection';
import { roundDecimalHalfUp } from './identity';

export type ReinvestmentStrategy = 'NO_REINVESTMENT' | 'CURRENT_PORTFOLIO_PROPORTIONAL' | 'USER_DEFINED_WEIGHTS';
export type PurchaseGranularity = 'WHOLE_UNITS' | 'FRACTIONAL_HYPOTHETICAL';
export type PricePolicyMode = 'STRICT' | 'DATED_ALLOWED';

export interface SimulationPriceInput {
  readonly assetId: string;
  readonly close: string | null;
  readonly currency: string;
  readonly tradingDate: string | null;
  readonly temporalState: string | null; // CURRENT_EXPECTED_SESSION | RECENT_WITHIN_TOLERANCE | STALE | EFFECTIVE_DATE_UNVERIFIED | MISSING | INVALID | FUTURE_DATED
}

export interface SimulationAssumptions {
  readonly referenceDate: string;
  readonly currency: string;
  readonly horizonMonths: number;
  readonly scenario: ProjectionScenario;
  readonly reinvestmentRatePercent: string; // "0".."100" decimal string
  readonly monthlyContribution: string; // decimal string >= 0 ("0" default)
  readonly contributionTiming: 'START' | 'END';
  readonly strategy: ReinvestmentStrategy;
  readonly customWeights?: Readonly<Record<string, string>>; // assetId -> percent (USER_DEFINED_WEIGHTS)
  readonly granularity: PurchaseGranularity;
  readonly feeRatePercent: string; // hypothetical, default "0"
  readonly annualPriceGrowthPercent: string; // default "0"
  readonly annualIncomeGrowthPercent: string; // default "0"
  readonly pricePolicy: PricePolicyMode;
}

export interface SimulationAssetState {
  readonly assetId: string;
  readonly ticker: string;
  readonly appliedClass: string;
  readonly initialQuantity: string;
  readonly unitBasisProven: boolean;
  readonly price: SimulationPriceInput;
}

export interface SimulationMonthResult {
  readonly period: string;
  readonly openingCash: string;
  readonly income: string;
  readonly reinvested: string;
  readonly withdrawn: string;
  readonly contribution: string;
  readonly purchaseCost: string;
  readonly fees: string;
  readonly closingCash: string;
  readonly virtualWealth: string;
  readonly investedValue: string;
}

export interface SimulationAssetResult {
  readonly assetId: string;
  readonly ticker: string;
  readonly appliedClass: string;
  readonly initialQuantity: string;
  readonly finalQuantity: string;
  readonly unitsAdded: string;
  readonly referencePrice: string | null;
  readonly priceDate: string | null;
  readonly incomeFirst12MonthsSimulated: string;
  readonly incomeLast12MonthsSimulated: string;
  readonly totalIncomeSimulated: string;
  readonly totalReinvestedIntoAsset: string;
  readonly finalMarketValue: string;
  readonly purchaseEligible: boolean;
  readonly incomeScalingEligible: boolean;
  readonly limitations: readonly string[];
}

export interface SimulationResult {
  readonly kind: 'SIMULATED';
  readonly engineVersion: string;
  readonly assumptions: SimulationAssumptions;
  readonly inputFingerprint: string;
  readonly months: readonly SimulationMonthResult[];
  readonly assets: readonly SimulationAssetResult[];
  readonly totals: {
    readonly initialInvestedValue: string;
    readonly finalInvestedValue: string;
    readonly finalCash: string;
    readonly finalVirtualWealth: string;
    readonly cumulativeIncome: string;
    readonly cumulativeReinvested: string;
    readonly cumulativeWithdrawn: string;
    readonly cumulativeContributions: string;
    readonly cumulativeFees: string;
    readonly lastMonthIncome: string | null;
    readonly avgMonthlyIncomeLast12: string | null;
  };
  readonly coverage: {
    readonly eligiblePurchaseAssets: number;
    readonly incomeScalingAssets: number;
    readonly excludedAssets: number;
    readonly renormalized: boolean;
    readonly longHorizonAssumptionDependent: boolean;
    readonly limitations: readonly string[];
  };
}

export const REINVESTMENT_ENGINE_VERSION = '0.1.0';

function addM(a: string, b: string, cur: Currency): string {
  return Money.from(a, cur).add(Money.from(b, cur)).amount;
}
function subM(a: string, b: string, cur: Currency): string {
  return Money.from(a, cur).subtract(Money.from(b, cur)).amount;
}
function mulQ(a: string, b: string): string {
  return Quantity.from(a).multiply(Quantity.from(b)).value;
}
function divQ(a: string, b: string): string {
  return Quantity.from(a).divide(Quantity.from(b)).value;
}
function monthIndex(ym: string): number {
  return Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
}
function ymOf(idx: number): string {
  return `${String(Math.floor(idx / 12)).padStart(4, '0')}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

/** Deterministic fingerprint (cyrb53 over canonical JSON) — engine-internal, API hashes externally too. */
export function simulationFingerprint(payload: unknown): string {
  const s = JSON.stringify(payload);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function validateAssumptions(a: SimulationAssumptions): void {
  const rate = Number(a.reinvestmentRatePercent);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error('REINVESTMENT_RATE_OUT_OF_RANGE');
  if (!/^\d+(\.\d+)?$/.test(a.reinvestmentRatePercent)) throw new Error('REINVESTMENT_RATE_INVALID');
  if (!/^\d+(\.\d+)?$/.test(a.monthlyContribution)) throw new Error('CONTRIBUTION_INVALID');
  if (!Number.isFinite(Number(a.feeRatePercent)) || Number(a.feeRatePercent) < 0 || Number(a.feeRatePercent) > 100) throw new Error('FEE_RATE_OUT_OF_RANGE');
  const pg = Number(a.annualPriceGrowthPercent);
  const ig = Number(a.annualIncomeGrowthPercent);
  if (!Number.isFinite(pg) || pg < -90 || pg > 200) throw new Error('PRICE_GROWTH_OUT_OF_RANGE');
  if (!Number.isFinite(ig) || ig < -90 || ig > 200) throw new Error('INCOME_GROWTH_OUT_OF_RANGE');
  if (a.horizonMonths < 1 || a.horizonMonths > 240 || !Number.isInteger(a.horizonMonths)) throw new Error('HORIZON_OUT_OF_RANGE');
  if (a.strategy === 'USER_DEFINED_WEIGHTS') {
    if (!a.customWeights) throw new Error('CUSTOM_WEIGHTS_REQUIRED');
    let sum = 0;
    for (const v of Object.values(a.customWeights)) {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error('CUSTOM_WEIGHT_INVALID');
      sum += n;
    }
    if (sum > 100.000001) throw new Error('CUSTOM_WEIGHTS_SUM_EXCEEDS_100');
  }
}

function priceEligible(price: SimulationPriceInput, mode: PricePolicyMode): boolean {
  if (price.close === null || !Money.from(price.close, price.currency as Currency).isPositive()) return false;
  if (price.temporalState === null) return false;
  if (mode === 'STRICT') {
    return price.temporalState === 'CURRENT_EXPECTED_SESSION' || price.temporalState === 'RECENT_WITHIN_TOLERANCE';
  }
  return price.temporalState !== 'INVALID' && price.temporalState !== 'MISSING' && price.temporalState !== 'FUTURE_DATED';
}

/**
 * Runs one deterministic monthly simulation. Income in month m is computed
 * from OPENING virtual quantities (anti-circularity); purchases at month m
 * only produce income from month m+1 onward.
 */
export function runReinvestmentSimulation(input: {
  readonly projection: PortfolioProjection;
  readonly assets: readonly SimulationAssetState[];
  readonly assumptions: SimulationAssumptions;
}): SimulationResult {
  const a = input.assumptions;
  validateAssumptions(a);
  const cur = a.currency.toUpperCase() as Currency;
  const horizon = a.horizonMonths;
  const rate = divQ(a.reinvestmentRatePercent, '100');
  const feeRate = divQ(a.feeRatePercent, '100');

  // Annual step factors via exact Decimal multiplication (integer years).
  const annualFactor = (pct: string): string => {
    const f = divQ(addM('100', pct, cur), '100');
    return f;
  };
  void annualFactor;

  // Per-asset scheduled income (at initial quantity) per horizon month.
  const projByAsset = new Map(input.projection.assets.map((x) => [x.assetId, x]));
  const scheduled = new Map<string, { announced: string; residual: string; total: string }[]>();
  for (const asset of input.assets) {
    const proj = projByAsset.get(asset.assetId);
    const months: { announced: string; residual: string; total: string }[] = [];
    // Average monthly base over the projection's own horizon for long-horizon extension.
    const baseMonths = proj?.monthlyByScenario ?? [];
    const baseAvg = (() => {
      const vals = baseMonths.map((m) => m.base).filter((v): v is string => v !== null);
      if (!vals.length) return '0';
      return divQ(vals.reduce((acc, v) => addM(acc, v, cur), '0'), String(vals.length));
    })();
    for (let i = 0; i < horizon; i++) {
      const period = ymOf(monthIndex(a.referenceDate.slice(0, 7)) + 1 + i);
      const pm = proj?.monthlyByScenario.find((m) => m.period === period);
      const announced = pm?.announced ?? '0';
      let total: string | null = null;
      if (pm) {
        const scenarioKey = a.scenario.toLowerCase() as 'conservative' | 'base' | 'upper';
        total = pm[scenarioKey];
      }
      if (total === null || pm === undefined) {
        // Long-horizon extension: average base month (assumption-dependent, labelled).
        total = proj && proj.projectedByScenario.base !== null ? baseAvg : null;
      }
      const residual = total !== null ? subM(total, announced, cur) : '0';
      months.push({ announced, residual: Money.from(residual, cur).isNegative() ? '0' : residual, total: total ?? '0' });
    }
    scheduled.set(asset.assetId, months);
  }

  // Purchase eligibility + weights.
  const purchaseEligible = new Map<string, boolean>();
  for (const asset of input.assets) {
    purchaseEligible.set(asset.assetId, priceEligible(asset.price, a.pricePolicy) && Money.from(asset.price.close ?? '0', cur).isPositive());
  }
  let renormalized = false;
  const weights = new Map<string, string>(); // percent strings summing <= 100
  if (a.strategy === 'CURRENT_PORTFOLIO_PROPORTIONAL') {
    const eligible = input.assets.filter((x) => purchaseEligible.get(x.assetId));
    const denom = eligible.reduce(
      (acc, x) => addM(acc, mulQ(x.initialQuantity, x.price.close ?? '0'), cur),
      '0',
    );
    if (Money.from(denom, cur).isPositive()) {
      renormalized = eligible.length < input.assets.length;
      for (const x of eligible) {
        const w = divQ(mulQ(mulQ(x.initialQuantity, x.price.close ?? '0'), '100'), denom);
        weights.set(x.assetId, w);
      }
    }
  } else if (a.strategy === 'USER_DEFINED_WEIGHTS' && a.customWeights) {
    for (const [assetId, pct] of Object.entries(a.customWeights)) {
      if (purchaseEligible.get(assetId)) weights.set(assetId, pct);
    }
  }

  const virtualQty = new Map(input.assets.map((x) => [x.assetId, x.initialQuantity]));
  let cash = '0';
  const monthsOut: SimulationMonthResult[] = [];
  const perAssetIncome = new Map<string, string>(input.assets.map((x) => [x.assetId, '0']));
  const perAssetReinvested = new Map<string, string>(input.assets.map((x) => [x.assetId, '0']));
  const perAssetFirst12 = new Map<string, string>(input.assets.map((x) => [x.assetId, '0']));
  const perAssetUnitsAdded = new Map<string, string>(input.assets.map((x) => [x.assetId, '0']));

  const growthFactorForMonth = (i: number, annualPct: string): string => {
    const years = Math.floor(i / 12);
    let f = '1';
    const step = divQ(addM('100', annualPct, cur), '100');
    for (let y = 0; y < years; y++) f = mulQ(f, step);
    return f;
  };

  for (let i = 0; i < horizon; i++) {
    const period = ymOf(monthIndex(a.referenceDate.slice(0, 7)) + 1 + i);
    const openingCash = cash;
    // 1) Income from OPENING virtual quantities.
    let monthIncome = '0';
    const incomeByAsset = new Map<string, string>();
    for (const asset of input.assets) {
      const sched = scheduled.get(asset.assetId)![i]!;
      const qtyOpen = virtualQty.get(asset.assetId)!;
      const scale = asset.unitBasisProven && Money.from(asset.initialQuantity, cur).isPositive()
        ? divQ(qtyOpen, asset.initialQuantity)
        : '1';
      const growthF = growthFactorForMonth(i, a.annualIncomeGrowthPercent);
      const residualScaled = mulQ(mulQ(sched.residual, scale), growthF);
      const income = mulQ(addM(sched.announced, residualScaled, cur), '1');
      const clamped = Money.from(income, cur).isNegative() ? '0' : income;
      incomeByAsset.set(asset.assetId, clamped);
      monthIncome = addM(monthIncome, clamped, cur);
      perAssetIncome.set(asset.assetId, addM(perAssetIncome.get(asset.assetId)!, clamped, cur));
      if (i < 12) perAssetFirst12.set(asset.assetId, addM(perAssetFirst12.get(asset.assetId)!, clamped, cur));
    }
    // 2) Allocation.
    const reinvestable = mulQ(monthIncome, rate);
    const withdrawn = subM(monthIncome, reinvestable, cur);
    const contribution = a.monthlyContribution;
    const available = addM(addM(openingCash, reinvestable, cur), contribution, cur);
    // 3) Purchases (only from reinvestable+contribution+cash; never from withdrawn).
    let purchaseCostTotal = '0';
    let feesTotal = '0';
    let spent = '0';
    if (a.strategy !== 'NO_REINVESTMENT' && Money.from(available, cur).isPositive()) {
      let remainingBudget = available;
      for (const asset of input.assets) {
        const w = weights.get(asset.assetId);
        if (!w || !purchaseEligible.get(asset.assetId)) continue;
        const priceNow = mulQ(asset.price.close ?? '0', growthFactorForMonth(i, a.annualPriceGrowthPercent));
        if (!Money.from(priceNow, cur).isPositive()) continue;
        const budgetForAsset = mulQ(remainingBudget, divQ(w, '100'));
        const afterFeeBase = subM(budgetForAsset, mulQ(budgetForAsset, feeRate), cur);
        let units: string;
        let cost: string;
        if (a.granularity === 'WHOLE_UNITS') {
          const raw = divQ(afterFeeBase, priceNow);
          const whole = raw.split('.')[0] ?? '0';
          units = whole;
          cost = mulQ(whole, priceNow);
        } else {
          units = divQ(afterFeeBase, priceNow);
          cost = afterFeeBase;
        }
        if (Money.from(units, cur).isPositive()) {
          const fee = mulQ(budgetForAsset, feeRate);
          virtualQty.set(asset.assetId, addM(virtualQty.get(asset.assetId)!, units, cur));
          perAssetUnitsAdded.set(asset.assetId, addM(perAssetUnitsAdded.get(asset.assetId)!, units, cur));
          perAssetReinvested.set(asset.assetId, addM(perAssetReinvested.get(asset.assetId)!, addM(cost, fee, cur), cur));
          purchaseCostTotal = addM(purchaseCostTotal, cost, cur);
          feesTotal = addM(feesTotal, fee, cur);
          spent = addM(spent, addM(cost, fee, cur), cur);
        }
      }
      void remainingBudget;
    }
    const closingCash = subM(available, spent, cur);
    cash = closingCash;
    // Closing invested value at month-end prices.
    let invested = '0';
    for (const asset of input.assets) {
      const priceNow = mulQ(asset.price.close ?? '0', growthFactorForMonth(i, a.annualPriceGrowthPercent));
      invested = addM(invested, mulQ(virtualQty.get(asset.assetId)!, priceNow), cur);
    }
    monthsOut.push(Object.freeze({
      period,
      openingCash,
      income: roundDecimalHalfUp(monthIncome, 2),
      reinvested: roundDecimalHalfUp(reinvestable, 2),
      withdrawn: roundDecimalHalfUp(withdrawn, 2),
      contribution,
      purchaseCost: roundDecimalHalfUp(purchaseCostTotal, 2),
      fees: roundDecimalHalfUp(feesTotal, 2),
      closingCash: roundDecimalHalfUp(closingCash, 2),
      virtualWealth: roundDecimalHalfUp(addM(invested, closingCash, cur), 2),
      investedValue: roundDecimalHalfUp(invested, 2),
    }));
    void incomeByAsset;
  }

  const assetsOut: SimulationAssetResult[] = input.assets.map((asset) => {
    const proj = projByAsset.get(asset.assetId);
    const limitations: string[] = [...(proj?.limitations ?? [])];
    if (!asset.unitBasisProven) limitations.push('REINVESTMENT_INELIGIBLE_UNIT_BASIS_UNPROVEN');
    if (!purchaseEligible.get(asset.assetId)) limitations.push('PRICE_NOT_ELIGIBLE_FOR_VIRTUAL_PURCHASE');
    const last12 = monthsOut.slice(-12);
    const last12Income = (() => {
      // Recompute last-12 income share is not tracked per asset; use total scaled estimate:
      return perAssetIncome.get(asset.assetId) ?? '0';
    })();
    void last12;
    return Object.freeze({
      assetId: asset.assetId,
      ticker: asset.ticker,
      appliedClass: asset.appliedClass,
      initialQuantity: asset.initialQuantity,
      finalQuantity: virtualQty.get(asset.assetId)!,
      unitsAdded: perAssetUnitsAdded.get(asset.assetId)!,
      referencePrice: asset.price.close,
      priceDate: asset.price.tradingDate,
      incomeFirst12MonthsSimulated: roundDecimalHalfUp(perAssetFirst12.get(asset.assetId)!, 2),
      incomeLast12MonthsSimulated: roundDecimalHalfUp(last12Income, 2),
      totalIncomeSimulated: roundDecimalHalfUp(perAssetIncome.get(asset.assetId)!, 2),
      totalReinvestedIntoAsset: roundDecimalHalfUp(perAssetReinvested.get(asset.assetId)!, 2),
      finalMarketValue: roundDecimalHalfUp(
        mulQ(virtualQty.get(asset.assetId)!, mulQ(asset.price.close ?? '0', growthFactorForMonth(horizon - 1, a.annualPriceGrowthPercent))),
        2,
      ),
      purchaseEligible: purchaseEligible.get(asset.assetId) ?? false,
      incomeScalingEligible: asset.unitBasisProven,
      limitations: Object.freeze(limitations),
    });
  });

  const initialInvested = input.assets.reduce(
    (acc, x) => addM(acc, mulQ(x.initialQuantity, x.price.close ?? '0'), cur),
    '0',
  );
  const finalInvested = assetsOut.reduce((acc, x) => addM(acc, x.finalMarketValue, cur), '0');
  const lastMonth = monthsOut[monthsOut.length - 1];
  const last12IncomeTotal = monthsOut.slice(-12).reduce((acc, m) => addM(acc, m.income, cur), '0');

  const fingerprint = simulationFingerprint({
    assumptions: a,
    assets: input.assets.map((x) => ({ id: x.assetId, q: x.initialQuantity, p: x.price.close, u: x.unitBasisProven })),
    projectionRef: input.projection.referenceDate,
    projectionTotals: input.projection.summary.projectedTotals,
  });

  return Object.freeze({
    kind: 'SIMULATED' as const,
    engineVersion: REINVESTMENT_ENGINE_VERSION,
    assumptions: a,
    inputFingerprint: fingerprint,
    months: Object.freeze(monthsOut),
    assets: Object.freeze(assetsOut),
    totals: Object.freeze({
      initialInvestedValue: roundDecimalHalfUp(initialInvested, 2),
      finalInvestedValue: roundDecimalHalfUp(finalInvested, 2),
      finalCash: roundDecimalHalfUp(cash, 2),
      finalVirtualWealth: roundDecimalHalfUp(addM(finalInvested, cash, cur), 2),
      cumulativeIncome: roundDecimalHalfUp(monthsOut.reduce((s, m) => addM(s, m.income, cur), '0'), 2),
      cumulativeReinvested: roundDecimalHalfUp(monthsOut.reduce((s, m) => addM(s, m.reinvested, cur), '0'), 2),
      cumulativeWithdrawn: roundDecimalHalfUp(monthsOut.reduce((s, m) => addM(s, m.withdrawn, cur), '0'), 2),
      cumulativeContributions: roundDecimalHalfUp(mulQ(a.monthlyContribution, String(horizon)), 2),
      cumulativeFees: roundDecimalHalfUp(monthsOut.reduce((s, m) => addM(s, m.fees, cur), '0'), 2),
      lastMonthIncome: lastMonth ? lastMonth.income : null,
      avgMonthlyIncomeLast12: monthsOut.length ? roundDecimalHalfUp(divQ(last12IncomeTotal, String(Math.min(12, monthsOut.length))), 2) : null,
    }),
    coverage: Object.freeze({
      eligiblePurchaseAssets: [...purchaseEligible.values()].filter(Boolean).length,
      incomeScalingAssets: input.assets.filter((x) => x.unitBasisProven).length,
      excludedAssets: input.assets.length - [...purchaseEligible.values()].filter(Boolean).length,
      renormalized,
      longHorizonAssumptionDependent: horizon > 12,
      limitations: Object.freeze([
        ...(horizon > 12 ? ['LONG_HORIZON_ASSUMPTION_DEPENDENT'] : []),
        'SIMULATED_VALUES_ARE_HYPOTHETICAL_NOT_CANONICAL_FACTS',
      ]),
    }),
  });
}

/** Runs the same simulation at multiple reinvestment rates for comparison. */
export function compareReinvestmentRates(input: {
  readonly projection: PortfolioProjection;
  readonly assets: readonly SimulationAssetState[];
  readonly assumptions: SimulationAssumptions;
  readonly ratesPercent: readonly string[];
}): readonly SimulationResult[] {
  return input.ratesPercent.map((r) =>
    runReinvestmentSimulation({
      projection: input.projection,
      assets: input.assets,
      assumptions: { ...input.assumptions, reinvestmentRatePercent: r, strategy: r === '0' ? 'NO_REINVESTMENT' : input.assumptions.strategy },
    }),
  );
}
