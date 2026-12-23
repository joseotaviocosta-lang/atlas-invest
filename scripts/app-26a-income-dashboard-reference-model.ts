import { createHash } from 'node:crypto';
import { Currency, LocalDate, Money, Quantity, Transaction } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';

/**
 * APP-26A — Read-Only, Test-Only Income Dashboard Reference Model
 *
 * STRICT INVARIANTS:
 * - Pure TypeScript, zero I/O, zero database writes, zero external provider calls.
 * - Zero JS IEEE 754 floating-point math for financial amounts or quantities:
 *   uses @atlas/domain Money and Quantity (Decimal.js backed) exclusively.
 * - Strict separation of RECEIVED vs PROVISIONED (ESTIMATED is out of scope).
 * - Fail-closed entitlement: ANNOUNCED without proven eligible quantity is never provisioned.
 * - Provisioned -> Paid transitions share a stable event identity (zero double count).
 * - Strict currency isolation: BRL domestic aggregates NEVER include USD/foreign events.
 * - No implied withholding tax: if withholdingTax is null/undefined, net === gross
 *   with tax === 0 and withholdingRecorded === false.
 * - No misleading growth: incomplete prior periods mark comparatives PARTIAL or INSUFFICIENT_DATA.
 */

export const INCOME_TYPES = ['DIVIDEND', 'JCP', 'FII_INCOME', 'OTHER_INCOME'] as const;
export type ReferenceIncomeType = (typeof INCOME_TYPES)[number];

export const CANONICAL_INCOME_STATUSES = [
  'ANNOUNCED',
  'ENTITLED',
  'PAYABLE',
  'PAID',
  'CANCELLED',
] as const;
export type CanonicalIncomeStatus = (typeof CANONICAL_INCOME_STATUSES)[number];

export type ProductIncomeStatus = 'PROVISIONED' | 'RECEIVED';

export type DataQualityStatus = 'COMPLETE' | 'PARTIAL' | 'INSUFFICIENT_DATA';

export type PaymentDateClassification = 'KNOWN_DATE' | 'CONFIRMED_PAYMENT_DATE_UNKNOWN';

export interface IncomeEventProvenance {
  readonly sourceType:
    | 'LEDGER_TRANSACTION'
    | 'B3_PROVENTOS_IMPORT'
    | 'BROKER_STATEMENT'
    | 'MANUAL_ENTRY'
    | 'FUTURE_CORPORATE_PROVIDER';
  readonly sourceName: string;
  readonly observedAt: string; // ISO-8601
  readonly officialEventRef?: string | null;
  readonly sourceIdentity: string;
}

export interface ReferenceIncomeEventInput {
  readonly eventId: string;
  readonly identityKey?: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly ticker: string;
  readonly incomeType: ReferenceIncomeType;
  readonly status: CanonicalIncomeStatus;
  readonly declaredDate?: string | null;
  readonly recordDate?: string | null; // Data COM
  readonly exDate?: string | null;
  readonly paymentDate?: string | null; // YYYY-MM-DD or null if unknown
  readonly eligibleQuantity?: string | null;
  readonly amountPerShare?: string | null;
  readonly grossAmount?: string | null;
  readonly withholdingTax?: string | null; // null/undefined => not recorded (never inferred)
  readonly currency: Currency | string;
  readonly source: string;
  readonly provenance: IncomeEventProvenance;
  readonly revision?: number;
  readonly paidTransactionId?: string | null;
}

export interface CanonicalReferenceIncomeEvent {
  readonly eventId: string;
  readonly identityKey: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly ticker: string;
  readonly incomeType: ReferenceIncomeType;
  readonly status: CanonicalIncomeStatus;
  readonly productStatus: ProductIncomeStatus | null; // null for ANNOUNCED / CANCELLED
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly exDate: string | null;
  readonly paymentDate: string | null;
  readonly paymentDateClassification: PaymentDateClassification;
  readonly eligibleQuantity: string | null;
  readonly amountPerShare: string | null;
  readonly grossAmount: string;
  readonly withholdingTax: string | null;
  readonly netAmount: string;
  readonly currency: Currency;
  readonly source: string;
  readonly provenance: IncomeEventProvenance;
  readonly revision: number;
  readonly paidTransactionId: string | null;
  readonly eventQuality: DataQualityStatus;
}

