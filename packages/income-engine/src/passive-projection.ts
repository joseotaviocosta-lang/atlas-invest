/**
 * APP-26I — Passive income projection engine (pure, deterministic, Decimal).
 *
 * Three strictly separated layers:
 *  - REALIZED: canonical paid facts (never derived from observations);
 *  - ANNOUNCED: future events from valid sources (amounts may be unknown);
 *  - PROJECTED: statistical estimates from canonical history (never persisted,
 *    never presented as announced or paid).
 * Past-due unconfirmed and cancelled/superseded events never enter any layer
 * as value. No look-ahead: only inputs with observedAt/payment evidence
 * known at the reference date are used.
 */
import { Money, Quantity, type Currency } from '@atlas/domain';
import {
  classifyExternalIncomeStatus,
  dedupeExternalEvents,
  type ExternalIncomeEventInput,
} from './income-coverage';
import { roundDecimalHalfUp } from './identity';

export type ProjectionScenario = 'CONSERVATIVE' | 'BASE' | 'UPPER';
export type ProjectionMethod =
  | 'ANNOUNCED_FIRST'
  | 'MONTHLY_RECURRENCE'
  | 'TRAILING_12_AVERAGE'
  | 'SAME_MONTH_HISTORICAL'
  | 'INSUFFICIENT';
export type ProjectionQuality = 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT';

export interface ProjectionAssetInput {
  readonly assetId: string;
  readonly ticker: string;
  readonly currency: string;
  readonly appliedClass: string;
  readonly positionStatus: 'OPEN' | 'CLOSED' | 'UNKNOWN';
  readonly quantityNow: string | null;
  readonly unitCompatibilityUnproven?: boolean;
}

export interface ProjectionEventInput {
  readonly assetId: string;
  readonly ticker: string;
  readonly currency: string;
  readonly incomeType: string;
  readonly paymentDate: string;
  readonly netAmount: string;
  readonly amountPerUnit: string | null;
}

export interface ProjectionBuildOptions {
  readonly referenceDate: string; // YYYY-MM-DD
  readonly horizonMonths: number; // 1..24
  readonly scopeCurrency: string;
  readonly assets: readonly ProjectionAssetInput[];
  readonly historicalEvents: readonly ProjectionEventInput[]; // canonical RECEIVED, paymentDate <= referenceDate (caller enforced)
  readonly externalEvents: readonly ExternalIncomeEventInput[]; // observations (any date; engine filters as-of)
  readonly quantityAtRecord?: ReadonlyMap<string, string>; // assetId -> qty at announcement record date (for apu-only announced)
  readonly authoritativeSourceTypes: ReadonlySet<string>;
  readonly authorityTier?: (sourceType: string) => number;
}

export interface ProjectionMonthPoint {
  readonly period: string; // YYYY-MM
  readonly realized: string | null;
  readonly announced: string | null;
  readonly announcedUnknownCount: number;
  readonly projected: {
    readonly conservative: string | null;
    readonly base: string | null;
    readonly upper: string | null;
  };
  readonly coverage: string;
}

export interface ProjectionAssetResult {
  readonly assetId: string;
  readonly ticker: string;
  readonly currency: string;
  readonly appliedClass: string;
  readonly positionStatus: string;
  readonly method: ProjectionMethod;
  readonly quality: ProjectionQuality;
  readonly historicalWindow: { readonly start: string; readonly end: string; readonly coveredMonths: number; readonly paymentCount: number };
  readonly announcedKnownTotal: string;
  readonly announcedUnknownCount: number;
  readonly projectedByScenario: { readonly conservative: string | null; readonly base: string | null; readonly upper: string | null };
  readonly monthlyByScenario: readonly {
    readonly period: string;
    readonly announced: string | null;
    readonly announcedUnknown: number;
    readonly conservative: string | null;
    readonly base: string | null;
    readonly upper: string | null;
  }[];
  readonly limitations: readonly string[];
}

