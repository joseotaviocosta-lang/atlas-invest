/**
 * APP-23D-R3 — Domestic Performance Confidence Model (pure, deterministic).
 *
 * This module contains ONLY derivation logic over already-fetched facts. It has
 * no I/O, no NestJS/Prisma imports and no financial arithmetic. It answers a
 * different question than TWR: given the evidence available for a period, how
 * confident can we be that the computed return is economically interpretable?
 *
 * It never changes TWR/XIRR/benchmark values and never creates synthetic
 * financial events.
 */

export const PERFORMANCE_CONFIDENCE_STATUSES = ['COMPLETE', 'PARTIAL', 'UNAVAILABLE'] as const;
export type PerformanceConfidenceStatus = (typeof PERFORMANCE_CONFIDENCE_STATUSES)[number];

export const PERFORMANCE_GAP_SEVERITIES = ['INFO', 'WARNING', 'BLOCKING'] as const;
export type PerformanceGapSeverity = (typeof PERFORMANCE_GAP_SEVERITIES)[number];

export const PERFORMANCE_GAP_CATEGORIES = [
  'MISSING_EXTERNAL_CASH_FLOWS',
  'INCOMPLETE_OPENING_POSITION_HISTORY',
  'TRANSFER_IN_COST_INCOMPLETE',
  'CORPORATE_ACTION_GAP',
  'QUOTE_DISCONTINUITY',
  'PARTIAL_VALUATION_COVERAGE',
  'MISSING_QUOTE_HISTORY',
  'UNKNOWN_OPENING_CAPITAL',
  'OTHER',
] as const;
export type PerformanceGapCategory = (typeof PERFORMANCE_GAP_CATEGORIES)[number];

export const PERFORMANCE_GAP_IMPACTS = ['TWR', 'SERIES', 'OPENING'] as const;
export type PerformanceGapImpact = (typeof PERFORMANCE_GAP_IMPACTS)[number];

export interface PerformanceGap {
  code: PerformanceGapCategory;
  severity: PerformanceGapSeverity;
  /** Affected interval for the selected period. */
  fromDate: string;
  toDate: string | null;
  /** Canonical historical evidence date(s), independent of the selected period. */
  evidenceFromDate: string;
  evidenceToDate: string | null;
  ongoing: boolean;
  affectedAssetIds: readonly string[];
  affectedTickers: readonly string[];
  impacts: readonly PerformanceGapImpact[];
  /** Internal/diagnostic only. Never rendered verbatim in primary UX. */
  detail?: string;
}

export interface PerformanceConfidence {
  status: PerformanceConfidenceStatus;
  gaps: readonly PerformanceGap[];
}

export type OpeningQuoteStatus = 'EXACT' | 'PREVIOUS_TRADING_DAY' | 'UNAVAILABLE';

export interface PerformanceOpeningPositionInput {
  assetId: string;
  ticker: string | null;
  costBasisStatus: string;
  quoteStatus: OpeningQuoteStatus;
}

export interface PerformanceTransferInput {
  date: string;
  assetId: string;
  ticker: string | null;
}

export interface PerformanceAnomalyInput {
  assetId: string;
  ticker: string | null;
  date: string;
  kind: 'CORPORATE_ACTION_GAP' | 'QUOTE_DISCONTINUITY';
  /** Internal/diagnostic only (e.g. observed ratio). */
  detail?: string;
}

export interface PerformanceValuationCoverageInput {
  totalDates: number;
  partialDates: readonly string[];
  unavailableDates: readonly string[];
  openingStatus: PerformanceConfidenceStatus;
  endingStatus: PerformanceConfidenceStatus;
}

export interface PerformanceConfidenceInput {
  startDate: string;
  endDate: string;
  isInception: boolean;
  twrAvailable: boolean;
  externalFlowCount: number;
  capitalMovementCount: number;
  openingCapitalUnknown: boolean;
  transfers: readonly PerformanceTransferInput[];
  openingPositions: readonly PerformanceOpeningPositionInput[];
  coverage: PerformanceValuationCoverageInput;
  anomalies: readonly PerformanceAnomalyInput[];
}

export interface PerformanceConfidenceResult {
  twr: PerformanceConfidence;
  series: PerformanceConfidence;
  opening: PerformanceConfidence;
  gaps: readonly PerformanceGap[];
}