export interface TypeBreakdownBucket {
  readonly dividendsGross: string;
  readonly jcpGross: string;
  readonly jcpTax: string;
  readonly jcpNet: string;
  readonly fiiIncome: string;
  readonly otherIncome: string;
  readonly grossTotal: string;
  readonly taxTotal: string;
  readonly netTotal: string;
  readonly eventCount: number;
}

export interface MonthlyReferenceBucket {
  readonly year: number;
  readonly month: number;
  readonly competence: string; // YYYY-MM
  readonly received: TypeBreakdownBucket;
  readonly provisioned: TypeBreakdownBucket;
  readonly confirmedTotalNet: string;
  readonly dataQuality: DataQualityStatus;
}

export interface ComparativeMetric {
  readonly currentPeriod: string;
  readonly priorPeriod: string;
  readonly currentNet: string;
  readonly priorNet: string;
  readonly deltaNet: string;
  readonly deltaPercent: string | null; // null if prior is 0 or not comparable
  readonly comparable: boolean;
  readonly dataQuality: DataQualityStatus;
  readonly note: string | null;
}

export interface AssetContributorRow {
  readonly assetId: string;
  readonly ticker: string;
  readonly receivedGross: string;
  readonly receivedTax: string;
  readonly receivedNet: string;
  readonly sharePercent: string;
  readonly eventCount: number;
}

export interface IncomeDashboardReferenceOutput {
  readonly referenceDate: string;
  readonly scopeCurrency: Currency;
  readonly excludedForeignEventsCount: number;
  readonly excludedCurrencies: readonly string[];
  readonly canonicalEventsCount: number;
  readonly receivableBalance: {
    readonly grossTotal: string;
    readonly taxTotal: string;
    readonly netTotal: string;
    readonly datedCount: number;
    readonly unknownPaymentDateCount: number;
    readonly unknownPaymentDateNet: string;
  };
  readonly summary: {
    readonly currentMonth: string;
    readonly monthReceived: TypeBreakdownBucket;
    readonly monthProvisioned: TypeBreakdownBucket;
    readonly monthConfirmedTotalNet: string;
    readonly ytdReceived: TypeBreakdownBucket;
    readonly trailing12Months: {
      readonly windowStart: string;
      readonly windowEnd: string;
      readonly grossIncome: string;
      readonly taxTotal: string;
      readonly netIncome: string;
      readonly monthlyAverageNet: string;
      readonly payingAssetsCount: number;
      readonly contributionByAsset: readonly AssetContributorRow[];
      readonly dataQuality: DataQualityStatus;
    };
    readonly dataQuality: DataQualityStatus;
  };
  readonly monthlySeries: readonly MonthlyReferenceBucket[];
  readonly annualSummary: {
    readonly year: number;
    readonly priorYear: number;
    readonly totalReceivedGross: string;
    readonly totalReceivedTax: string;
    readonly totalReceivedNet: string;
    readonly monthlyAverageNet: string;
    readonly highestMonth: { readonly competence: string; readonly netTotal: string } | null;
    readonly lowestMonth: { readonly competence: string; readonly netTotal: string } | null;
    readonly ytdReceivedNet: string;
    readonly dataQuality: DataQualityStatus;
  };
  readonly comparatives: {
    readonly monthOverMonth: ComparativeMetric;
    readonly sameMonthYoY: ComparativeMetric;
    readonly ytdYoY: ComparativeMetric;
  };
  readonly topContributors: readonly AssetContributorRow[];
  readonly incomeTypeBreakdown: TypeBreakdownBucket;
  readonly upcomingCalendar: {
    readonly dated: readonly CanonicalReferenceIncomeEvent[];
    readonly unknownPaymentDate: readonly CanonicalReferenceIncomeEvent[];
  };
  readonly history: readonly CanonicalReferenceIncomeEvent[];
}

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