export interface PortfolioProjection {
  readonly currency: string;
  readonly referenceDate: string;
  readonly horizonMonths: number;
  readonly projectionStart: string;
  readonly historicalWindowStart: string;
  readonly assets: readonly ProjectionAssetResult[];
  readonly timeline: readonly ProjectionMonthPoint[];
  readonly summary: {
    readonly eligibleAssets: number;
    readonly projectedAssets: number;
    readonly insufficientAssets: number;
    readonly announcedKnownTotal: string;
    readonly announcedUnknownCount: number;
    readonly projectedTotals: { readonly conservative: string | null; readonly base: string | null; readonly upper: string | null };
    readonly realizedLast12Months: string;
    readonly coverageByQuality: Readonly<Record<ProjectionQuality, number>>;
  };
  readonly limitations: readonly string[];
}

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
function monthOf(ymd: string): string {
  return ymd.slice(0, 7);
}
function monthIndex(ym: string): number {
  return Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
}
function ymOf(idx: number): string {
  return `${String(Math.floor(idx / 12)).padStart(4, '0')}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

function percentileNearestRank(sortedAsc: readonly string[], p: number, cur: Currency): string {
  if (sortedAsc.length === 0) return '0';
  const rank = Math.max(1, Math.ceil((p / 100) * sortedAsc.length));
  void cur;
  return sortedAsc[Math.min(rank, sortedAsc.length) - 1]!;
}

/** Announced amount for one external event (total, or apu × qty-at-record). */
function announcedAmount(
  e: ExternalIncomeEventInput,
  quantityAtRecord: ReadonlyMap<string, string> | undefined,
  cur: Currency,
): string | null {
  if (e.totalAmount !== null) return e.totalAmount;
  if (e.amountPerUnit !== null && e.assetId) {
    const qty = quantityAtRecord?.get(e.assetId);
    if (qty) return roundDecimalHalfUp(mulQ(e.amountPerUnit, qty), 2);
  }
  void cur;
  return null;
}

export function buildPassiveIncomeProjection(opts: ProjectionBuildOptions): PortfolioProjection {
  const cur = opts.scopeCurrency.toUpperCase() as Currency;
  const ref = opts.referenceDate;
  const refIdx = monthIndex(ref.slice(0, 7));
  const horizon = Math.min(24, Math.max(1, Math.floor(opts.horizonMonths)));
  const startIdx = refIdx + 1;
  const histStartIdx = refIdx - 23;
  const histStart = `${ymOf(histStartIdx)}-01`;

  // ANNOUNCED layer: dedupe first (identity), classify, apply as-of filter.
  const deduped = dedupeExternalEvents(opts.externalEvents, opts.authorityTier ?? (() => 1));
  const announcedByAsset = new Map<string, { period: string; amount: string | null; event: ExternalIncomeEventInput }[]>();
  let announcedUnknownTotal = 0;
  for (const e of deduped.unique) {
    if (e.currency.toUpperCase() !== cur) continue;
    // No look-ahead: observation must be known at reference (observedAt date <= ref).
    if (e.observedAt.slice(0, 10) > ref) continue;
    const assetKey = e.assetId ?? e.ticker;
    const isForAsset = opts.assets.some((a) => a.assetId === e.assetId || a.ticker.toUpperCase() === e.ticker.toUpperCase());
    if (!isForAsset) continue;
    const status = classifyExternalIncomeStatus(e, ref);
    if (status !== 'ANNOUNCED' && status !== 'ELIGIBLE_FUTURE' && status !== 'PAYABLE') continue;
    if (!e.paymentDate || e.paymentDate.slice(0, 10) <= ref) continue;
    const amount = announcedAmount(e, opts.quantityAtRecord, cur);
    if (amount === null) announcedUnknownTotal += 1;
    const list = announcedByAsset.get(assetKey) ?? [];
    list.push({ period: monthOf(e.paymentDate), amount, event: e });
    announcedByAsset.set(assetKey, list);
  }

  const assetResults: ProjectionAssetResult[] = [];
  // Timeline realized (past months) accumulator
  const realizedByPeriod = new Map<string, string>();
  for (const ev of opts.historicalEvents) {
    if (ev.currency.toUpperCase() !== cur || ev.paymentDate > ref) continue;
    const p = monthOf(ev.paymentDate);
    realizedByPeriod.set(p, addM(realizedByPeriod.get(p) ?? '0', ev.netAmount, cur));
  }

  for (const asset of opts.assets) {
    const limitations: string[] = [];
    const hist = opts.historicalEvents.filter(
      (e) => e.assetId === asset.assetId && e.currency.toUpperCase() === cur && e.paymentDate <= ref,
    );
    const monthly = new Map<string, string>();
    for (const e of hist) {
      const p = monthOf(e.paymentDate);
      monthly.set(p, addM(monthly.get(p) ?? '0', e.netAmount, cur));
    }
    const coveredMonths24 = [...monthly.keys()].filter((m) => monthIndex(m) >= histStartIdx && monthIndex(m) <= refIdx).length;
    const monthlyValues24 = [...monthly.entries()]
      .filter(([m]) => monthIndex(m) >= histStartIdx && monthIndex(m) <= refIdx)
      .map(([, v]) => v);
    const sortedAsc = [...monthlyValues24].sort((a, b) => Money.from(a, cur).compare(Money.from(b, cur)));
    const sumWindow = (fromIdx: number, toIdx: number): string =>
      hist
        .filter((e) => monthIndex(monthOf(e.paymentDate)) >= fromIdx && monthIndex(monthOf(e.paymentDate)) <= toIdx)
        .reduce((acc, e) => addM(acc, e.netAmount, cur), '0');

    const announced = [
      ...(announcedByAsset.get(asset.assetId) ?? []),
      ...(announcedByAsset.get(asset.ticker) ?? []),
    ];
    const announcedByPeriod = new Map<string, { known: string | null; unknown: number }>();
    for (const a of announced) {
      const curB = announcedByPeriod.get(a.period) ?? { known: null, unknown: 0 };
      if (a.amount !== null) curB.known = addM(curB.known ?? '0', a.amount, cur);
      else curB.unknown += 1;
      announcedByPeriod.set(a.period, curB);
    }
    const announcedKnownTotal = announced.reduce((acc, a) => (a.amount ? addM(acc, a.amount, cur) : acc), '0');
    const announcedUnknown = announced.filter((a) => a.amount === null).length;

    // Method selection (deterministic; taxonomy never selects alone).
    let method: ProjectionMethod = 'INSUFFICIENT';
    let monthlyBase: string | null = null;
    let monthlyConservative: string | null = null;
    let monthlyUpper: string | null = null;
    let quality: ProjectionQuality = 'INSUFFICIENT';

    const unitUnproven = asset.unitCompatibilityUnproven === true;
    if (unitUnproven) limitations.push('PROJECTION_INELIGIBLE_UNIT_COMPATIBILITY_UNPROVEN');

    if (!unitUnproven && asset.positionStatus === 'OPEN') {
      const payments = hist.length;
      const covered12 = [...monthly.keys()].filter((m) => monthIndex(m) >= refIdx - 11 && monthIndex(m) <= refIdx).length;
      if (payments >= 8 && coveredMonths24 >= 12) {
        method = 'MONTHLY_RECURRENCE';
        const denom = covered12 >= 6 ? covered12 : coveredMonths24;
        const numer = covered12 >= 6 ? sumWindow(refIdx - 11, refIdx) : sumWindow(histStartIdx, refIdx);
        monthlyBase = divQ(numer, String(denom));
        quality = covered12 >= 10 ? 'HIGH' : 'MEDIUM';
      } else if (payments >= 3) {
        // Trailing-12 average month = sum(last12)/12 ALWAYS (preserves annual
        // total; dividing by covered months would annualize quarterly payers 3x).
        method = 'TRAILING_12_AVERAGE';
        const sum12 = sumWindow(refIdx - 11, refIdx);
        monthlyBase = Money.from(sum12, cur).isPositive()
          ? divQ(sum12, '12')
          : (coveredMonths24 > 0 ? divQ(sumWindow(histStartIdx, refIdx), '24') : null);
        quality = covered12 >= 10 ? 'MEDIUM' : 'LOW';
      } else if (payments >= 2) {
        // Same-month estimator exists only with >=2 prior-year observations of target months.
        method = 'SAME_MONTH_HISTORICAL';
        monthlyBase = divQ(sumWindow(histStartIdx, refIdx), String(Math.max(1, coveredMonths24)));
        quality = 'LOW';
      }
      if (announced.length > 0 && method === 'INSUFFICIENT') {
        method = 'ANNOUNCED_FIRST';
        quality = 'LOW';
      }
      if (monthlyBase !== null && sortedAsc.length >= 4) {
        const p25 = percentileNearestRank(sortedAsc, 25, cur);
        const p75 = percentileNearestRank(sortedAsc, 75, cur);
        monthlyConservative = Money.from(p25, cur).compare(Money.from(monthlyBase, cur)) < 0 ? p25 : monthlyBase;
        monthlyUpper = Money.from(p75, cur).compare(Money.from(monthlyBase, cur)) > 0 ? p75 : monthlyBase;
      } else if (monthlyBase !== null) {
        monthlyConservative = monthlyBase;
        monthlyUpper = monthlyBase;
      }
      if (announced.length > 0 && method !== 'INSUFFICIENT' && method !== 'ANNOUNCED_FIRST') {
        // Announced-covered months replace the statistical estimate for that month
        // (handled per-month below); method label reflects announced-first precedence.
        method = 'ANNOUNCED_FIRST';
      }
    } else {
      if (asset.positionStatus !== 'OPEN') limitations.push('POSITION_NOT_OPEN_AT_REFERENCE');
      if (method === 'INSUFFICIENT' && announced.length === 0) limitations.push('INSUFFICIENT_HISTORY');
    }
    if (announcedUnknown > 0) limitations.push('ANNOUNCED_AMOUNT_UNKNOWN');

    const monthlyByScenario: ProjectionAssetResult['monthlyByScenario'][number][] = [];
    let projCons = '0';
    let projBase = '0';
    let projUpper = '0';
    let anyProjected = false;
    for (let i = 0; i < horizon; i++) {
      const period = ymOf(startIdx + i);
      const ann = announcedByPeriod.get(period);
      const announcedKnown = ann ? ann.known : null;
      let cons: string | null = null;
      let base: string | null = null;
      let upper: string | null = null;
      if (!unitUnproven && asset.positionStatus === 'OPEN') {
        if (method === 'ANNOUNCED_FIRST' || monthlyBase !== null || announcedKnown !== null) {
          const residual = (scenarioMonthly: string | null): string | null => {
            if (announcedKnown !== null && Money.from(announcedKnown, cur).isPositive()) {
              if (scenarioMonthly === null) return announcedKnown;
              const diff = subM(scenarioMonthly, announcedKnown, cur);
              return Money.from(diff, cur).isNegative() ? announcedKnown : addM(announcedKnown, diff, cur);
            }
            return scenarioMonthly;
          };
          // SAME_MONTH_HISTORICAL: per-calendar-month average of prior years.
          let effBase = monthlyBase;
          let effCons = monthlyConservative;
          let effUpper = monthlyUpper;
          if (method === 'SAME_MONTH_HISTORICAL') {
            const sameMonthVals: string[] = [];
            for (const back of [12, 24]) {
              const target = ymOf(monthIndex(period) - back);
              const v = monthly.get(target);
              if (v !== undefined) sameMonthVals.push(v);
            }
            if (sameMonthVals.length > 0) {
              effBase = divQ(sameMonthVals.reduce((acc, v) => addM(acc, v, cur), '0'), String(sameMonthVals.length));
              effCons = effBase;
              effUpper = effBase;
            }
          }
          cons = residual(effCons);
          base = residual(effBase);
          upper = residual(effUpper);
          if (base === null && announcedKnown !== null) { base = announcedKnown; cons = announcedKnown; upper = announcedKnown; }
        }
      }
      if (base !== null) { anyProjected = true; projBase = addM(projBase, base, cur); }
      if (cons !== null) projCons = addM(projCons, cons, cur);
      if (upper !== null) projUpper = addM(projUpper, upper, cur);
      monthlyByScenario.push(Object.freeze({ period, announced: announcedKnown, announcedUnknown: ann?.unknown ?? 0, conservative: cons, base, upper }));
    }
    if (!anyProjected && monthlyBase === null && announcedKnownTotal === '0') quality = 'INSUFFICIENT';

    assetResults.push(
      Object.freeze({
        assetId: asset.assetId,
        ticker: asset.ticker,
        currency: cur,
        appliedClass: asset.appliedClass,
        positionStatus: asset.positionStatus,
        method,
        quality,
        historicalWindow: Object.freeze({ start: histStart, end: ref, coveredMonths: coveredMonths24, paymentCount: hist.length }),
        announcedKnownTotal,
        announcedUnknownCount: announcedUnknown,
        projectedByScenario: Object.freeze({
          conservative: anyProjected ? roundDecimalHalfUp(projCons, 2) : null,
          base: anyProjected ? roundDecimalHalfUp(projBase, 2) : null,
          upper: anyProjected ? roundDecimalHalfUp(projUpper, 2) : null,
        }),
        monthlyByScenario: Object.freeze(monthlyByScenario),
        limitations: Object.freeze(limitations),
      }),
    );
  }

  // Timeline: past 12 months realized (from canonical) + horizon months.
  const timeline: ProjectionMonthPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const period = ymOf(refIdx - i);
    timeline.push(Object.freeze({
      period,
      realized: realizedByPeriod.get(period) ?? null,
      announced: null,
      announcedUnknownCount: 0,
      projected: { conservative: null, base: null, upper: null },
      coverage: 'REALIZED_WINDOW',
    }));
  }
  for (let i = 0; i < horizon; i++) {
    const period = ymOf(startIdx + i);
    let ann: string | null = null;
    let annUnknown = 0;
    let cons: string | null = null;
    let base: string | null = null;
    let upper: string | null = null;
    for (const a of assetResults) {
      const m = a.monthlyByScenario.find((x) => x.period === period);
      if (!m) continue;
      if (m.announced !== null) ann = addM(ann ?? '0', m.announced, cur);
      if (m.base !== null) base = addM(base ?? '0', m.base, cur);
      if (m.conservative !== null) cons = addM(cons ?? '0', m.conservative, cur);
      if (m.upper !== null) upper = addM(upper ?? '0', m.upper, cur);
    }
    annUnknown = assetResults.reduce((s, a) => s + (a.monthlyByScenario.find((x) => x.period === period)?.announcedUnknown ?? 0), 0);
    timeline.push(Object.freeze({
      period,
      realized: null,
      announced: ann,
      announcedUnknownCount: annUnknown,
      projected: Object.freeze({
        conservative: cons !== null ? roundDecimalHalfUp(cons, 2) : null,
        base: base !== null ? roundDecimalHalfUp(base, 2) : null,
        upper: upper !== null ? roundDecimalHalfUp(upper, 2) : null,
      }),
      coverage: base === null && ann === null ? 'INSUFFICIENT' : 'PROJECTED',
    }));
  }

  const realized12 = hist12Sum(opts.historicalEvents, cur, refIdx);
  const projectedAssets = assetResults.filter((a) => a.projectedByScenario.base !== null).length;
  const coverageByQuality: Record<ProjectionQuality, number> = { HIGH: 0, MEDIUM: 0, LOW: 0, INSUFFICIENT: 0 };
  for (const a of assetResults) coverageByQuality[a.quality] += 1;
  const sumScenario = (key: 'conservative' | 'base' | 'upper'): string | null => {
    const vals = assetResults.map((a) => a.projectedByScenario[key]).filter((v): v is string => v !== null);
    return vals.length ? roundDecimalHalfUp(vals.reduce((acc, v) => addM(acc, v, cur), '0'), 2) : null;
  };

  return Object.freeze({
    currency: cur,
    referenceDate: ref,
    horizonMonths: horizon,
    projectionStart: ymOf(startIdx),
    historicalWindowStart: histStart,
    assets: Object.freeze(assetResults),
    timeline: Object.freeze(timeline),
    summary: Object.freeze({
      eligibleAssets: assetResults.length,
      projectedAssets,
      insufficientAssets: assetResults.length - projectedAssets,
      announcedKnownTotal: roundDecimalHalfUp(
        assetResults.reduce((acc, a) => addM(acc, a.announcedKnownTotal, cur), '0'),
        2,
      ),
      announcedUnknownCount: announcedUnknownTotal,
      projectedTotals: Object.freeze({
        conservative: sumScenario('conservative'),
        base: sumScenario('base'),
        upper: sumScenario('upper'),
      }),
      realizedLast12Months: roundDecimalHalfUp(realized12, 2),
      coverageByQuality: Object.freeze(coverageByQuality),
    }),
    limitations: Object.freeze([
      'PROJECTIONS_ARE_ESTIMATES_NOT_ANNOUNCED_OR_PAID',
      ...(announcedUnknownTotal > 0 ? ['ANNOUNCED_AMOUNTS_PARTIALLY_UNKNOWN'] : []),
    ]),
  });
}

export interface BacktestResult {
  readonly referenceDate: string;
  readonly horizonMonths: number;
  readonly points: number;
  readonly mae: string | null;
  readonly bias: string | null;
  readonly mapePercent: string | null;
  readonly mapePoints: number;
}

/**
 * No-look-ahead backtest: builds the projection using ONLY inputs known at
 * `referenceDate` (historical events <= ref, observations observedAt <= ref),
 * then compares BASE monthly totals against canonical paid in the horizon.
 * MAPE computed only over points with actual > 0 (guarded).
 */
export function backtestProjection(input: {
  readonly referenceDate: string;
  readonly horizonMonths: number;
  readonly scopeCurrency: string;
  readonly assets: readonly ProjectionAssetInput[];
  readonly allHistoricalEvents: readonly ProjectionEventInput[];
  readonly externalEvents: readonly ExternalIncomeEventInput[];
  readonly quantityAtRecord?: ReadonlyMap<string, string>;
  readonly authoritativeSourceTypes: ReadonlySet<string>;
}): BacktestResult {
  const cur = input.scopeCurrency.toUpperCase() as Currency;
  const ref = input.referenceDate;
  const histOnly = input.allHistoricalEvents.filter((e) => e.paymentDate <= ref);
  const proj = buildPassiveIncomeProjection({
    referenceDate: ref,
    horizonMonths: input.horizonMonths,
    scopeCurrency: cur,
    assets: input.assets,
    historicalEvents: histOnly,
    externalEvents: input.externalEvents.filter((e) => e.observedAt.slice(0, 10) <= ref),
    quantityAtRecord: input.quantityAtRecord,
    authoritativeSourceTypes: input.authoritativeSourceTypes,
  });
  const refIdx = monthIndex(ref.slice(0, 7));
  let absSum = '0';
  let biasSum = '0';
  let mapeSum = '0';
  let points = 0;
  let mapePoints = 0;
  for (let i = 0; i < input.horizonMonths; i++) {
    const period = ymOf(refIdx + 1 + i);
    const actual = input.allHistoricalEvents
      .filter((e) => e.currency.toUpperCase() === cur && monthOf(e.paymentDate) === period)
      .reduce((acc, e) => addM(acc, e.netAmount, cur), '0');
    const projected = proj.timeline.find((t) => t.period === period)?.projected.base;
    if (projected === null || projected === undefined) continue;
    const err = subM(projected, actual, cur);
    const absErr = Money.from(err, cur).isNegative() ? Money.from(err, cur).negate().amount : err;
    absSum = addM(absSum, absErr, cur);
    biasSum = addM(biasSum, err, cur);
    points += 1;
    if (Money.from(actual, cur).isPositive()) {
      const pct = mulQ(divQ(absErr, actual), '100');
      mapeSum = addM(mapeSum, pct, cur);
      mapePoints += 1;
    }
  }
  return Object.freeze({
    referenceDate: ref,
    horizonMonths: input.horizonMonths,
    points,
    mae: points > 0 ? roundDecimalHalfUp(divQ(absSum, String(points)), 2) : null,
    bias: points > 0 ? roundDecimalHalfUp(divQ(biasSum, String(points)), 2) : null,
    mapePercent: mapePoints > 0 ? roundDecimalHalfUp(divQ(mapeSum, String(mapePoints)), 4) : null,
    mapePoints,
  });
}

function hist12Sum(events: readonly ProjectionEventInput[], cur: Currency, refIdx: number): string {
  return events
    .filter((e) => e.currency.toUpperCase() === cur && monthIndex(monthOf(e.paymentDate)) >= refIdx - 11 && monthIndex(monthOf(e.paymentDate)) <= refIdx)
    .reduce((acc, e) => addM(acc, e.netAmount, cur), '0');
}