const SEVERITY_RANK: Record<PerformanceGapSeverity, number> = {
  BLOCKING: 3,
  WARNING: 2,
  INFO: 1,
};

function inRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

function uniqueStrings(values: readonly string[]): string[] {
  return Array.from(new Set(values));
}

function sortGaps(gaps: readonly PerformanceGap[]): PerformanceGap[] {
  return [...gaps].sort((a, b) => {
    const bySeverity = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (bySeverity !== 0) return bySeverity;
    if (a.code !== b.code) return a.code < b.code ? -1 : 1;
    if (a.fromDate !== b.fromDate) return a.fromDate < b.fromDate ? -1 : 1;
    const aAsset = a.affectedAssetIds[0] ?? '';
    const bAsset = b.affectedAssetIds[0] ?? '';
    return aAsset < bAsset ? -1 : aAsset > bAsset ? 1 : 0;
  });
}

function mergeAnomalyGaps(anomalies: readonly PerformanceGap[]): PerformanceGap[] {
  const byKey = new Map<string, PerformanceGap>();
  for (const anomaly of anomalies) {
    const assetKey = anomaly.affectedAssetIds[0] ?? '';
    const key = `${anomaly.code}::${assetKey}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...anomaly });
      continue;
    }
    byKey.set(key, {
      ...existing,
      fromDate: existing.fromDate < anomaly.fromDate ? existing.fromDate : anomaly.fromDate,
      toDate:
        existing.toDate === null || anomaly.toDate === null
          ? null
          : existing.toDate > anomaly.toDate
            ? existing.toDate
            : anomaly.toDate,
      evidenceFromDate:
        existing.evidenceFromDate < anomaly.evidenceFromDate
          ? existing.evidenceFromDate
          : anomaly.evidenceFromDate,
      evidenceToDate:
        existing.evidenceToDate === null || anomaly.evidenceToDate === null
          ? null
          : existing.evidenceToDate > anomaly.evidenceToDate
            ? existing.evidenceToDate
            : anomaly.evidenceToDate,
      ongoing: existing.ongoing || anomaly.ongoing,
      affectedAssetIds: uniqueStrings([...existing.affectedAssetIds, ...anomaly.affectedAssetIds]),
      affectedTickers: uniqueStrings([...existing.affectedTickers, ...anomaly.affectedTickers]),
      impacts: uniqueStrings([...existing.impacts, ...anomaly.impacts]) as PerformanceGapImpact[],
      detail: existing.detail ?? anomaly.detail,
    });
  }
  return Array.from(byKey.values());
}

function confidenceFor(
  gaps: readonly PerformanceGap[],
  impact: PerformanceGapImpact,
): PerformanceConfidence {
  const relevant = sortGaps(gaps.filter((gap) => gap.impacts.includes(impact)));
  if (relevant.some((gap) => gap.severity === 'BLOCKING')) {
    return { status: 'UNAVAILABLE', gaps: relevant };
  }
  if (relevant.some((gap) => gap.severity === 'WARNING')) {
    return { status: 'PARTIAL', gaps: relevant };
  }
  return { status: 'COMPLETE', gaps: relevant };
}

/**
 * Derives confidence for TWR, series and opening state from deterministic facts.
 *
 * Aggregation rules:
 * - BLOCKING gap affecting an area  -> UNAVAILABLE for that area
 * - WARNING gap affecting an area   -> PARTIAL for that area
 * - no relevant gap                 -> COMPLETE
 *
 * Gaps are scoped by impact so that, for example, an incomplete acquisition cost
 * on an opening holding downgrades OPENING but does not downgrade TWR unless it
 * also contaminates market value (missing quote / anomaly).
 */
export function derivePerformanceConfidence(
  input: PerformanceConfidenceInput,
): PerformanceConfidenceResult {
  const { startDate, endDate } = input;
  const gaps: PerformanceGap[] = [];
  const openingAssetIds = new Set(input.openingPositions.map((position) => position.assetId));

  if (!input.twrAvailable) {
    gaps.push({
      code: 'MISSING_QUOTE_HISTORY',
      severity: 'BLOCKING',
      fromDate: startDate,
      toDate: endDate,
      evidenceFromDate: startDate,
      evidenceToDate: endDate,
      ongoing: false,
      affectedAssetIds: [],
      affectedTickers: [],
      impacts: ['TWR'],
      detail: 'No TWR value could be computed for the selected period.',
    });
  }

  // A. External cash-flow evidence.
  if (
    input.externalFlowCount === 0 &&
    (input.capitalMovementCount > 0 || input.openingCapitalUnknown)
  ) {
    gaps.push({
      code: 'MISSING_EXTERNAL_CASH_FLOWS',
      severity: 'WARNING',
      fromDate: startDate,
      toDate: null,
      evidenceFromDate: startDate,
      evidenceToDate: null,
      ongoing: true,
      affectedAssetIds: [],
      affectedTickers: [],
      impacts: ['TWR', 'SERIES'],
      detail:
        'No DEPOSIT/WITHDRAWAL records; internal BUY/SELL/TRANSFER movements are not external flows.',
    });
  }

  if (input.openingCapitalUnknown) {
    gaps.push({
      code: 'UNKNOWN_OPENING_CAPITAL',
      severity: 'WARNING',
      fromDate: startDate,
      toDate: startDate,
      evidenceFromDate: startDate,
      evidenceToDate: startDate,
      ongoing: false,
      affectedAssetIds: [],
      affectedTickers: [],
      impacts: ['TWR'],
      detail: 'The opening market value is not the total economic capital deployed over the period.',
    });
  }

  // B. Transfer-in evidence within the selected interval.
  const inPeriodTransfers = input.transfers.filter((transfer) =>
    inRange(transfer.date, startDate, endDate),
  );
  if (inPeriodTransfers.length > 0) {
    const transferFrom = inPeriodTransfers.reduce(
      (min, transfer) => (transfer.date < min ? transfer.date : min),
      inPeriodTransfers[0]!.date,
    );
    const transferTo = inPeriodTransfers.reduce(
      (max, transfer) => (transfer.date > max ? transfer.date : max),
      inPeriodTransfers[0]!.date,
    );
    gaps.push({
      code: 'TRANSFER_IN_COST_INCOMPLETE',
      severity: 'WARNING',
      fromDate: transferFrom,
      toDate: transferTo,
      evidenceFromDate: transferFrom,
      evidenceToDate: transferTo,
      ongoing: false,
      affectedAssetIds: uniqueStrings(inPeriodTransfers.map((transfer) => transfer.assetId)),
      affectedTickers: uniqueStrings(
        inPeriodTransfers
          .map((transfer) => transfer.ticker)
          .filter((ticker): ticker is string => Boolean(ticker)),
      ),
      impacts: ['TWR', 'SERIES'],
      detail: `${inPeriodTransfers.length} TRANSFER_IN event(s) without external flow or complete historical cost.`,
    });
  }

  // C. Opening position evidence.
  const incompleteOpening = input.openingPositions.filter(
    (position) => position.costBasisStatus === 'INCOMPLETE',
  );
  if (incompleteOpening.length > 0) {
    gaps.push({
      code: 'INCOMPLETE_OPENING_POSITION_HISTORY',
      severity: 'WARNING',
      fromDate: startDate,
      toDate: startDate,
      evidenceFromDate: startDate,
      evidenceToDate: startDate,
      ongoing: false,
      affectedAssetIds: uniqueStrings(incompleteOpening.map((position) => position.assetId)),
      affectedTickers: uniqueStrings(
        incompleteOpening
          .map((position) => position.ticker)
          .filter((ticker): ticker is string => Boolean(ticker)),
      ),
      impacts: ['OPENING'],
      detail: 'Opening holdings include assets with incomplete historical acquisition cost.',
    });
  }

  const unpricedOpening = input.openingPositions.filter(
    (position) => position.quoteStatus === 'UNAVAILABLE',
  );
  if (unpricedOpening.length > 0) {
    gaps.push({
      code: 'MISSING_QUOTE_HISTORY',
      severity: input.coverage.openingStatus === 'UNAVAILABLE' ? 'BLOCKING' : 'WARNING',
      fromDate: startDate,
      toDate: startDate,
      evidenceFromDate: startDate,
      evidenceToDate: startDate,
      ongoing: false,
      affectedAssetIds: uniqueStrings(unpricedOpening.map((position) => position.assetId)),
      affectedTickers: uniqueStrings(
        unpricedOpening
          .map((position) => position.ticker)
          .filter((ticker): ticker is string => Boolean(ticker)),
      ),
      impacts: ['OPENING', 'TWR', 'SERIES'],
      detail: 'Opening holdings have no available quote at the period start.',
    });
  }

  // D. Valuation coverage.
  if (
    input.coverage.openingStatus === 'UNAVAILABLE' ||
    input.coverage.endingStatus === 'UNAVAILABLE'
  ) {
    gaps.push({
      code: 'PARTIAL_VALUATION_COVERAGE',
      severity: 'BLOCKING',
      fromDate: startDate,
      toDate: endDate,
      evidenceFromDate: startDate,
      evidenceToDate: endDate,
      ongoing: false,
      affectedAssetIds: [],
      affectedTickers: [],
      impacts: ['TWR', 'SERIES', 'OPENING'],
      detail: 'The opening or ending portfolio valuation is unavailable.',
    });
  } else if (
    input.coverage.openingStatus === 'PARTIAL' ||
    input.coverage.endingStatus === 'PARTIAL'
  ) {
    gaps.push({
      code: 'PARTIAL_VALUATION_COVERAGE',
      severity: 'WARNING',
      fromDate: startDate,
      toDate: endDate,
      evidenceFromDate: startDate,
      evidenceToDate: endDate,
      ongoing: false,
      affectedAssetIds: [],
      affectedTickers: [],
      impacts: ['TWR', 'SERIES', 'OPENING'],
      detail: 'The opening or ending valuation only covers part of the open positions.',
    });
  } else {
    const partialDates = [...input.coverage.partialDates];
    const unavailableDates = [...input.coverage.unavailableDates];
    const internalDates = [...partialDates, ...unavailableDates].sort();
    if (internalDates.length > 0) {
      gaps.push({
        code: 'PARTIAL_VALUATION_COVERAGE',
        severity: 'WARNING',
        fromDate: internalDates[0]!,
        toDate: internalDates[internalDates.length - 1]!,
        evidenceFromDate: internalDates[0]!,
        evidenceToDate: internalDates[internalDates.length - 1]!,
        ongoing: false,
        affectedAssetIds: [],
        affectedTickers: [],
        impacts: ['SERIES'],
        detail: `${internalDates.length} display date(s) with partial or unavailable valuation coverage.`,
      });
    }
  }

  // E. Corporate action / quote continuity anomalies.
  const anomalyGaps: PerformanceGap[] = [];
  for (const anomaly of input.anomalies) {
    const anomalyInPeriod = inRange(anomaly.date, startDate, endDate);
    const heldAtOpening = openingAssetIds.has(anomaly.assetId);
    // An old anomaly unrelated to the period's opening state must not pollute it.
    if (!anomalyInPeriod && !heldAtOpening) continue;
    const openingContaminationOnly = !anomalyInPeriod && heldAtOpening;
    const impacts: PerformanceGapImpact[] = ['TWR', 'SERIES'];
    if (heldAtOpening) impacts.push('OPENING');
    anomalyGaps.push({
      code: anomaly.kind,
      severity: 'WARNING',
      // Inside the period, the evidence date is the gap boundary. An older
      // anomaly that contaminates the opening is scoped to the selected period
      // (the user-visible interval), with the historical evidence kept in detail.
      fromDate: openingContaminationOnly ? startDate : anomaly.date,
      toDate: openingContaminationOnly ? endDate : anomaly.date,
      evidenceFromDate: anomaly.date,
      evidenceToDate: anomaly.date,
      ongoing: false,
      affectedAssetIds: [anomaly.assetId],
      affectedTickers: anomaly.ticker ? [anomaly.ticker] : [],
      impacts,
      detail: openingContaminationOnly
        ? `${anomaly.detail ? `${anomaly.detail}; ` : ''}historical evidence at ${anomaly.date}`
        : anomaly.detail,
    });
  }
  gaps.push(...mergeAnomalyGaps(anomalyGaps));

  const twr = confidenceFor(gaps, 'TWR');
  const series = confidenceFor(gaps, 'SERIES');
  const opening = confidenceFor(gaps, 'OPENING');

  return {
    twr: input.twrAvailable ? twr : { status: 'UNAVAILABLE', gaps: twr.gaps },
    series,
    opening,
    gaps: sortGaps(gaps),
  };
}
