import type { Currency } from '@atlas/domain';
import type {
  CanonicalIncomeEvent,
  IncomeDataQualityStatus,
  IncomeSourceCoverageRange,
} from './types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function fmtYM(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}

/**
 * Returns civil calendar bounds [firstDay, lastDay] (`YYYY-MM-DD`) for a given year/month.
 */
export function getCalendarMonthBounds(year: number, month: number): {
  readonly firstDay: string;
  readonly lastDay: string;
} {
  const lastDate = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    firstDay: `${year}-${pad2(month)}-01`,
    lastDay: `${year}-${pad2(month)}-${pad2(lastDate)}`,
  };
}

/**
 * Pure, fail-closed extraction of declared source coverage ranges from canonical event
 * provenance metadata.
 *
 * CRITICAL (APP-26B-R2):
 * - Only emits a `'COMPLETE'` range when event provenance explicitly declares
 *   `sourceCoverageStartDate`, `sourceCoverageEndDate`, and `sourceCoverageCompleteness === 'COMPLETE'`.
 * - NEVER infers `'COMPLETE'` coverage from raw min/max event payment dates alone.
 */
export function deriveSourceCoverageRangesFromEvents(
  events: readonly CanonicalIncomeEvent[],
  scopeCurrency: Currency = 'BRL',
): readonly IncomeSourceCoverageRange[] {
  const dedup = new Map<string, IncomeSourceCoverageRange>();

  for (const evt of events) {
    if (evt.currency !== scopeCurrency || evt.status === 'CANCELLED') continue;
    const meta = evt.provenance.metadata;
    if (!meta || typeof meta !== 'object') continue;

    const startDate =
      typeof meta.sourceCoverageStartDate === 'string' ? meta.sourceCoverageStartDate : null;
    const endDate =
      typeof meta.sourceCoverageEndDate === 'string' ? meta.sourceCoverageEndDate : null;
    if (!startDate || !endDate || startDate > endDate) continue;

    const completeness =
      meta.sourceCoverageCompleteness === 'COMPLETE' ? 'COMPLETE' : 'PARTIAL';
    const key = `${evt.provenance.sourceType}|${scopeCurrency}|${startDate}|${endDate}|${completeness}`;
    if (!dedup.has(key)) {
      dedup.set(
        key,
        Object.freeze({
          startDate,
          endDate,
          currency: scopeCurrency,
          sourceType: evt.provenance.sourceType,
          completeness,
          dimensions: Object.freeze(['RECEIVED'] as const),
          sourceReference: evt.provenance.sourceName,
        }),
      );
    }
  }

  return Object.freeze(Array.from(dedup.values()));
}

export interface CoverageResolutionContext {
  readonly scopeCurrency: Currency;
  readonly receivedEvents: readonly CanonicalIncomeEvent[];
  readonly yearCoverageQuality?: Readonly<Record<number, IncomeDataQualityStatus>>;
  readonly monthCoverageQuality?: Readonly<Record<string, IncomeDataQualityStatus>>;
  readonly sourceCoverageRanges?: readonly IncomeSourceCoverageRange[];
}

/**
 * Fail-closed monthly coverage resolution (`NO DATA != ZERO INCOME`).
 *
 * Precedence:
 * 1. Explicit `monthCoverageQuality[YYYY-MM]` if provided.
 * 2. Explicit `yearCoverageQuality[YYYY]` if provided.
 * 3. `sourceCoverageRanges`:
 *    - `'COMPLETE'` ONLY when a `'COMPLETE'` range covers the full calendar month `[firstDay..lastDay]`.
 *    - `'PARTIAL'` when any range partially overlaps the calendar month.
 * 4. Observed received events in `YYYY-MM` without full-month `'COMPLETE'` proof -> `'PARTIAL'`.
 * 5. Default when neither source coverage nor events exist -> `'INSUFFICIENT_DATA'` (NEVER `'COMPLETE'`).
 */
