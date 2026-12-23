/**
 * APP-26F — Pure read-only income analytics over canonical projected events.
 * Deterministic, zero I/O, exact Decimal.js via Money/Quantity value objects.
 * Received means productStatus RECEIVED only; provisioned/candidates never
 * enter received totals. Unknown is null, never zero. No FX, no forecasting.
 */
import { Currency, Money, Quantity } from '@atlas/domain';
import {
  deriveSourceCoverageRangesFromEvents,
  resolveMonthCoverageQuality,
  resolveTtmCoverageQuality,
} from './coverage';
import { roundDecimalHalfUp } from './identity';
import type {
  AnalyticsMonthPoint,
  AnalyticsRankingRow,
  AnalyticsRegularityRow,
  AnalyticsReturnIndicator,
  AnalyticsYearPoint,
  CanonicalIncomeEvent,
  IncomeAnalytics,
  IncomeAnalyticsOptions,
  IncomeDataQualityStatus,
} from './types';

function addM(a: string, b: string, cur: Currency): string {
  return Money.from(a, cur).add(Money.from(b, cur)).amount;
}
function subM(a: string, b: string, cur: Currency): string {
  return Money.from(a, cur).subtract(Money.from(b, cur)).amount;
}
function divQ(num: string, den: string): string {
  return Quantity.from(num).divide(Quantity.from(den)).value;
}
function mulQ(a: string, b: string): string {
  return Quantity.from(a).multiply(Quantity.from(b)).value;
}
function fmtYM(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}
function ymToIndex(ym: string): number {
  return Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
}
function indexToYmd(idx: number): { year: number; month: number } {
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}
function monthDiff(aYmd: string, bYmd: string): number {
  const a = ymToIndex(aYmd.slice(0, 7));
  const b = ymToIndex(bYmd.slice(0, 7));
  return b - a;
}

/** Percentage string (4dp HALF_UP) or null when denominator is zero/unknown. */
export function sharePercentOf(partNet: string, totalNet: string): string | null {
  if (Money.from(totalNet, 'BRL' as Currency).isZero()) return null;
  return roundDecimalHalfUp(mulQ(divQ(partNet, totalNet), '100'), 4);
}

const CLASS_LABELS: Record<string, string> = {
  STOCK: 'Ações',
  FII: 'Fundos imobiliários',
  FIAGRO: 'FIAGROs',
  FI_INFRA: 'FI-Infra — Fundos de Infraestrutura',
  ETF: 'ETFs',
  BDR: 'BDRs',
  FIXED_INCOME: 'Renda fixa',
  TREASURY: 'Tesouro',
  FUND: 'Fundos',
  CASH: 'Caixa',
  NOT_CLASSIFIED: 'Não classificados',
};
const TYPE_LABELS: Record<string, string> = {
  DIVIDEND: 'Dividendos',
  JCP: 'Juros sobre capital próprio',
  FII_INCOME: 'Rendimentos de FII',
  OTHER: 'Outros',
};