function roundDecimalHalfUp(value: string, decimals: number): string {
  // Exact decimal rounding using integer scaling via Quantity/Money string manipulation (zero JS float)
  const q = Quantity.from(value);
  const str = q.value;
  const neg = str.startsWith('-');
  const absStr = neg ? str.slice(1) : str;
  const [intPart = '0', fracPart = ''] = absStr.split('.');
  if (fracPart.length <= decimals) {
    if (decimals === 0) return (neg ? '-' : '') + intPart;
    return (neg ? '-' : '') + intPart + '.' + fracPart.padEnd(decimals, '0');
  }
  const keep = fracPart.slice(0, decimals);
  const nextDigit = Number(fracPart.charAt(decimals));
  let combined = BigInt(intPart + keep);
  if (nextDigit >= 5) {
    combined += 1n;
  }
  const combinedStr = combined.toString().padStart(decimals + 1, '0');
  if (decimals === 0) {
    return (neg && combined > 0n ? '-' : '') + combinedStr;
  }
  const outInt = combinedStr.slice(0, combinedStr.length - decimals);
  const outFrac = combinedStr.slice(combinedStr.length - decimals);
  return (neg && combined > 0n ? '-' : '') + `${outInt}.${outFrac}`;
}

export function buildIncomeEventIdentityKey(input: {
  portfolioId: string;
  accountId: string;
  assetId: string;
  incomeType: ReferenceIncomeType;
  entitlementDate: string; // recordDate (data COM) or exDate or paymentDate fallback
  sourceIdentity: string;
}): string {
  const payload = [
    input.portfolioId.trim(),
    input.accountId.trim(),
    input.assetId.trim(),
    input.incomeType,
    input.entitlementDate.trim(),
    input.sourceIdentity.trim(),
  ].join('|');
  return `INC:${createHash('sha256').update(payload).digest('hex').slice(0, 24)}`;
}

/**
 * Computes exact gross, withholding, and net amounts using @atlas/domain Money & Quantity.
 * Never infers withholding tax if not explicitly recorded.
 */
export function computeExactIncomeAmounts(input: {
  eligibleQuantity?: string | null;
  amountPerShare?: string | null;
  grossAmount?: string | null;
  withholdingTax?: string | null;
  currency: Currency;
}): {
  grossAmount: string;
  withholdingTax: string | null;
  netAmount: string;
} {
  let grossMoney: Money;
  if (input.eligibleQuantity != null && input.amountPerShare != null) {
    const computed = mulQ(input.eligibleQuantity, input.amountPerShare);
    grossMoney = Money.from(computed, input.currency);
  } else if (input.grossAmount != null) {
    grossMoney = Money.from(input.grossAmount, input.currency);
  } else {
    throw new Error('INCOME_AMOUNT_MISSING: provide either (eligibleQuantity & amountPerShare) or grossAmount');
  }

  if (grossMoney.isNegative()) {
    throw new Error(`INCOME_GROSS_NEGATIVE: '${grossMoney.amount}'`);
  }

  if (input.withholdingTax != null) {
    const taxMoney = Money.from(input.withholdingTax, input.currency);
    if (taxMoney.isNegative()) {
      throw new Error(`INCOME_TAX_NEGATIVE: '${taxMoney.amount}'`);
    }
    if (taxMoney.compare(grossMoney) > 0) {
      throw new Error(`INCOME_TAX_EXCEEDS_GROSS: tax '${taxMoney.amount}' > gross '${grossMoney.amount}'`);
    }
    const netMoney = grossMoney.subtract(taxMoney);
    return {
      grossAmount: grossMoney.amount,
      withholdingTax: taxMoney.amount,
      netAmount: netMoney.amount,
    };
  }

  return {
    grossAmount: grossMoney.amount,
    withholdingTax: null,
    netAmount: grossMoney.amount,
  };
}