export function resolveMonthCoverageQuality(
  competence: string,
  ctx: CoverageResolutionContext,
): IncomeDataQualityStatus {
  if (ctx.monthCoverageQuality && ctx.monthCoverageQuality[competence]) {
    return ctx.monthCoverageQuality[competence]!;
  }

  const yr = Number(competence.slice(0, 4));
  const mo = Number(competence.slice(5, 7));

  if (ctx.yearCoverageQuality && ctx.yearCoverageQuality[yr]) {
    return ctx.yearCoverageQuality[yr]!;
  }

  const { firstDay, lastDay } = getCalendarMonthBounds(yr, mo);
  const ranges = (ctx.sourceCoverageRanges ?? []).filter(
    (r) =>
      r.currency === ctx.scopeCurrency &&
      (!r.dimensions || r.dimensions.includes('RECEIVED')),
  );

  let hasPartialOverlap = false;
  for (const r of ranges) {
    if (r.startDate <= firstDay && r.endDate >= lastDay) {
      if (r.completeness === 'COMPLETE') {
        return 'COMPLETE';
      }
      hasPartialOverlap = true;
    } else if (r.startDate <= lastDay && r.endDate >= firstDay) {
      hasPartialOverlap = true;
    }
  }

  if (hasPartialOverlap) {
    return 'PARTIAL';
  }

  const hasReceivedInMonth = ctx.receivedEvents.some(
    (e) => e.paymentDate !== null && e.paymentDate.startsWith(competence),
  );
  if (hasReceivedInMonth) {
    return 'PARTIAL';
  }

  return 'INSUFFICIENT_DATA';
}

/**
 * Fail-closed year or YTD-window coverage resolution (`1..upToMonth`).
 *
 * - `'COMPLETE'` ONLY if explicit `yearCoverageQuality[year] === 'COMPLETE'` OR every month
 *   in `1..upToMonth` resolves to `'COMPLETE'`.
 * - `'PARTIAL'` if at least one month in `1..upToMonth` resolves to `'COMPLETE'` or `'PARTIAL'`.
 * - `'INSUFFICIENT_DATA'` if no month in `1..upToMonth` has coverage or observed events.
 */
export function resolvePeriodMonthsCoverageQuality(
  year: number,
  startMonth: number,
  endMonth: number,
  ctx: CoverageResolutionContext,
): IncomeDataQualityStatus {
  if (
    startMonth === 1 &&
    endMonth === 12 &&
    ctx.yearCoverageQuality &&
    ctx.yearCoverageQuality[year]
  ) {
    return ctx.yearCoverageQuality[year]!;
  }

  let allComplete = true;
  let anyCoveredOrObserved = false;

  for (let m = startMonth; m <= endMonth; m++) {
    const q = resolveMonthCoverageQuality(fmtYM(year, m), ctx);
    if (q !== 'COMPLETE') {
      allComplete = false;
    }
    if (q === 'COMPLETE' || q === 'PARTIAL') {
      anyCoveredOrObserved = true;
    }
  }

  if (allComplete) return 'COMPLETE';
  if (anyCoveredOrObserved) return 'PARTIAL';
  return 'INSUFFICIENT_DATA';
}

/**
 * Fail-closed TTM (exact 12-calendar-month window) coverage resolution.
 *
 * - `'COMPLETE'` ONLY if every single month of the 12-month window is `'COMPLETE'`.
 * - `'PARTIAL'` if at least one month has coverage/events (and not all 12 are `'COMPLETE'`).
 * - `'INSUFFICIENT_DATA'` if no month in the 12-month window has coverage or events.
 */
export function resolveTtmCoverageQuality(
  windowCompetences: readonly string[],
  ctx: CoverageResolutionContext,
): IncomeDataQualityStatus {
  if (windowCompetences.length === 0) return 'INSUFFICIENT_DATA';

  let allComplete = true;
  let anyCoveredOrObserved = false;

  for (const comp of windowCompetences) {
    const q = resolveMonthCoverageQuality(comp, ctx);
    if (q !== 'COMPLETE') {
      allComplete = false;
    }
    if (q === 'COMPLETE' || q === 'PARTIAL') {
      anyCoveredOrObserved = true;
    }
  }

  if (allComplete) return 'COMPLETE';
  if (anyCoveredOrObserved) return 'PARTIAL';
  return 'INSUFFICIENT_DATA';
}
