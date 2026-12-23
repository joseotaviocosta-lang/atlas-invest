import { Currency, LocalDate, Money, Quantity } from '@atlas/domain';
import {
  resolveMonthCoverageQuality,
  resolvePeriodMonthsCoverageQuality,
  resolveTtmCoverageQuality,
} from './coverage';
import { roundDecimalHalfUp } from './identity';
import type {
  AnnualIncomeSummary,
  AssetIncomeContributor,
  CanonicalIncomeEvent,
  IncomeBreakdownBucket,
  IncomeComparativeMetric,
  IncomeComparativeReason,
  IncomeDataQualityStatus,
  IncomeHistoryFilter,
  IncomeHistoryPage,
  IncomeHistoryTotals,
  IncomeHistoryTotalsBucket,
  IncomeSourceCoverageRange,
  MonthlyIncomeBucket,
  PortfolioIncomeAggregation,
  ReceivableBalanceSummary,
  TtmIncomeSummary,
  UpcomingIncomeSummary,
} from './types';

export const INCOME_ENGINE_VERSION = '0.1.0';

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

function shiftYearMonth(
  year: number,
  month: number,
  deltaMonths: number,
): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + deltaMonths;
  const outYear = Math.floor(zeroBased / 12);
  const outMonth = (((zeroBased % 12) + 12) % 12) + 1;
  return { year: outYear, month: outMonth };
}