/**
 * Deterministic historical holding replay at entitlement date (data COM / recordDate).
 * Uses @atlas/portfolio-engine replayPortfolio(asOfDate = entitlementDate).
 * Never uses current portfolio quantity. Works identically when costBasisStatus === 'INCOMPLETE'.
 */
export function resolveEligibleQuantityAtDate(input: {
  portfolioId: string;
  transactions: readonly Transaction[];
  assetId: string;
  accountId?: string;
  entitlementDate: string; // YYYY-MM-DD (data COM / recordDate)
}): {
  quantity: string;
  costBasisStatus: 'KNOWN' | 'INCOMPLETE' | 'NO_POSITION';
  asOfDate: string;
} {
  LocalDate.from(input.entitlementDate); // strict civil-date validation
  const replay = replayPortfolio({
    portfolioId: input.portfolioId,
    transactions: input.transactions,
    asOfDate: input.entitlementDate,
  });

  if (input.accountId) {
    const accState = replay.state.accounts.get(input.accountId);
    const assetState = accState?.assets.get(input.assetId);
    if (!assetState) {
      return { quantity: '0', costBasisStatus: 'NO_POSITION', asOfDate: input.entitlementDate };
    }
    return {
      quantity: assetState.quantity.value,
      costBasisStatus: assetState.costBasisStatus,
      asOfDate: input.entitlementDate,
    };
  }

  const assetState = replay.state.assets.get(input.assetId);
  if (!assetState) {
    return { quantity: '0', costBasisStatus: 'NO_POSITION', asOfDate: input.entitlementDate };
  }
  return {
    quantity: assetState.quantity.value,
    costBasisStatus: assetState.costBasisStatus,
    asOfDate: input.entitlementDate,
  };
}

const STATUS_PRECEDENCE: Readonly<Record<CanonicalIncomeStatus, number>> = {
  ANNOUNCED: 1,
  ENTITLED: 2,
  PAYABLE: 3,
  PAID: 4,
  CANCELLED: 5,
};

/**
 * Resolves a stream of append-only income state transitions into canonical current state
 * keyed by `identityKey`. Guarantees:
 * - Idempotency: re-importing the same event/revision does not duplicate.
 * - PROVISIONED -> PAID transition collapses into a single PAID canonical event (zero double count).
 * - Fail-closed: ANNOUNCED events without proven entitlement have productStatus = null and are never provisioned.
 */