export function buildIncomeAnalytics(opts: IncomeAnalyticsOptions): IncomeAnalytics {
  const cur = (opts.scopeCurrency ?? 'BRL').toUpperCase() as Currency;
  const refMonth = opts.referenceDate.slice(0, 7);
  const fromMonth = opts.periodFrom.slice(0, 7);
  const toMonth = opts.periodTo.slice(0, 7);

  let excludedForeign = 0;
  const inScope: CanonicalIncomeEvent[] = [];
  for (const e of opts.events) {
    if (e.productStatus === null || e.status === 'CANCELLED') continue;
    if (e.currency !== cur) {
      excludedForeign += 1;
      continue;
    }
    inScope.push(e);
  }
  const receivedAll = inScope.filter((e) => e.productStatus === 'RECEIVED' && e.paymentDate !== null);
  const provisionedAll = inScope.filter((e) => e.productStatus === 'PROVISIONED');
  const coverageCtx = {
    scopeCurrency: cur,
    receivedEvents: receivedAll,
    sourceCoverageRanges: deriveSourceCoverageRangesFromEvents(inScope, cur),
  };
  const monthQuality = (comp: string): IncomeDataQualityStatus => resolveMonthCoverageQuality(comp, coverageCtx);

  const inPeriod = (e: CanonicalIncomeEvent): boolean =>
    e.paymentDate !== null && e.paymentDate >= opts.periodFrom && e.paymentDate <= opts.periodTo;
  const received = receivedAll.filter(inPeriod);

  const sumNet = (list: readonly CanonicalIncomeEvent[]): string =>
    list.reduce((acc, e) => addM(acc, e.netAmount, cur), '0');

  const totalReceivedNet = sumNet(received);

  // Monthly series (competence-aligned, period bounds by month)
  const startIdx = ymToIndex(fromMonth);
  const endIdx = ymToIndex(toMonth);
  const monthlySeries: AnalyticsMonthPoint[] = [];
  let cumulative = '0';
  let completeMonths = 0;
  let partialMonths = 0;
  let insufficientMonths = 0;
  for (let idx = startIdx; idx <= endIdx; idx++) {
    const { year, month } = indexToYmd(idx);
    const comp = fmtYM(year, month);
    const inMonth = received.filter((e) => e.paymentDate!.startsWith(comp));
    const net = sumNet(inMonth);
    cumulative = addM(cumulative, net, cur);
    const q = monthQuality(comp);
    if (q === 'COMPLETE') completeMonths += 1;
    else if (q === 'PARTIAL') partialMonths += 1;
    else insufficientMonths += 1;
    monthlySeries.push(
      Object.freeze({
        competence: comp,
        receivedNet: net,
        cumulativeReceivedNet: cumulative,
        paymentCount: inMonth.length,
        payingAssetsCount: new Set(inMonth.map((e) => e.assetId)).size,
        dataQuality: q,
      }),
    );
  }
  const totalMonths = monthlySeries.length;

  // Monthly average semantics
  const covered = monthlySeries.filter((m) => m.dataQuality !== 'INSUFFICIENT_DATA').length;
  let monthlyAverage: IncomeAnalytics['monthlyAverage'];
  if (totalMonths > 0 && completeMonths === totalMonths) {
    monthlyAverage = {
      kind: 'COMPLETE_AVERAGE',
      value: roundDecimalHalfUp(divQ(totalReceivedNet, String(totalMonths)), 2),
      denominatorMonths: totalMonths,
      coveredMonths: covered,
      totalMonthsInPeriod: totalMonths,
      reasonCode: null,
      formula: 'total recebido do período / número de meses do período (todos com cobertura completa)',
    };
  } else if (covered > 0) {
    monthlyAverage = {
      kind: 'REGISTERED_AVERAGE',
      value: roundDecimalHalfUp(divQ(totalReceivedNet, String(covered)), 2),
      denominatorMonths: covered,
      coveredMonths: covered,
      totalMonthsInPeriod: totalMonths,
      reasonCode: 'PARTIAL_COVERAGE_REGISTERED_AVERAGE',
      formula: 'total recebido registrado / meses com cobertura observada (parcial ou completa); NÃO é renda mensal real nem projeção',
    };
  } else {
    monthlyAverage = {
      kind: 'UNAVAILABLE',
      value: null,
      denominatorMonths: 0,
      coveredMonths: 0,
      totalMonthsInPeriod: totalMonths,
      reasonCode: 'INSUFFICIENT_COVERAGE',
      formula: 'sem meses com cobertura observada no período',
    };
  }

  // Best month
  let bestMonth: AnalyticsMonthPoint | null = null;
  for (const m of monthlySeries) {
    if (!bestMonth || Money.from(m.receivedNet, cur).compare(Money.from(bestMonth.receivedNet, cur)) > 0) bestMonth = m;
  }
  const allComplete = totalMonths > 0 && completeMonths === totalMonths;
  const bestMonthLabel = bestMonth === null ? null : allComplete ? 'Maior mês recebido' : 'Maior recebimento mensal observado';

  // Trailing 12 calendar months (fixed definition, independent of selected period)
  const ttmStartIdx = ymToIndex(refMonth) - 11;
  const ttmComps: string[] = [];
  for (let i = 0; i < 12; i++) {
    const { year, month } = indexToYmd(ttmStartIdx + i);
    ttmComps.push(fmtYM(year, month));
  }
  const ttmReceived = receivedAll.filter((e) => {
    const c = e.paymentDate!.slice(0, 7);
    return c >= ttmComps[0]! && c <= refMonth;
  });
  const ttmNet = sumNet(ttmReceived);
  const ttmQuality = resolveTtmCoverageQuality(ttmComps, coverageCtx);
  // APP-26F-HV01-R1/F01: conventional /12 average only under COMPLETE coverage.
  // PARTIAL -> registered average over covered months (explicit denominator).
  const ttmCoveredMonths = ttmComps.filter((c) => monthQuality(c) !== 'INSUFFICIENT_DATA').length;
  const trailing12Months = {
    windowStart: ttmComps[0]!,
    windowEnd: refMonth,
    receivedNet: ttmNet,
    dataQuality: ttmQuality,
    monthlyAverageNet:
      ttmQuality === 'COMPLETE'
        ? roundDecimalHalfUp(divQ(ttmNet, '12'), 2)
        : ttmCoveredMonths > 0
          ? roundDecimalHalfUp(divQ(ttmNet, String(ttmCoveredMonths)), 2)
          : null,
    monthlyAverageKind:
      ttmQuality === 'COMPLETE'
        ? ('COMPLETE_AVERAGE' as const)
        : ttmCoveredMonths > 0
          ? ('REGISTERED_AVERAGE' as const)
          : ('UNAVAILABLE' as const),
    coveredMonths: ttmCoveredMonths,
    denominatorMonths: ttmQuality === 'COMPLETE' ? 12 : ttmCoveredMonths,
  };

  // Annual series over distinct years touched by the period (plus calendar year)
  const yearSet = new Set<number>();
  for (let idx = startIdx; idx <= endIdx; idx++) yearSet.add(indexToYmd(idx).year);
  const years = [...yearSet].sort((a, b) => a - b);
  const annualOf = (year: number): Omit<AnalyticsYearPoint, 'comparable' | 'comparisonReason' | 'percentChange'> => {
    const inYear = received.filter((e) => e.paymentDate!.startsWith(`${year}-`));
    const refYear = Number(opts.referenceDate.slice(0, 4));
    const upTo = year === refYear ? Number(opts.referenceDate.slice(5, 7)) : 12;
    let allC = true;
    let anyC = false;
    for (let m = 1; m <= upTo; m++) {
      const q = monthQuality(fmtYM(year, m));
      if (q !== 'COMPLETE') allC = false;
      if (q !== 'INSUFFICIENT_DATA') anyC = true;
    }
    const dataQuality: IncomeDataQualityStatus = allC ? 'COMPLETE' : anyC ? 'PARTIAL' : 'INSUFFICIENT_DATA';
    return {
      year,
      // APP-26F-HV01-R1/F11: no observed receipts under insufficient coverage is UNKNOWN (null), never a proven zero.
      receivedNet: inYear.length === 0 && dataQuality === 'INSUFFICIENT_DATA' ? null : sumNet(inYear),
      paymentCount: inYear.length,
      payingAssetsCount: new Set(inYear.map((e) => e.assetId)).size,
      dataQuality,
    };
  };
  const annualSeries: AnalyticsYearPoint[] = years.map((y) => {
    const base = annualOf(y);
    // Comparable only against the immediately previous year present in the series,
    // and only when BOTH have COMPLETE Jan..Dec coverage (full years).
    const prev = years.includes(y - 1) ? annualOf(y - 1) : null;
    const comparable = prev !== null && base.dataQuality === 'COMPLETE' && prev.dataQuality === 'COMPLETE';
    const percentChange =
      comparable && prev!.receivedNet !== null && base.receivedNet !== null && !Money.from(prev!.receivedNet, cur).isZero()
        ? roundDecimalHalfUp(mulQ(divQ(subM(base.receivedNet, prev!.receivedNet, cur), prev!.receivedNet), '100'), 4)
        : null;
    return Object.freeze({
      ...base,
      comparable,
      percentChange,
      comparisonReason: comparable
        ? null
        : prev === null
          ? 'Ano anterior fora do período selecionado.'
          : 'Não há cobertura suficiente para calcular uma evolução percentual confiável.',
    });
  });

  // Ranking (received in period, all assets incl. closed positions)
  const byAsset = new Map<string, CanonicalIncomeEvent[]>();
  for (const e of received) {
    const arr = byAsset.get(e.assetId) ?? [];
    arr.push(e);
    byAsset.set(e.assetId, arr);
  }
  const classOf = (assetId: string): string => opts.assetClassById?.get(assetId) ?? 'NOT_CLASSIFIED';
  const ranking: AnalyticsRankingRow[] = [...byAsset.entries()]
    .map(([assetId, evts]) => {
      const net = sumNet(evts);
      const sorted = [...evts].sort((a, b) => (a.paymentDate! < b.paymentDate! ? 1 : -1));
      const monthsWithPayment = new Set(evts.map((e) => e.paymentDate!.slice(0, 7))).size;
      return Object.freeze({
        assetId,
        ticker: evts[0]!.ticker,
        assetClass: classOf(assetId),
        receivedNet: net,
        sharePercent: sharePercentOf(net, totalReceivedNet),
        paymentCount: evts.length,
        lastPaymentDate: sorted[0]?.paymentDate ?? null,
        monthsWithPayment,
        registeredMonthlyAverageNet:
          monthsWithPayment > 0 ? roundDecimalHalfUp(divQ(net, String(monthsWithPayment)), 2) : null,
        positionStatus: !opts.openAssetIds
          ? ('UNKNOWN' as const)
          : opts.openAssetIds.has(assetId)
            ? ('OPEN' as const)
            : ('NOT_IN_CURRENT_POSITIONS' as const),
      });
    })
    .sort((a, b) => {
      const cmp = Money.from(b.receivedNet, cur).compare(Money.from(a.receivedNet, cur));
      if (cmp !== 0) return cmp;
      if (a.ticker !== b.ticker) return a.ticker < b.ticker ? -1 : 1;
      return a.assetId < b.assetId ? -1 : 1;
    });

  // Composition by type and by class (received in period)
  const bucketize = (
    keyOf: (e: CanonicalIncomeEvent) => string,
    labels: Record<string, string>,
  ): IncomeAnalytics['compositionByType'] => {
    const map = new Map<string, CanonicalIncomeEvent[]>();
    for (const e of received) {
      const k = keyOf(e);
      const arr = map.get(k) ?? [];
      arr.push(e);
      map.set(k, arr);
    }
    return [...map.entries()]
      .map(([k, evts]) =>
        Object.freeze({
          key: k,
          label: labels[k] ?? k,
          netTotal: sumNet(evts),
          sharePercent: sharePercentOf(sumNet(evts), totalReceivedNet),
          eventCount: evts.length,
        }),
      )
      .sort((a, b) => (a.key < b.key ? -1 : 1));
  };
  const compositionByType = bucketize((e) => e.incomeType, TYPE_LABELS);
  const compositionByClass = bucketize((e) => classOf(e.assetId), CLASS_LABELS);

  // Concentration over ranking shares
  const shareOf = (n: number): string | null => {
    if (ranking.length === 0 || Money.from(totalReceivedNet, cur).isZero()) return null;
    const top = ranking.slice(0, n).reduce((acc, r) => addM(acc, r.receivedNet, cur), '0');
    return sharePercentOf(top, totalReceivedNet);
  };
  const assetsToReach = (pct: string): number | null => {
    if (ranking.length === 0 || Money.from(totalReceivedNet, cur).isZero()) return null;
    let acc = '0';
    for (let i = 0; i < ranking.length; i++) {
      acc = addM(acc, ranking[i]!.receivedNet, cur);
      const share = sharePercentOf(acc, totalReceivedNet);
      if (share !== null && Money.from(share, cur).compare(Money.from(pct, cur)) >= 0) return i + 1;
    }
    return ranking.length;
  };
  let hhi: string | null = null;
  if (ranking.length > 0 && !Money.from(totalReceivedNet, cur).isZero()) {
    let acc = '0';
    for (const r of ranking) {
      const frac = divQ(r.receivedNet, totalReceivedNet);
      acc = addM(acc, mulQ(frac, mulQ(frac, '10000')), cur);
    }
    hhi = roundDecimalHalfUp(acc, 2);
  }
  const concentration = {
    top1SharePercent: shareOf(1),
    top3SharePercent: shareOf(3),
    top5SharePercent: shareOf(5),
    top10SharePercent: shareOf(10),
    assetsFor50Percent: assetsToReach('50'),
    assetsFor80Percent: assetsToReach('80'),
    hhi,
    basis: 'Participações calculadas sobre os recebimentos registrados no período e moeda selecionados.',
  };

  // Regularity (observed only; no forecasting)
  const regularity: AnalyticsRegularityRow[] = ranking.map((r) => {
    const evts = [...(byAsset.get(r.assetId) ?? [])].sort((a, b) => (a.paymentDate! < b.paymentDate! ? -1 : 1));
    const intervals: number[] = [];
    for (let i = 1; i < evts.length; i++) intervals.push(monthDiff(evts[i - 1]!.paymentDate!, evts[i]!.paymentDate!));
    return Object.freeze({
      assetId: r.assetId,
      ticker: r.ticker,
      paymentCount: evts.length,
      monthsWithPayment: new Set(evts.map((e) => e.paymentDate!.slice(0, 7))).size,
      lastPaymentDate: evts.length ? evts[evts.length - 1]!.paymentDate : null,
      observedIntervalMonths: Object.freeze(intervals),
    });
  });

  // Returns (fail-closed): YoC only with explicit proven cost inputs; DY needs canonical quotes (absent -> NOT_AVAILABLE)
  const ttmByAsset = new Map<string, string>();
  for (const e of ttmReceived) {
    ttmByAsset.set(e.assetId, addM(ttmByAsset.get(e.assetId) ?? '0', e.netAmount, cur));
  }
  const yocIndicator = ((): AnalyticsReturnIndicator => {
    const costMap = opts.costByAssetId;
    if (!costMap) {
      return { key: 'YIELD_ON_COST', valuePercent: null, status: 'NOT_AVAILABLE', reasonCode: 'COST_BASIS_NOT_PROVEN', reason: 'Custo histórico insuficiente para calcular este indicador (correspondência econômica não comprovada nesta projeção).', basis: null };
    }
    let numerator = '0';
    let denominator = '0';
    let complete = true;
    for (const [assetId, net] of ttmByAsset.entries()) {
      const c = costMap.get(assetId);
      if (!c || c.totalCost === null || c.currency !== cur || Money.from(c.totalCost, cur).isZero()) {
        complete = false;
        break;
      }
      numerator = addM(numerator, net, cur);
      denominator = addM(denominator, c.totalCost, cur);
    }
    if (!complete || Money.from(denominator, cur).isZero()) {
      return { key: 'YIELD_ON_COST', valuePercent: null, status: 'NOT_AVAILABLE', reasonCode: 'COST_BASIS_INCOMPLETE_OR_ZERO', reason: 'Custo histórico insuficiente para calcular este indicador.', basis: null };
    }
    return {
      key: 'YIELD_ON_COST',
      valuePercent: roundDecimalHalfUp(mulQ(divQ(numerator, denominator), '100'), 4),
      status: 'AVAILABLE',
      reasonCode: null,
      reason: null,
      basis: 'Recebidos TTM (mesma moeda) / custo total conhecido dos ativos pagadores na janela',
    };
  })();
  const returns: AnalyticsReturnIndicator[] = [
    yocIndicator,
    { key: 'DIVIDEND_YIELD_PORTFOLIO_MARKET_VALUE', valuePercent: null, status: 'NOT_AVAILABLE', reasonCode: 'CANONICAL_MARKET_VALUE_NOT_PROVEN_IN_ANALYTICS_SCOPE', reason: 'Base patrimonial de mercado não comprovada nesta projeção analítica; nenhuma cotação foi buscada nesta fase.', basis: null },
    { key: 'DIVIDEND_YIELD_PER_UNIT', valuePercent: null, status: 'NOT_AVAILABLE', reasonCode: 'PER_UNIT_INCOME_AND_QUOTE_NOT_PROVEN', reason: 'Proventos por unidade e cotação canônica não comprovados em conjunto (tratamento de desdobramentos não auditado aqui).', basis: null },
  ];

  // Goals (server-computed from the selected average; local simulation only)
  const goalMonthly = opts.goalMonthlyNet ?? null;
  const goalRate = opts.hypotheticalRatePercent ?? null;
  let goalProgress: string | null = null;
  let goalDiff: string | null = null;
  let wealthNeeded: string | null = null;
  let goalReason: string | null = null;
  if (goalMonthly !== null && monthlyAverage.value !== null) {
    goalProgress = Money.from(goalMonthly, cur).isZero()
      ? null
      : roundDecimalHalfUp(mulQ(divQ(monthlyAverage.value, goalMonthly), '100'), 2);
    goalDiff = subM(monthlyAverage.value, goalMonthly, cur);
  } else if (goalMonthly !== null) {
    goalReason = 'INSUFFICIENT_COVERAGE';
  }
  if (goalMonthly !== null && goalRate !== null && !Money.from(goalRate, cur).isZero()) {
    const annualGoal = mulQ(goalMonthly, '12');
    wealthNeeded = roundDecimalHalfUp(divQ(mulQ(annualGoal, '100'), goalRate), 2);
  } else if (goalRate !== null && Money.from(goalRate, cur).isZero() && goalReason === null) {
    goalReason = 'INVALID_HYPOTHETICAL_RATE';
  }
  const goals = {
    monthlyGoalNet: goalMonthly,
    annualGoalNet: goalMonthly !== null ? mulQ(goalMonthly, '12') : null,
    progressPercent: goalProgress,
    monthlyDifferenceNet: goalDiff,
    progressBasisKind: monthlyAverage.kind === 'UNAVAILABLE' ? ('UNAVAILABLE' as const) : monthlyAverage.kind,
    hypotheticalRatePercent: goalRate,
    hypotheticalWealthNeeded: wealthNeeded,
    reasonCode: goalReason,
  };

  // Calendar (selected year; canonical events only)
  const calYear = opts.calendarYear ?? Number(opts.referenceDate.slice(0, 4));
  const calMonths = [];
  for (let m = 1; m <= 12; m++) {
    const comp = fmtYM(calYear, m);
    const rec = receivedAll.filter((e) => e.paymentDate!.startsWith(comp));
    const prov = provisionedAll.filter((e) => e.paymentDate !== null && e.paymentDate.startsWith(comp));
    const fut = prov.filter((e) => e.paymentDate! >= opts.referenceDate);
    const past = prov.filter((e) => e.paymentDate! < opts.referenceDate);
    const evts = [
      ...rec.map((e) => ({ identityKey: e.identityKey, ticker: e.ticker, incomeType: e.incomeType, paymentDate: e.paymentDate, recordDate: e.recordDate, netAmount: e.netAmount, bucket: 'RECEIVED' as const })),
      ...fut.map((e) => ({ identityKey: e.identityKey, ticker: e.ticker, incomeType: e.incomeType, paymentDate: e.paymentDate, recordDate: e.recordDate, netAmount: e.netAmount, bucket: 'FUTURE' as const })),
      ...past.map((e) => ({ identityKey: e.identityKey, ticker: e.ticker, incomeType: e.incomeType, paymentDate: e.paymentDate, recordDate: e.recordDate, netAmount: e.netAmount, bucket: 'PAST_DUE_UNCONFIRMED' as const })),
    ].sort((a, b) => (a.paymentDate! < b.paymentDate! ? -1 : a.ticker < b.ticker ? -1 : 1));
    const calQuality = monthQuality(comp);
    calMonths.push(
      Object.freeze({
        competence: comp,
        // F11: insufficient coverage with no observed receipt is UNKNOWN (null), never a proven R$ 0,00.
        receivedNet: rec.length === 0 && calQuality === 'INSUFFICIENT_DATA' ? null : sumNet(rec),
        receivedCount: rec.length,
        futureNet: sumNet(fut),
        futureCount: fut.length,
        pastDueUnconfirmedNet: sumNet(past),
        pastDueCount: past.length,
        dataQuality: calQuality,
        events: Object.freeze(evts),
      }),
    );
  }
  const calendar = {
    year: calYear,
    months: Object.freeze(calMonths),
    undated: Object.freeze(provisionedAll.filter((e) => e.paymentDate === null)),
  };

  // Asset detail (optional)
  let assetDetail: IncomeAnalytics['assetDetail'] = null;
  if (opts.assetId) {
    const evts = receivedAll.filter((e) => e.assetId === opts.assetId);
    const inP = evts.filter(inPeriod);
    const ticker = evts[0]?.ticker ?? inScope.find((e) => e.assetId === opts.assetId)?.ticker ?? '';
    const aMonthly: AnalyticsMonthPoint[] = [];
    let cum = '0';
    for (let idx = startIdx; idx <= endIdx; idx++) {
      const { year, month } = indexToYmd(idx);
      const comp = fmtYM(year, month);
      const mm = inP.filter((e) => e.paymentDate!.startsWith(comp));
      const net = sumNet(mm);
      cum = addM(cum, net, cur);
      aMonthly.push({ competence: comp, receivedNet: net, cumulativeReceivedNet: cum, paymentCount: mm.length, payingAssetsCount: mm.length ? 1 : 0, dataQuality: monthQuality(comp) });
    }
    const aAnnual: AnalyticsYearPoint[] = years.map((y) => {
      const inYear = inP.filter((e) => e.paymentDate!.startsWith(`${y}-`));
      const base = years.includes(y - 1) ? annualOf(y - 1) : null;
      const self = annualOf(y);
      const comparable = base !== null && self.dataQuality === 'COMPLETE' && base.dataQuality === 'COMPLETE';
      return { year: y, receivedNet: sumNet(inYear), paymentCount: inYear.length, payingAssetsCount: inYear.length ? 1 : 0, dataQuality: self.dataQuality, comparable, percentChange: null, comparisonReason: comparable ? null : 'Não há cobertura suficiente para calcular uma evolução percentual confiável.' };
    });
    const costEntry = opts.costByAssetId?.get(opts.assetId);
    const yocPct =
      costEntry && costEntry.totalCost !== null && costEntry.currency === cur && !Money.from(costEntry.totalCost, cur).isZero()
        ? roundDecimalHalfUp(mulQ(divQ(ttmByAsset.get(opts.assetId) ?? '0', costEntry.totalCost), '100'), 4)
        : null;
    assetDetail = Object.freeze({
      assetId: opts.assetId,
      ticker,
      assetClass: classOf(opts.assetId),
      totalReceivedNet: sumNet(inP),
      paymentCount: inP.length,
      lastPaymentDate: inP.length ? [...inP].sort((a, b) => (a.paymentDate! < b.paymentDate! ? 1 : -1))[0]!.paymentDate : null,
      compositionByType: bucketize((e) => e.incomeType, TYPE_LABELS).length ? bucketize((e) => e.incomeType, TYPE_LABELS) : [],
      monthlySeries: Object.freeze(aMonthly),
      annualSeries: Object.freeze(aAnnual),
      upcomingCanonical: Object.freeze(provisionedAll.filter((e) => e.assetId === opts.assetId && e.paymentDate !== null)),
      undatedCanonical: Object.freeze(provisionedAll.filter((e) => e.assetId === opts.assetId && e.paymentDate === null)),
      yieldOnCostPercent: yocPct,
      yieldOnCostReason: yocPct !== null ? null : 'Custo histórico insuficiente para calcular este indicador.',
    });
    // compositionByType for the asset must be over asset events only — recompute:
    const assetTypeBuckets = new Map<string, CanonicalIncomeEvent[]>();
    for (const e of inP) {
      const arr = assetTypeBuckets.get(e.incomeType) ?? [];
      arr.push(e);
      assetTypeBuckets.set(e.incomeType, arr);
    }
    assetDetail = Object.freeze({
      ...assetDetail,
      compositionByType: Object.freeze(
        [...assetTypeBuckets.entries()].map(([k, evts]) =>
          Object.freeze({ key: k, label: TYPE_LABELS[k] ?? k, netTotal: sumNet(evts), sharePercent: sharePercentOf(sumNet(evts), sumNet(inP)), eventCount: evts.length }),
        ),
      ),
    });
  }

  // APP-26F-HV01-R1/F08 — regularity heatmap over the selected period months.
  const heatmapCompetences = monthlySeries.map((m) => m.competence);
  const regularityHeatmap = {
    competences: Object.freeze(heatmapCompetences),
    rows: Object.freeze(
      ranking.map((r) => {
        const evts = byAsset.get(r.assetId) ?? [];
        return Object.freeze({
          assetId: r.assetId,
          ticker: r.ticker,
          assetClass: r.assetClass,
          receivedNet: r.receivedNet,
          cells: Object.freeze(
            heatmapCompetences.map((comp) => {
              const inCell = evts.filter((e) => e.paymentDate!.startsWith(comp));
              const q = monthQuality(comp);
              const state =
                inCell.length > 0
                  ? q === 'COMPLETE'
                    ? ('RECEIVED_COMPLETE' as const)
                    : ('RECEIVED_PARTIAL' as const)
                  : q === 'COMPLETE'
                    ? ('NONE_COMPLETE' as const)
                    : q === 'PARTIAL'
                      ? ('NONE_PARTIAL' as const)
                      : ('INSUFFICIENT' as const);
              return Object.freeze({
                competence: comp,
                state,
                net: inCell.length > 0 ? sumNet(inCell) : state === 'NONE_COMPLETE' ? '0' : null,
                paymentCount: inCell.length,
              });
            }),
          ),
        });
      }),
    ),
  };

  const overallDataQuality: IncomeDataQualityStatus =
    totalMonths > 0 && insufficientMonths === totalMonths
      ? 'INSUFFICIENT_DATA'
      : completeMonths === totalMonths && totalMonths > 0
        ? 'COMPLETE'
        : 'PARTIAL';

  return Object.freeze({
    currency: cur,
    referenceDate: opts.referenceDate,
    periodFrom: opts.periodFrom,
    periodTo: opts.periodTo,
    totalReceivedNet,
    paymentCount: received.length,
    payingAssetsCount: new Set(received.map((e) => e.assetId)).size,
    monthlyAverage,
    bestMonth: bestMonth ? { competence: bestMonth.competence, receivedNet: bestMonth.receivedNet, dataQuality: bestMonth.dataQuality } : null,
    bestMonthLabel,
    trailing12Months,
    monthlySeries: Object.freeze(monthlySeries),
    annualSeries: Object.freeze(annualSeries),
    ranking: Object.freeze(ranking),
    compositionByType,
    compositionByClass,
    concentration,
    regularity: Object.freeze(regularity),
    regularityHeatmap,
    returns: Object.freeze(returns),
    goals,
    quality: {
      completeMonths,
      partialMonths,
      insufficientMonths,
      undiscriminatedGrossCount: received.filter((e) => e.withholdingTax === null).length,
      undatedProvisionedCount: provisionedAll.filter((e) => e.paymentDate === null).length,
      foreignExcludedCount: excludedForeign,
      overallDataQuality,
    },
    calendar,
    assetDetail,
  });
}