function fmtYM(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

function emptyBreakdown(): IncomeBreakdownBucket {
  return Object.freeze({
    dividendsGross: '0',
    jcpGross: '0',
    jcpTax: '0',
    jcpNet: '0',
    fiiIncome: '0',
    otherIncome: '0',
    grossTotal: '0',
    taxTotal: '0',
    netTotal: '0',
    eventCount: 0,
  });
}

function accumulateBreakdown(
  events: readonly CanonicalIncomeEvent[],
  cur: Currency,
): IncomeBreakdownBucket {
  let dividendsGross = '0';
  let jcpGross = '0';
  let jcpTax = '0';
  let jcpNet = '0';
  let fiiIncome = '0';
  let otherIncome = '0';
  let grossTotal = '0';
  let taxTotal = '0';
  let netTotal = '0';

  for (const evt of events) {
    const tax = evt.withholdingTax ?? '0';
    grossTotal = addM(grossTotal, evt.grossAmount, cur);
    taxTotal = addM(taxTotal, tax, cur);
    netTotal = addM(netTotal, evt.netAmount, cur);

    if (evt.incomeType === 'DIVIDEND') {
      dividendsGross = addM(dividendsGross, evt.grossAmount, cur);
    } else if (evt.incomeType === 'JCP') {
      jcpGross = addM(jcpGross, evt.grossAmount, cur);
      jcpTax = addM(jcpTax, tax, cur);
      jcpNet = addM(jcpNet, evt.netAmount, cur);
    } else if (evt.incomeType === 'FII_INCOME') {
      fiiIncome = addM(fiiIncome, evt.grossAmount, cur);
    } else {
      otherIncome = addM(otherIncome, evt.grossAmount, cur);
    }
  }

  return Object.freeze({
    dividendsGross,
    jcpGross,
    jcpTax,
    jcpNet,
    fiiIncome,
    otherIncome,
    grossTotal,
    taxTotal,
    netTotal,
    eventCount: events.length,
  });
}

/**
 * Computes top asset contributors ranked primarily by `receivedNet` (descending),
 * preserving `receivedGross` and `receivedTax` alongside exact share percentages.
 */
function buildContributors(
  events: readonly CanonicalIncomeEvent[],
  cur: Currency,
): readonly AssetIncomeContributor[] {
  const byAsset = new Map<
    string,
    { assetId: string; ticker: string; gross: string; tax: string; net: string; count: number }
  >();
  let totalNet = '0';

  for (const evt of events) {
    totalNet = addM(totalNet, evt.netAmount, cur);
    const curTax = evt.withholdingTax ?? '0';
    const existing = byAsset.get(evt.assetId);
    if (existing) {
      existing.gross = addM(existing.gross, evt.grossAmount, cur);
      existing.tax = addM(existing.tax, curTax, cur);
      existing.net = addM(existing.net, evt.netAmount, cur);
      existing.count += 1;
    } else {
      byAsset.set(evt.assetId, {
        assetId: evt.assetId,
        ticker: evt.ticker,
        gross: evt.grossAmount,
        tax: curTax,
        net: evt.netAmount,
        count: 1,
      });
    }
  }

  const totalNetMoney = Money.from(totalNet, cur);
  const rows: AssetIncomeContributor[] = Array.from(byAsset.values())
    .sort((a, b) => {
      const cmp = Money.from(b.net, cur).compare(Money.from(a.net, cur));
      if (cmp !== 0) return cmp;
      return a.ticker.localeCompare(b.ticker);
    })
    .map((r) => {
      const sharePercent = totalNetMoney.isPositive()
        ? roundDecimalHalfUp(mulQ(divQ(r.net, totalNet), '100'), 2)
        : '0.00';
      return Object.freeze({
        assetId: r.assetId,
        ticker: r.ticker,
        receivedGross: r.gross,
        receivedTax: r.tax,
        receivedNet: r.net,
        sharePercent,
        eventCount: r.count,
      });
    });

  return Object.freeze(rows);
}

function buildComparative(input: {
  readonly currentPeriod: string;
  readonly priorPeriod: string;
  readonly currentNet: string;
  readonly priorNet: string;
  readonly cur: Currency;
  readonly currentQuality: IncomeDataQualityStatus;
  readonly priorQuality: IncomeDataQualityStatus;
}): IncomeComparativeMetric {
  const deltaNet = subM(input.currentNet, input.priorNet, input.cur);
  const priorMoney = Money.from(input.priorNet, input.cur);

  let dataQuality: IncomeDataQualityStatus = 'COMPLETE';
  let comparable = true;
  let reason: IncomeComparativeReason | null = null;
  let note: string | null = null;

  if (input.currentQuality === 'INSUFFICIENT_DATA') {
    dataQuality = 'INSUFFICIENT_DATA';
    comparable = false;
    reason = 'MISSING_CURRENT_PERIOD_COVERAGE';
    note = 'Período atual sem cobertura suficiente para comparação confiável.';
  } else if (input.priorQuality === 'INSUFFICIENT_DATA') {
    dataQuality = 'INSUFFICIENT_DATA';
    comparable = false;
    reason = 'MISSING_PRIOR_PERIOD_COVERAGE';
    note = 'Período anterior sem cobertura suficiente para comparação confiável.';
  } else if (input.currentQuality === 'PARTIAL' || input.priorQuality === 'PARTIAL') {
    dataQuality = 'PARTIAL';
    comparable = false;
    reason = 'PARTIAL_BASE';
    note =
      'Histórico parcial em pelo menos um dos períodos; variação percentual suprimida para evitar crescimento enganoso.';
  } else if (!priorMoney.isPositive()) {
    // Explicit zero-denominator guard: never fabricate +100% or Infinity
    comparable = false;
    reason = 'ZERO_DENOMINATOR';
    note = 'Período anterior sem proventos recebidos (denominador zero); variação percentual indisponível.';
  }

  let deltaPercent: string | null = null;
  if (comparable && priorMoney.isPositive()) {
    deltaPercent = roundDecimalHalfUp(mulQ(divQ(deltaNet, input.priorNet), '100'), 2);
  }

  return Object.freeze({
    currentPeriod: input.currentPeriod,
    priorPeriod: input.priorPeriod,
    currentNet: input.currentNet,
    priorNet: input.priorNet,
    deltaNet,
    deltaPercent,
    comparable,
    dataQuality,
    reason,
    note,
  });
}

/**
 * Pure receivable-balance projection ready to feed the future XP reconciliation
 * `INCOME_RECEIVABLE` bucket (`sum(provisioned not paid)`).
 */
export function computeReceivableBalance(
  events: readonly CanonicalIncomeEvent[],
  scopeCurrency: Currency = 'BRL',
): ReceivableBalanceSummary {
  const provisioned = events.filter(
    (e) =>
      e.currency === scopeCurrency &&
      e.status !== 'CANCELLED' &&
      e.productStatus === 'PROVISIONED',
  );
  const dated = provisioned.filter((e) => e.paymentDate !== null);
  const unknown = provisioned.filter((e) => e.paymentDate === null);
  const allB = accumulateBreakdown(provisioned, scopeCurrency);
  const unkB = accumulateBreakdown(unknown, scopeCurrency);

  return Object.freeze({
    currency: scopeCurrency,
    grossTotal: allB.grossTotal,
    taxTotal: allB.taxTotal,
    netTotal: allB.netTotal,
    datedCount: dated.length,
    unknownPaymentDateCount: unknown.length,
    unknownPaymentDateNet: unkB.netTotal,
  });
}

/**
 * Shared pure aggregation core for Portfolio Income.
 *
 * Guarantees:
 * - Strictly separates `RECEIVED` (`PAID`) from `PROVISIONED` (`ENTITLED`/`PAYABLE`).
 * - Strictly isolates `scopeCurrency` (default `BRL`); never mixes USD into BRL.
 * - Never forces `paymentDate = null` into a calendar month (`paymentDateUnknown`).
 * - Fail-closed data quality (`INSUFFICIENT_DATA` when history is empty/absent).
 * - Zero JS floating-point math.
 */
export function aggregatePortfolioIncome(input: {
  readonly events: readonly CanonicalIncomeEvent[];
  readonly referenceDate: string; // YYYY-MM-DD
  readonly year?: number; // target calendar year for monthlySeries (defaults to referenceDate year)
  readonly scopeCurrency?: Currency;
  readonly accountId?: string;
  readonly yearCoverageQuality?: Readonly<Record<number, IncomeDataQualityStatus>>;
  readonly monthCoverageQuality?: Readonly<Record<string, IncomeDataQualityStatus>>;
  readonly sourceCoverageRanges?: readonly IncomeSourceCoverageRange[];
}): PortfolioIncomeAggregation {
  const refLocal = LocalDate.from(input.referenceDate);
  const scopeCurrency: Currency = input.scopeCurrency ?? 'BRL';
  const targetYear = input.year ?? refLocal.year;
  const targetMonth = refLocal.month;
  const currentCompetence = fmtYM(refLocal.year, targetMonth);

  const inScope: CanonicalIncomeEvent[] = [];
  const excludedCurrenciesSet = new Set<string>();
  let excludedForeignEventsCount = 0;

  for (const evt of input.events) {
    if (input.accountId && evt.accountId !== input.accountId) continue;
    if (evt.currency !== scopeCurrency) {
      excludedForeignEventsCount += 1;
      excludedCurrenciesSet.add(evt.currency);
      continue;
    }
    if (evt.status === 'CANCELLED') continue;
    inScope.push(evt);
  }

  const receivedEvents = inScope.filter(
    (e) => e.productStatus === 'RECEIVED' && e.paymentDate !== null,
  );
  const provisionedEvents = inScope.filter((e) => e.productStatus === 'PROVISIONED');

  const coverageCtx = {
    scopeCurrency,
    receivedEvents,
    yearCoverageQuality: input.yearCoverageQuality,
    monthCoverageQuality: input.monthCoverageQuality,
    sourceCoverageRanges: input.sourceCoverageRanges,
  };

  const resolveMonthQuality = (comp: string): IncomeDataQualityStatus =>
    resolveMonthCoverageQuality(comp, coverageCtx);

  const resolveYtdQuality = (yr: number, upToMonth: number): IncomeDataQualityStatus =>
    resolvePeriodMonthsCoverageQuality(yr, 1, upToMonth, coverageCtx);

  // Monthly series Jan..Dec for targetYear
  const monthlySeries: MonthlyIncomeBucket[] = [];
  for (let m = 1; m <= 12; m++) {
    const comp = fmtYM(targetYear, m);
    const mRec = receivedEvents.filter((e) => e.paymentDate!.startsWith(comp));
    const mProv = provisionedEvents.filter(
      (e) => e.paymentDate !== null && e.paymentDate.startsWith(comp),
    );
    const recB = accumulateBreakdown(mRec, scopeCurrency);
    const provB = accumulateBreakdown(mProv, scopeCurrency);
    const confirmedTotalNet = addM(recB.netTotal, provB.netTotal, scopeCurrency);

    monthlySeries.push(
      Object.freeze({
        year: targetYear,
        month: m,
        competence: comp,
        receivedGross: recB.grossTotal,
        receivedTax: recB.taxTotal,
        receivedNet: recB.netTotal,
        provisionedGross: provB.grossTotal,
        provisionedTax: provB.taxTotal,
        provisionedNet: provB.netTotal,
        confirmedTotalNet,
        received: recB,
        provisioned: provB,
        dataQuality: resolveMonthQuality(comp),
      }),
    );
  }

  // Current month (of referenceDate)
  const curMonthRec = accumulateBreakdown(
    receivedEvents.filter((e) => e.paymentDate!.startsWith(currentCompetence)),
    scopeCurrency,
  );
  const curMonthProv = accumulateBreakdown(
    provisionedEvents.filter(
      (e) => e.paymentDate !== null && e.paymentDate.startsWith(currentCompetence),
    ),
    scopeCurrency,
  );
  const monthConfirmedTotalNet = addM(curMonthRec.netTotal, curMonthProv.netTotal, scopeCurrency);

  // YTD Received (Jan 1 of refLocal.year .. referenceDate)
  const ytdStart = `${refLocal.year}-01-01`;
  const ytdRecEvents = receivedEvents.filter(
    (e) => e.paymentDate! >= ytdStart && e.paymentDate! <= input.referenceDate,
  );
  const ytdReceived = accumulateBreakdown(ytdRecEvents, scopeCurrency);

  // Provisioned in current year (dated in refLocal.year)
  const provCurYearEvents = provisionedEvents.filter(
    (e) => e.paymentDate !== null && e.paymentDate.startsWith(`${refLocal.year}-`),
  );
  const provisionedCurrentYear = accumulateBreakdown(provCurYearEvents, scopeCurrency);

  // Trailing 12 Months (12 calendar months ending in currentCompetence)
  const ttmStartYM = shiftYearMonth(refLocal.year, targetMonth, -11);
  const ttmStartComp = fmtYM(ttmStartYM.year, ttmStartYM.month);
  const ttmRecEvents = receivedEvents.filter((e) => {
    const comp = e.paymentDate!.slice(0, 7);
    return comp >= ttmStartComp && comp <= currentCompetence;
  });
  const ttmBreakdown = accumulateBreakdown(ttmRecEvents, scopeCurrency);
  const ttmContributors = buildContributors(ttmRecEvents, scopeCurrency);

  const ttmWindowCompetences: string[] = [];
  for (let offset = -11; offset <= 0; offset++) {
    const ym = shiftYearMonth(refLocal.year, targetMonth, offset);
    ttmWindowCompetences.push(fmtYM(ym.year, ym.month));
  }
  const ttmQuality = resolveTtmCoverageQuality(ttmWindowCompetences, coverageCtx);
  const ttmMonthlyAverageNet =
    ttmQuality === 'INSUFFICIENT_DATA'
      ? null
      : roundDecimalHalfUp(divQ(ttmBreakdown.netTotal, '12'), 2);

  const trailing12Months: TtmIncomeSummary = Object.freeze({
    windowStart: ttmStartComp,
    windowEnd: currentCompetence,
    grossIncome: ttmBreakdown.grossTotal,
    taxTotal: ttmBreakdown.taxTotal,
    netIncome: ttmBreakdown.netTotal,
    monthlyAverageNet: ttmMonthlyAverageNet,
    payingAssetsCount: ttmContributors.length,
    contributionByAsset: ttmContributors,
    dataQuality: ttmQuality,
  });

  // Receivable Balance & Upcoming Calendar
  const receivableBalance = computeReceivableBalance(inScope, scopeCurrency);
  const datedEvents = provisionedEvents.filter((e) => e.paymentDate !== null);
  // APP-26E-HV01-R2 — natural agenda order: paymentDate, ticker, source
  // tranche (T1 < T2 < ... < T10 numerically, never lexicographically),
  // sourceReference, identityKey. Deterministic and stable for same-day
  // tranches (e.g. ISAE4 T1/T2/T3) without treating refs as identity proof.
  const trancheSeq = (e: CanonicalIncomeEvent): number => {
    const ref = e.provenance.sourceReference ?? '';
    const m = /:T(\d+)$/.exec(ref);
    return m ? Number.parseInt(m[1]!, 10) : 0;
  };
  const byPaymentDateThenIdentity = (
    a: CanonicalIncomeEvent,
    b: CanonicalIncomeEvent,
  ): number => {
    const pa = a.paymentDate ?? '';
    const pb = b.paymentDate ?? '';
    if (pa < pb) return -1;
    if (pa > pb) return 1;
    if (a.ticker !== b.ticker) return a.ticker < b.ticker ? -1 : 1;
    const ta = trancheSeq(a);
    const tb = trancheSeq(b);
    if (ta !== tb) return ta - tb;
    const ra = a.provenance.sourceReference ?? '';
    const rb = b.provenance.sourceReference ?? '';
    if (ra !== rb) return ra < rb ? -1 : 1;
    if (a.identityKey < b.identityKey) return -1;
    if (a.identityKey > b.identityKey) return 1;
    return 0;
  };
  const futureDated = datedEvents
    .filter((e) => e.paymentDate! >= input.referenceDate)
    .sort(byPaymentDateThenIdentity);
  const pastDueUnconfirmed = datedEvents
    .filter((e) => e.paymentDate! < input.referenceDate)
    .sort(byPaymentDateThenIdentity);
  const upcoming: UpcomingIncomeSummary = Object.freeze({
    currency: scopeCurrency,
    receivableBalance,
    dated: Object.freeze(datedEvents),
    paymentDateUnknown: Object.freeze(
      provisionedEvents.filter((e) => e.paymentDate === null).sort(byPaymentDateThenIdentity),
    ),
    futureDated: Object.freeze(futureDated),
    pastDueUnconfirmed: Object.freeze(pastDueUnconfirmed),
    futureDatedNetTotal: accumulateBreakdown(futureDated, scopeCurrency).netTotal,
    pastDueUnconfirmedNetTotal: accumulateBreakdown(pastDueUnconfirmed, scopeCurrency).netTotal,
  });

  // Comparatives (strictly RECEIVED vs RECEIVED)
  const priorMonthYM = shiftYearMonth(refLocal.year, targetMonth, -1);
  const priorMonthComp = fmtYM(priorMonthYM.year, priorMonthYM.month);
  const priorMonthRec = accumulateBreakdown(
    receivedEvents.filter((e) => e.paymentDate!.startsWith(priorMonthComp)),
    scopeCurrency,
  );
  const monthOverMonth = buildComparative({
    currentPeriod: currentCompetence,
    priorPeriod: priorMonthComp,
    currentNet: curMonthRec.netTotal,
    priorNet: priorMonthRec.netTotal,
    cur: scopeCurrency,
    currentQuality: resolveMonthQuality(currentCompetence),
    priorQuality: resolveMonthQuality(priorMonthComp),
  });

  const priorYear = refLocal.year - 1;
  const sameMonthPriorYearComp = fmtYM(priorYear, targetMonth);
  const sameMonthPriorYearRec = accumulateBreakdown(
    receivedEvents.filter((e) => e.paymentDate!.startsWith(sameMonthPriorYearComp)),
    scopeCurrency,
  );
  const sameMonthYoY = buildComparative({
    currentPeriod: currentCompetence,
    priorPeriod: sameMonthPriorYearComp,
    currentNet: curMonthRec.netTotal,
    priorNet: sameMonthPriorYearRec.netTotal,
    cur: scopeCurrency,
    currentQuality: resolveMonthQuality(currentCompetence),
    priorQuality: resolveMonthQuality(sameMonthPriorYearComp),
  });

  const priorYtdStart = `${priorYear}-01-01`;
  const priorYtdEnd = `${priorYear}-${String(targetMonth).padStart(2, '0')}-${String(refLocal.day).padStart(2, '0')}`;
  const priorYtdRec = accumulateBreakdown(
    receivedEvents.filter((e) => e.paymentDate! >= priorYtdStart && e.paymentDate! <= priorYtdEnd),
    scopeCurrency,
  );
  const currentYtdQuality = resolveYtdQuality(refLocal.year, targetMonth);
  const priorYtdQuality = resolveYtdQuality(priorYear, targetMonth);

  const ytdYoY = buildComparative({
    currentPeriod: `${refLocal.year} YTD (até ${input.referenceDate})`,
    priorPeriod: `${priorYear} YTD (até ${priorYtdEnd})`,
    currentNet: ytdReceived.netTotal,
    priorNet: priorYtdRec.netTotal,
    cur: scopeCurrency,
    currentQuality: currentYtdQuality,
    priorQuality: priorYtdQuality,
  });

  // Annual summary
  const overallQuality = currentYtdQuality;
  const annualMonthlyAverageNet =
    overallQuality === 'INSUFFICIENT_DATA'
      ? null
      : roundDecimalHalfUp(divQ(ytdReceived.netTotal, String(targetMonth)), 2);

  let highestMonth: { competence: string; netTotal: string } | null = null;
  let lowestMonth: { competence: string; netTotal: string } | null = null;
  for (const b of monthlySeries) {
    if (b.year !== refLocal.year || b.month > targetMonth) continue;
    if (!Money.from(b.receivedNet, scopeCurrency).isPositive()) continue;
    if (
      !highestMonth ||
      Money.from(b.receivedNet, scopeCurrency).compare(
        Money.from(highestMonth.netTotal, scopeCurrency),
      ) > 0
    ) {
      highestMonth = { competence: b.competence, netTotal: b.receivedNet };
    }
    if (
      !lowestMonth ||
      Money.from(b.receivedNet, scopeCurrency).compare(
        Money.from(lowestMonth.netTotal, scopeCurrency),
      ) < 0
    ) {
      lowestMonth = { competence: b.competence, netTotal: b.receivedNet };
    }
  }

  const annualSummary: AnnualIncomeSummary = Object.freeze({
    year: refLocal.year,
    priorYear,
    receivedYtdGross: ytdReceived.grossTotal,
    receivedYtdTax: ytdReceived.taxTotal,
    receivedYtdNet: ytdReceived.netTotal,
    provisionedCurrentYearGross: provisionedCurrentYear.grossTotal,
    provisionedCurrentYearNet: provisionedCurrentYear.netTotal,
    priorYearSamePeriodNet: priorYtdRec.netTotal,
    monthlyAverageNet: annualMonthlyAverageNet,
    highestMonth,
    lowestMonth,
    yoy: ytdYoY,
    dataQuality: overallQuality,
  });

  return Object.freeze({
    engineVersion: INCOME_ENGINE_VERSION,
    referenceDate: input.referenceDate,
    scopeCurrency,
    excludedForeignEventsCount,
    excludedCurrencies: Object.freeze(Array.from(excludedCurrenciesSet).sort()),
    canonicalEventsCount: inScope.length,
    receivableBalance,
    summary: Object.freeze({
      currentMonth: currentCompetence,
      monthReceived: curMonthRec,
      monthProvisioned: curMonthProv,
      monthConfirmedTotalNet,
      ytdReceived,
      provisionedCurrentYear,
      trailing12Months,
      monthlyAverage12m: ttmMonthlyAverageNet,
      dataQuality: overallQuality,
    }),
    monthlySeries: Object.freeze(monthlySeries),
    annualSummary,
    comparatives: Object.freeze({
      monthOverMonth,
      sameMonthYoY,
      ytdYoY,
    }),
    topContributors: buildContributors(ytdRecEvents, scopeCurrency),
    byIncomeType: ytdRecEvents.length > 0 ? ytdReceived : emptyBreakdown(),
    upcoming,
    history: Object.freeze([...receivedEvents, ...provisionedEvents]),
  });
}

/** Shared history predicate (pagination, totals and export use identical semantics). */
export function matchesIncomeHistoryFilter(
  e: CanonicalIncomeEvent,
  filter: IncomeHistoryFilter,
): boolean {
  if (e.productStatus === null) return false; // exclude ANNOUNCED / CANCELLED
  if (filter.currency && e.currency !== filter.currency) return false;
  if (filter.accountId && e.accountId !== filter.accountId) return false;
  if (filter.assetId && e.assetId !== filter.assetId) return false;
  if (filter.ticker && !e.ticker.toLowerCase().includes(filter.ticker.trim().toLowerCase())) return false;
  if (filter.incomeType && e.incomeType !== filter.incomeType) return false;
  if (filter.status && filter.status !== 'ALL' && e.productStatus !== filter.status) return false;
  if (filter.year !== undefined) {
    const refDate = e.paymentDate ?? e.recordDate ?? e.declaredDate;
    if (!refDate || !refDate.startsWith(`${filter.year}-`)) return false;
  }
  if (filter.month !== undefined) {
    const refDate = e.paymentDate ?? e.recordDate ?? e.declaredDate;
    const expectedMonth = String(filter.month).padStart(2, '0');
    if (!refDate || refDate.slice(5, 7) !== expectedMonth) return false;
  }
  // APP-26E-HV01-R2 — explicit paymentDate range (inclusive civil bounds).
  // Undated events never enter a payment-date range as if dated.
  if (filter.from !== undefined || filter.to !== undefined) {
    if (e.paymentDate === null) return false;
    if (filter.from !== undefined && e.paymentDate < filter.from) return false;
    if (filter.to !== undefined && e.paymentDate > filter.to) return false;
  }
  return true;
}

/**
 * APP-26E-HV01-R2 — canonical totals over the FULL filtered set (never a
 * single page), segregated received vs provisioned buckets and by currency.
 * Exact decimal arithmetic; undiscriminated gross/tax (withholdingTax=null
 * from sources that do not separate them) never inflates gross-known sums.
 */
export function aggregateIncomeHistoryTotals(
  events: readonly CanonicalIncomeEvent[],
  filter: IncomeHistoryFilter,
  referenceDate: string,
): IncomeHistoryTotals {
  const scopeCurrency = (filter.currency ?? 'BRL').toUpperCase() as Currency;
  let excludedForeign = 0;
  const inScope: CanonicalIncomeEvent[] = [];
  for (const e of events) {
    if (!matchesIncomeHistoryFilter(e, { ...filter, currency: undefined })) continue;
    if (e.currency !== scopeCurrency) {
      excludedForeign += 1;
      continue;
    }
    inScope.push(e);
  }

  const bucketOf = (list: readonly CanonicalIncomeEvent[]): IncomeHistoryTotalsBucket => {
    let net = '0';
    let grossKnown: string | null = null;
    let taxKnown: string | null = null;
    let undiscriminated = 0;
    for (const e of list) {
      net = addM(net, e.netAmount, scopeCurrency);
      if (e.withholdingTax === null) {
        undiscriminated += 1;
      } else {
        grossKnown = addM(grossKnown ?? '0', e.grossAmount, scopeCurrency);
        taxKnown = addM(taxKnown ?? '0', e.withholdingTax, scopeCurrency);
      }
    }
    return Object.freeze({
      currency: scopeCurrency,
      netTotal: net,
      grossKnownTotal: grossKnown,
      taxKnownTotal: taxKnown,
      eventCount: list.length,
      undiscriminatedCount: undiscriminated,
    });
  };

  const received = inScope.filter((e) => e.productStatus === 'RECEIVED');
  const provisioned = inScope.filter((e) => e.productStatus === 'PROVISIONED');
  return Object.freeze({
    currency: scopeCurrency,
    referenceDate,
    received: bucketOf(received),
    provisionedFuture: bucketOf(
      provisioned.filter((e) => e.paymentDate !== null && e.paymentDate >= referenceDate),
    ),
    provisionedPastDueUnconfirmed: bucketOf(
      provisioned.filter((e) => e.paymentDate !== null && e.paymentDate < referenceDate),
    ),
    provisionedNoDate: bucketOf(provisioned.filter((e) => e.paymentDate === null)),
    filteredCount: inScope.length,
    excludedForeignEventsCount: excludedForeign,
  });
}

/**
 * Filters and cursor-paginates canonical income events for `GET /income/history`.
 */
export function filterAndPaginateIncomeHistory(
  events: readonly CanonicalIncomeEvent[],
  filter: IncomeHistoryFilter = {},
): IncomeHistoryPage {
  const limit = Math.min(Math.max(filter.limit ?? 25, 1), 100);

  const filtered = events.filter((e) => matchesIncomeHistoryFilter(e, filter));

  // Sort history newest-first by paymentDate DESC (unknown paymentDate first as upcoming), then identityKey
  const ordered = [...filtered].sort((a, b) => {
    const da = a.paymentDate ?? '9999-99-99';
    const db = b.paymentDate ?? '9999-99-99';
    if (da !== db) return db.localeCompare(da);
    return a.identityKey.localeCompare(b.identityKey);
  });

  let startIndex = 0;
  if (filter.cursor) {
    const idx = ordered.findIndex((e) => e.identityKey === filter.cursor);
    if (idx >= 0) startIndex = idx + 1;
  }

  const pageItems = ordered.slice(startIndex, startIndex + limit);
  const hasMore = startIndex + limit < ordered.length;
  const nextCursor = hasMore && pageItems.length > 0 ? pageItems[pageItems.length - 1]!.identityKey : null;

  return Object.freeze({
    data: Object.freeze(pageItems),
    meta: Object.freeze({
      limit,
      cursor: filter.cursor ?? null,
      nextCursor,
      hasMore,
      totalCount: ordered.length,
    }),
  });
}