export function resolveCanonicalIncomeEvents(
  inputs: readonly ReferenceIncomeEventInput[],
): readonly CanonicalReferenceIncomeEvent[] {
  const byIdentity = new Map<string, CanonicalReferenceIncomeEvent>();

  for (const raw of inputs) {
    const entitlementRef = raw.recordDate ?? raw.exDate ?? raw.paymentDate ?? raw.declaredDate ?? raw.eventId;
    const identityKey =
      raw.identityKey ??
      buildIncomeEventIdentityKey({
        portfolioId: raw.portfolioId,
        accountId: raw.accountId,
        assetId: raw.assetId,
        incomeType: raw.incomeType,
        entitlementDate: entitlementRef,
        sourceIdentity: raw.provenance.sourceIdentity,
      });

    const currency = raw.currency as Currency;
    const amounts = computeExactIncomeAmounts({
      eligibleQuantity: raw.eligibleQuantity,
      amountPerShare: raw.amountPerShare,
      grossAmount: raw.grossAmount,
      withholdingTax: raw.withholdingTax,
      currency,
    });

    // Fail-closed entitlement check: ENTITLED/PAYABLE requires proven positive eligibleQuantity
    // (or explicit grossAmount backed by broker/B3 statement provenance). ANNOUNCED is never provisioned.
    let productStatus: ProductIncomeStatus | null = null;
    if (raw.status === 'PAID') {
      productStatus = 'RECEIVED';
    } else if (raw.status === 'ENTITLED' || raw.status === 'PAYABLE') {
      const hasProvenRight =
        raw.eligibleQuantity != null
          ? Quantity.from(raw.eligibleQuantity).isPositive()
          : raw.provenance.sourceType === 'B3_PROVENTOS_IMPORT' ||
            raw.provenance.sourceType === 'BROKER_STATEMENT';
      productStatus = hasProvenRight ? 'PROVISIONED' : null;
    }

    const paymentDate = raw.paymentDate ?? null;
    const paymentDateClassification: PaymentDateClassification = paymentDate
      ? 'KNOWN_DATE'
      : 'CONFIRMED_PAYMENT_DATE_UNKNOWN';

    const eventQuality: DataQualityStatus =
      raw.recordDate && paymentDate && raw.eligibleQuantity ? 'COMPLETE' : 'PARTIAL';

    const candidate: CanonicalReferenceIncomeEvent = Object.freeze({
      eventId: raw.eventId,
      identityKey,
      portfolioId: raw.portfolioId,
      accountId: raw.accountId,
      assetId: raw.assetId,
      ticker: raw.ticker,
      incomeType: raw.incomeType,
      status: raw.status,
      productStatus,
      declaredDate: raw.declaredDate ?? null,
      recordDate: raw.recordDate ?? null,
      exDate: raw.exDate ?? null,
      paymentDate,
      paymentDateClassification,
      eligibleQuantity: raw.eligibleQuantity ?? null,
      amountPerShare: raw.amountPerShare ?? null,
      grossAmount: amounts.grossAmount,
      withholdingTax: amounts.withholdingTax,
      netAmount: amounts.netAmount,
      currency,
      source: raw.source,
      provenance: Object.freeze({ ...raw.provenance }),
      revision: raw.revision ?? 1,
      paidTransactionId: raw.paidTransactionId ?? null,
      eventQuality,
    });

    const existing = byIdentity.get(identityKey);
    if (!existing) {
      byIdentity.set(identityKey, candidate);
    } else {
      const candRank = STATUS_PRECEDENCE[candidate.status];
      const existRank = STATUS_PRECEDENCE[existing.status];
      if (candRank > existRank || (candRank === existRank && candidate.revision >= existing.revision)) {
        byIdentity.set(identityKey, candidate);
      }
    }
  }

  return Object.freeze(
    Array.from(byIdentity.values()).sort((a, b) => {
      const da = a.paymentDate ?? '9999-99-99';
      const db = b.paymentDate ?? '9999-99-99';
      if (da !== db) return da.localeCompare(db);
      if (a.ticker !== b.ticker) return a.ticker.localeCompare(b.ticker);
      return a.identityKey.localeCompare(b.identityKey);
    }),
  );
}

function emptyBreakdown(): TypeBreakdownBucket {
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
  events: readonly CanonicalReferenceIncomeEvent[],
  cur: Currency,
): TypeBreakdownBucket {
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

function buildContributors(
  events: readonly CanonicalReferenceIncomeEvent[],
  cur: Currency,
): readonly AssetContributorRow[] {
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
  const rows: AssetContributorRow[] = Array.from(byAsset.values())
    .sort((a, b) => {
      const cmp = Money.from(b.net, cur).compare(Money.from(a.net, cur));
      if (cmp !== 0) return cmp;
      return a.ticker.localeCompare(b.ticker);
    })
    .map((r) => {
      const sharePct = totalNetMoney.isPositive()
        ? roundDecimalHalfUp(mulQ(divQ(r.net, totalNet), '100'), 2)
        : '0.00';
      return Object.freeze({
        assetId: r.assetId,
        ticker: r.ticker,
        receivedGross: r.gross,
        receivedTax: r.tax,
        receivedNet: r.net,
        sharePercent: sharePct,
        eventCount: r.count,
      });
    });

  return Object.freeze(rows);
}

function shiftYearMonth(year: number, month: number, deltaMonths: number): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + deltaMonths;
  const outYear = Math.floor(zeroBased / 12);
  const outMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return { year: outYear, month: outMonth };
}

function fmtYM(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

function buildComparative(input: {
  currentPeriod: string;
  priorPeriod: string;
  currentNet: string;
  priorNet: string;
  cur: Currency;
  currentQuality: DataQualityStatus;
  priorQuality: DataQualityStatus;
}): ComparativeMetric {
  const deltaNet = subM(input.currentNet, input.priorNet, input.cur);
  const priorMoney = Money.from(input.priorNet, input.cur);

  let dataQuality: DataQualityStatus = 'COMPLETE';
  let comparable = true;
  let note: string | null = null;

  if (input.currentQuality === 'INSUFFICIENT_DATA' || input.priorQuality === 'INSUFFICIENT_DATA') {
    dataQuality = 'INSUFFICIENT_DATA';
    comparable = false;
    note = 'Base histórica insuficiente para comparação confiável.';
  } else if (input.currentQuality === 'PARTIAL' || input.priorQuality === 'PARTIAL') {
    dataQuality = 'PARTIAL';
    comparable = false;
    note = 'Histórico parcial em pelo menos um dos períodos; variação percentual suprimida para evitar crescimento enganoso.';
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
    note,
  });
}

export function buildIncomeDashboardReference(input: {
  readonly events: readonly ReferenceIncomeEventInput[];
  readonly referenceDate: string; // YYYY-MM-DD
  readonly scopeCurrency?: Currency;
  /** Optional explicit coverage quality per year (e.g. { 2025: 'PARTIAL', 2026: 'COMPLETE' }) */
  readonly yearCoverageQuality?: Readonly<Record<number, DataQualityStatus>>;
  /** Optional explicit coverage quality per month YYYY-MM */
  readonly monthCoverageQuality?: Readonly<Record<string, DataQualityStatus>>;
}): IncomeDashboardReferenceOutput {
  const refLocal = LocalDate.from(input.referenceDate);
  const scopeCurrency: Currency = input.scopeCurrency ?? 'BRL';
  const targetYear = refLocal.year;
  const targetMonth = refLocal.month;
  const currentCompetence = fmtYM(targetYear, targetMonth);

  const allCanonical = resolveCanonicalIncomeEvents(input.events);

  const inScope: CanonicalReferenceIncomeEvent[] = [];
  const excludedCurrenciesSet = new Set<string>();
  let excludedForeignEventsCount = 0;

  for (const evt of allCanonical) {
    if (evt.currency !== scopeCurrency) {
      excludedForeignEventsCount += 1;
      excludedCurrenciesSet.add(evt.currency);
      continue;
    }
    if (evt.status === 'CANCELLED') continue;
    inScope.push(evt);
  }

  const receivedEvents = inScope.filter((e) => e.productStatus === 'RECEIVED' && e.paymentDate !== null);
  const provisionedEvents = inScope.filter((e) => e.productStatus === 'PROVISIONED');

  const resolveYearQuality = (yr: number): DataQualityStatus => {
    if (input.yearCoverageQuality && input.yearCoverageQuality[yr]) {
      return input.yearCoverageQuality[yr]!;
    }
    const yearEvts = receivedEvents.filter((e) => e.paymentDate!.startsWith(`${yr}-`));
    if (yearEvts.length === 0) return 'INSUFFICIENT_DATA';
    return 'COMPLETE';
  };

  const resolveMonthQuality = (comp: string): DataQualityStatus => {
    if (input.monthCoverageQuality && input.monthCoverageQuality[comp]) {
      return input.monthCoverageQuality[comp]!;
    }
    const yr = Number(comp.slice(0, 4));
    if (input.yearCoverageQuality && input.yearCoverageQuality[yr]) {
      return input.yearCoverageQuality[yr]!;
    }
    return 'COMPLETE';
  };

  // Monthly series Jan..Dec for targetYear
  const monthlySeries: MonthlyReferenceBucket[] = [];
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
        received: recB,
        provisioned: provB,
        confirmedTotalNet,
        dataQuality: resolveMonthQuality(comp),
      }),
    );
  }

  // Current month
  const currentMonthBucket = monthlySeries[targetMonth - 1]!;

  // YTD received (Jan 1 of targetYear through referenceDate)
  const ytdStart = `${targetYear}-01-01`;
  const ytdRecEvents = receivedEvents.filter(
    (e) => e.paymentDate! >= ytdStart && e.paymentDate! <= input.referenceDate,
  );
  const ytdReceived = accumulateBreakdown(ytdRecEvents, scopeCurrency);

  // TTM (Trailing 12 Months: 12 calendar months ending in currentCompetence)
  const ttmStartYM = shiftYearMonth(targetYear, targetMonth, -11);
  const ttmStartComp = fmtYM(ttmStartYM.year, ttmStartYM.month);
  const ttmRecEvents = receivedEvents.filter((e) => {
    const comp = e.paymentDate!.slice(0, 7);
    return comp >= ttmStartComp && comp <= currentCompetence;
  });
  const ttmBreakdown = accumulateBreakdown(ttmRecEvents, scopeCurrency);
  const ttmMonthlyAvg = roundDecimalHalfUp(divQ(ttmBreakdown.netTotal, '12'), 2);
  const ttmContributors = buildContributors(ttmRecEvents, scopeCurrency);
  const ttmYears = new Set([ttmStartYM.year, targetYear]);
  let ttmQuality: DataQualityStatus = 'COMPLETE';
  for (const yr of ttmYears) {
    const yq = resolveYearQuality(yr);
    if (yq === 'INSUFFICIENT_DATA') {
      ttmQuality = 'INSUFFICIENT_DATA';
      break;
    }
    if (yq === 'PARTIAL') ttmQuality = 'PARTIAL';
  }
  if (ttmRecEvents.length === 0 && ttmQuality === 'COMPLETE') {
    ttmQuality = 'INSUFFICIENT_DATA';
  }

  // Receivable balance (all provisioned not paid, including CONFIRMED_PAYMENT_DATE_UNKNOWN)
  const datedProvisioned = provisionedEvents.filter((e) => e.paymentDate !== null);
  const unknownDateProvisioned = provisionedEvents.filter((e) => e.paymentDate === null);
  const recBalBreakdown = accumulateBreakdown(provisionedEvents, scopeCurrency);
  const unknownDateBreakdown = accumulateBreakdown(unknownDateProvisioned, scopeCurrency);

  // Annual summary (targetYear received)
  const yearRecEvents = receivedEvents.filter((e) => e.paymentDate!.startsWith(`${targetYear}-`));
  const yearBreakdown = accumulateBreakdown(yearRecEvents, scopeCurrency);
  const monthsElapsed = targetMonth;
  const annualAvg = roundDecimalHalfUp(divQ(yearBreakdown.netTotal, String(monthsElapsed)), 2);

  const nonEmptyReceivedMonths = monthlySeries
    .slice(0, monthsElapsed)
    .filter((b) => Money.from(b.received.netTotal, scopeCurrency).isPositive());

  let highestMonth: { competence: string; netTotal: string } | null = null;
  let lowestMonth: { competence: string; netTotal: string } | null = null;
  for (const b of nonEmptyReceivedMonths) {
    if (
      !highestMonth ||
      Money.from(b.received.netTotal, scopeCurrency).compare(
        Money.from(highestMonth.netTotal, scopeCurrency),
      ) > 0
    ) {
      highestMonth = { competence: b.competence, netTotal: b.received.netTotal };
    }
    if (
      !lowestMonth ||
      Money.from(b.received.netTotal, scopeCurrency).compare(
        Money.from(lowestMonth.netTotal, scopeCurrency),
      ) < 0
    ) {
      lowestMonth = { competence: b.competence, netTotal: b.received.netTotal };
    }
  }

  // Comparatives (strictly RECEIVED vs RECEIVED)
  const priorMonthYM = shiftYearMonth(targetYear, targetMonth, -1);
  const priorMonthComp = fmtYM(priorMonthYM.year, priorMonthYM.month);
  const priorMonthRec = accumulateBreakdown(
    receivedEvents.filter((e) => e.paymentDate!.startsWith(priorMonthComp)),
    scopeCurrency,
  );
  const monthOverMonth = buildComparative({
    currentPeriod: currentCompetence,
    priorPeriod: priorMonthComp,
    currentNet: currentMonthBucket.received.netTotal,
    priorNet: priorMonthRec.netTotal,
    cur: scopeCurrency,
    currentQuality: resolveMonthQuality(currentCompetence),
    priorQuality: resolveMonthQuality(priorMonthComp),
  });

  const priorYear = targetYear - 1;
  const sameMonthPriorYearComp = fmtYM(priorYear, targetMonth);
  const sameMonthPriorYearRec = accumulateBreakdown(
    receivedEvents.filter((e) => e.paymentDate!.startsWith(sameMonthPriorYearComp)),
    scopeCurrency,
  );
  const sameMonthYoY = buildComparative({
    currentPeriod: currentCompetence,
    priorPeriod: sameMonthPriorYearComp,
    currentNet: currentMonthBucket.received.netTotal,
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
  const ytdYoY = buildComparative({
    currentPeriod: `${targetYear} YTD (até ${input.referenceDate})`,
    priorPeriod: `${priorYear} YTD (até ${priorYtdEnd})`,
    currentNet: ytdReceived.netTotal,
    priorNet: priorYtdRec.netTotal,
    cur: scopeCurrency,
    currentQuality: resolveYearQuality(targetYear),
    priorQuality: resolveYearQuality(priorYear),
  });

  const overallQuality = resolveYearQuality(targetYear);

  return Object.freeze({
    referenceDate: input.referenceDate,
    scopeCurrency,
    excludedForeignEventsCount,
    excludedCurrencies: Object.freeze(Array.from(excludedCurrenciesSet).sort()),
    canonicalEventsCount: inScope.length,
    receivableBalance: Object.freeze({
      grossTotal: recBalBreakdown.grossTotal,
      taxTotal: recBalBreakdown.taxTotal,
      netTotal: recBalBreakdown.netTotal,
      datedCount: datedProvisioned.length,
      unknownPaymentDateCount: unknownDateProvisioned.length,
      unknownPaymentDateNet: unknownDateBreakdown.netTotal,
    }),
    summary: Object.freeze({
      currentMonth: currentCompetence,
      monthReceived: currentMonthBucket.received,
      monthProvisioned: currentMonthBucket.provisioned,
      monthConfirmedTotalNet: currentMonthBucket.confirmedTotalNet,
      ytdReceived,
      trailing12Months: Object.freeze({
        windowStart: ttmStartComp,
        windowEnd: currentCompetence,
        grossIncome: ttmBreakdown.grossTotal,
        taxTotal: ttmBreakdown.taxTotal,
        netIncome: ttmBreakdown.netTotal,
        monthlyAverageNet: ttmMonthlyAvg,
        payingAssetsCount: ttmContributors.length,
        contributionByAsset: ttmContributors,
        dataQuality: ttmQuality,
      }),
      dataQuality: overallQuality,
    }),
    monthlySeries: Object.freeze(monthlySeries),
    annualSummary: Object.freeze({
      year: targetYear,
      priorYear,
      totalReceivedGross: yearBreakdown.grossTotal,
      totalReceivedTax: yearBreakdown.taxTotal,
      totalReceivedNet: yearBreakdown.netTotal,
      monthlyAverageNet: annualAvg,
      highestMonth,
      lowestMonth,
      ytdReceivedNet: ytdReceived.netTotal,
      dataQuality: overallQuality,
    }),
    comparatives: Object.freeze({
      monthOverMonth,
      sameMonthYoY,
      ytdYoY,
    }),
    topContributors: buildContributors(ytdRecEvents, scopeCurrency),
    incomeTypeBreakdown: ytdReceived.eventCount > 0 ? ytdReceived : emptyBreakdown(),
    upcomingCalendar: Object.freeze({
      dated: Object.freeze(datedProvisioned),
      unknownPaymentDate: Object.freeze(unknownDateProvisioned),
    }),
    history: Object.freeze([...receivedEvents, ...provisionedEvents]),
  });
}
