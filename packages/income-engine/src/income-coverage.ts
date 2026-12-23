/**
 * APP-26H-R3 — External income coverage foundation (pure, deterministic).
 * Canonical paid income remains the only source of truth for RECEIVED state;
 * external observations are classified/matched/deduped HERE without ever
 * promoting an announced or past-due event to PAID. No date-based payment
 * inference: PAID_CONFIRMED requires explicit paidEvidence.
 */
import { Money, type Currency } from '@atlas/domain';
import type { CanonicalIncomeEvent } from './types';
import { deriveSourceCoverageRangesFromEvents, resolveTtmCoverageQuality, type CoverageResolutionContext } from './coverage';

export type ExternalIncomeStatus =
  | 'ANNOUNCED'
  | 'ELIGIBLE_FUTURE'
  | 'PAYABLE'
  | 'PAST_DUE_UNCONFIRMED'
  | 'PAID_CONFIRMED'
  | 'CANCELLED'
  | 'SUPERSEDED'
  | 'UNKNOWN';

export type AmountNature = 'GROSS' | 'NET' | 'UNKNOWN';

export interface ExternalIncomeEventInput {
  readonly assetId: string | null;
  readonly ticker: string;
  readonly currency: string;
  readonly incomeType: string;
  readonly paymentDate: string | null;
  readonly recordDate: string | null;
  readonly exDate: string | null;
  readonly declaredDate: string | null;
  readonly amountPerUnit: string | null;
  readonly totalAmount: string | null;
  readonly amountNature: AmountNature;
  readonly sourceType: string;
  readonly provider: string;
  readonly sourceEventId: string | null;
  readonly observedAt: string;
  readonly paidEvidence: boolean;
  readonly cancelled?: boolean;
  readonly superseded?: boolean;
}

export function classifyExternalIncomeStatus(
  e: ExternalIncomeEventInput,
  referenceDate: string,
): ExternalIncomeStatus {
  if (e.cancelled) return 'CANCELLED';
  if (e.superseded) return 'SUPERSEDED';
  if (e.paidEvidence) return 'PAID_CONFIRMED';
  if (!e.paymentDate) return e.declaredDate ? 'ANNOUNCED' : 'UNKNOWN';
  if (e.paymentDate > referenceDate) {
    return e.recordDate !== null && e.recordDate <= referenceDate ? 'ELIGIBLE_FUTURE' : 'ANNOUNCED';
  }
  // paymentDate <= reference without paid evidence: NEVER promoted to PAID.
  return 'PAST_DUE_UNCONFIRMED';
}

export type ExternalMatchClass = 'EXACT' | 'STRONG' | 'WEAK' | 'AMBIGUOUS' | 'NO_MATCH' | 'CONFLICT';

function decEq(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return false;
  try {
    return Money.from(a, 'BRL' as Currency).amount === Money.from(b, 'BRL' as Currency).amount ||
      Money.from(a, 'BRL' as Currency).equals(Money.from(b, 'BRL' as Currency));
  } catch {
    return a === b;
  }
}

/**
 * Deterministic field-based matching of one external observation against
 * canonical events of the resolved asset. Asset identity must match exactly
 * (assetId when resolved; ticker-only resolution is at most WEAK).
 */
export function matchExternalToCanonical(
  ext: ExternalIncomeEventInput,
  canonicalForAsset: readonly CanonicalIncomeEvent[],
  resolvedAssetId: string | null,
): { readonly class: ExternalMatchClass; readonly canonicalEventId: string | null; readonly score: number } {
  void resolvedAssetId;
  if (ext.assetId === null && resolvedAssetId === null) {
    // Ticker-only candidates are never STRONG/EXACT.
    const sameTicker = canonicalForAsset.filter(
      (c) => c.ticker.toUpperCase() === ext.ticker.toUpperCase() && c.incomeType === ext.incomeType,
    );
    if (sameTicker.length === 1 && ext.paymentDate && sameTicker[0]!.paymentDate === ext.paymentDate) {
      return { class: 'WEAK', canonicalEventId: sameTicker[0]!.eventId, score: 2 };
    }
    return { class: 'NO_MATCH', canonicalEventId: null, score: 0 };
  }
  const pool = canonicalForAsset.filter((c) => ext.assetId === null || c.assetId === ext.assetId);
  let best: { score: number; id: string; conflict: boolean } | null = null;
  let bestCount = 0;
  for (const c of pool) {
    let score = 0;
    let conflict = false;
    if (c.incomeType === ext.incomeType) score += 2;
    else conflict = true;
    if (ext.recordDate && c.recordDate === ext.recordDate) score += 2;
    if (ext.exDate && c.exDate === ext.exDate) score += 1;
    if (ext.paymentDate && c.paymentDate === ext.paymentDate) score += 2;
    if (ext.amountPerUnit && c.amountPerUnit && decEq(ext.amountPerUnit, c.amountPerUnit)) score += 2;
    if (ext.totalAmount && decEq(ext.totalAmount, c.netAmount)) score += 1;
    if (ext.totalAmount && decEq(ext.totalAmount, c.grossAmount)) score += 1;
    if (c.currency !== ext.currency.toUpperCase()) conflict = true;
    if (!best || score > best.score) { best = { score, id: c.eventId, conflict }; bestCount = 1; }
    else if (score === best.score) bestCount += 1;
  }
  if (!best || best.score === 0) return { class: 'NO_MATCH', canonicalEventId: null, score: 0 };
  if (best.conflict && best.score >= 4) return { class: 'CONFLICT', canonicalEventId: best.id, score: best.score };
  if (bestCount > 1 && best.score <= 4) return { class: 'AMBIGUOUS', canonicalEventId: null, score: best.score };
  if (best.score >= 7) return { class: 'EXACT', canonicalEventId: best.id, score: best.score };
  if (best.score >= 4) return { class: 'STRONG', canonicalEventId: best.id, score: best.score };
  return { class: 'WEAK', canonicalEventId: best.id, score: best.score };
}

/**
 * Cross-provider dedupe: same canonical economic identity (asset+type+
 * record/ex/payment+amount+currency) collapses to one representative;
 * higher authority tier wins, others counted as duplicates avoided.
 * Date-only identity is never used when multiple fields are present.
 */
export function dedupeExternalEvents(
  events: readonly ExternalIncomeEventInput[],
  authorityTier: (sourceType: string) => number,
): { readonly unique: readonly ExternalIncomeEventInput[]; readonly duplicatesAvoided: number } {
  const groups = new Map<string, ExternalIncomeEventInput[]>();
  for (const e of events) {
    // Strongest identity first: stable provider event id (dedupe across sync
    // runs); otherwise composite economic identity (never date-only).
    const hasComposite = e.paymentDate !== null && e.amountPerUnit !== null;
    const key = e.sourceEventId && !hasComposite
      ? `src:${e.assetId ?? e.ticker.toUpperCase()}|${e.incomeType}|${e.sourceEventId}`
      : [
          e.assetId ?? `ticker:${e.ticker.toUpperCase()}`,
          e.incomeType,
          e.recordDate ?? '',
          e.exDate ?? '',
          e.paymentDate ?? '',
          e.amountPerUnit ?? '',
          e.amountNature,
          e.currency.toUpperCase(),
        ].join('|');
    const arr = groups.get(key) ?? [];
    arr.push(e);
    groups.set(key, arr);
  }
  const unique: ExternalIncomeEventInput[] = [];
  let duplicatesAvoided = 0;
  for (const arr of groups.values()) {
    duplicatesAvoided += arr.length - 1;
    const sorted = [...arr].sort((a, b) => {
      const tier = authorityTier(b.sourceType) - authorityTier(a.sourceType);
      if (tier !== 0) return tier;
      return a.observedAt < b.observedAt ? -1 : a.observedAt > b.observedAt ? 1 : a.provider.localeCompare(b.provider);
    });
    unique.push(sorted[0]!);
  }
  unique.sort((a, b) => {
    const ka = `${a.ticker}|${a.paymentDate ?? ''}|${a.incomeType}`;
    const kb = `${b.ticker}|${b.paymentDate ?? ''}|${b.incomeType}`;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  return { unique: Object.freeze(unique), duplicatesAvoided };
}

export type IncomeCoverageStatus = 'COMPLETE_FOR_SCOPE' | 'PARTIAL' | 'NONE' | 'STALE' | 'UNKNOWN' | 'NOT_APPLICABLE';

export interface IncomeCoverageAssetInput {
  readonly assetId: string;
  readonly ticker: string;
  readonly currency: string;
  readonly appliedClass: string;
  readonly positionStatus: 'OPEN' | 'CLOSED' | 'UNKNOWN';
}

export interface IncomeCoverageAssetRow {
  readonly assetId: string;
  readonly ticker: string;
  readonly currency: string;
  readonly appliedClass: string;
  readonly positionStatus: string;
  readonly hasCanonicalPaid: boolean;
  readonly hasProviderCoverage: boolean;
  readonly hasFutureCoverage: boolean;
  readonly hasAuthoritativeCoverage: boolean;
  readonly coverageStatus: IncomeCoverageStatus;
  readonly gapReasons: readonly string[];
  readonly lastCanonicalPaymentDate: string | null;
  readonly futureEventCount: number;
  readonly pastDueEventCount: number;
  readonly conflictCount: number;
}

export function buildIncomeCoverageMatrix(input: {
  readonly assets: readonly IncomeCoverageAssetInput[];
  readonly canonicalEvents: readonly CanonicalIncomeEvent[];
  readonly externalEvents: readonly ExternalIncomeEventInput[];
  readonly authoritativeSourceTypes: ReadonlySet<string>;
  readonly referenceDate: string;
  readonly scopeCurrency: string;
}): {
  readonly assets: readonly IncomeCoverageAssetRow[];
  readonly summary: {
    readonly totalAssets: number;
    readonly withCanonicalPaid: number;
    readonly withProviderCoverage: number;
    readonly completeForScope: number;
    readonly partial: number;
    readonly none: number;
    readonly stale: number;
    readonly futureEvents: number;
    readonly pastDueUnconfirmed: number;
    readonly conflicts: number;
    readonly duplicatesAvoided: number;
    readonly monthlyCoverage: readonly { competence: string; status: string }[];
  };
} {
  const cur = input.scopeCurrency.toUpperCase();
  const deduped = dedupeExternalEvents(input.externalEvents, (s) =>
    input.authoritativeSourceTypes.has(s) ? 10 : 1,
  );
  const statusByAsset = new Map<string, ExternalIncomeStatus[]>();
  let conflicts = 0;
  for (const e of deduped.unique) {
    let status = classifyExternalIncomeStatus(e, input.referenceDate);
    const canonical = input.canonicalEvents.filter((c) => c.assetId === e.assetId);
    const m = matchExternalToCanonical(e, canonical, e.assetId);
    if (m.class === 'CONFLICT') conflicts += 1;
    // Corroboration: EXACT/STRONG match to a canonical RECEIVED event IS
    // material payment evidence — the external observation is not past-due.
    if ((m.class === 'EXACT' || m.class === 'STRONG') && m.canonicalEventId) {
      const hit = canonical.find((c) => c.eventId === m.canonicalEventId);
      if (hit?.productStatus === 'RECEIVED') status = 'PAID_CONFIRMED';
    }
    const key = e.assetId ?? `ticker:${e.ticker.toUpperCase()}`;
    const arr = statusByAsset.get(key) ?? [];
    arr.push(status);
    statusByAsset.set(key, arr);
  }

  const rows: IncomeCoverageAssetRow[] = input.assets.map((a) => {
    const canonicalPaid = input.canonicalEvents.filter(
      (c) => c.assetId === a.assetId && c.productStatus === 'RECEIVED' && c.currency === cur,
    );
    const extStatuses = statusByAsset.get(a.assetId) ?? statusByAsset.get(`ticker:${a.ticker.toUpperCase()}`) ?? [];
    const extForAsset = deduped.unique.filter(
      (e) => e.assetId === a.assetId || (e.assetId === null && e.ticker.toUpperCase() === a.ticker.toUpperCase()),
    );
    const hasProvider = extForAsset.length > 0;
    const hasFuture = extStatuses.some((s) => s === 'ANNOUNCED' || s === 'ELIGIBLE_FUTURE' || s === 'PAYABLE');
    const hasAuthoritative = extForAsset.some((e) => input.authoritativeSourceTypes.has(e.sourceType));
    const futureCount = extStatuses.filter((s) => s === 'ANNOUNCED' || s === 'ELIGIBLE_FUTURE' || s === 'PAYABLE').length;
    const pastDueCount = extStatuses.filter((s) => s === 'PAST_DUE_UNCONFIRMED').length;
    const gapReasons: string[] = [];
    if (!hasProvider) gapReasons.push('NO_EXTERNAL_COVERAGE');
    if (canonicalPaid.length === 0 && hasProvider) gapReasons.push('EXTERNAL_ONLY_NOT_PAID');
    if (pastDueCount > 0) gapReasons.push('PAST_DUE_UNCONFIRMED');
    let coverageStatus: IncomeCoverageStatus;
    if (a.positionStatus !== 'OPEN' && canonicalPaid.length === 0) coverageStatus = 'NOT_APPLICABLE';
    else if (hasAuthoritative && (hasFuture || canonicalPaid.length > 0)) coverageStatus = 'COMPLETE_FOR_SCOPE';
    else if (canonicalPaid.length > 0 || hasProvider) coverageStatus = 'PARTIAL';
    else coverageStatus = 'NONE';
    const conflictCount = extForAsset.filter((e) => {
      const m = matchExternalToCanonical(e, input.canonicalEvents.filter((c) => c.assetId === a.assetId), a.assetId);
      return m.class === 'CONFLICT';
    }).length;
    return Object.freeze({
      assetId: a.assetId,
      ticker: a.ticker,
      currency: a.currency,
      appliedClass: a.appliedClass,
      positionStatus: a.positionStatus,
      hasCanonicalPaid: canonicalPaid.length > 0,
      hasProviderCoverage: hasProvider,
      hasFutureCoverage: hasFuture,
      hasAuthoritativeCoverage: hasAuthoritative,
      coverageStatus,
      gapReasons: Object.freeze(gapReasons),
      lastCanonicalPaymentDate: canonicalPaid.length
        ? canonicalPaid.map((c) => c.paymentDate ?? '').sort().at(-1) || null
        : null,
      futureEventCount: futureCount,
      pastDueEventCount: pastDueCount,
      conflictCount,
    });
  });

  // Monthly temporal coverage (last 12 months incl. reference month), explicit.
  const refIdx = Number(input.referenceDate.slice(0, 4)) * 12 + Number(input.referenceDate.slice(5, 7)) - 1;
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const idx = refIdx - i;
    months.push(`${String(Math.floor(idx / 12)).padStart(4, '0')}-${String((idx % 12) + 1).padStart(2, '0')}`);
  }
  const receivedAll = input.canonicalEvents.filter((c) => c.productStatus === 'RECEIVED' && c.currency === cur);
  const ctx: CoverageResolutionContext = {
    scopeCurrency: cur as Currency,
    receivedEvents: receivedAll,
    sourceCoverageRanges: deriveSourceCoverageRangesFromEvents(input.canonicalEvents, cur as Currency),
  };
  const monthlyCoverage = months.map((m) => ({
    competence: m,
    status: resolveTtmCoverageQuality([m], ctx),
  }));

  return Object.freeze({
    assets: Object.freeze(rows),
    summary: Object.freeze({
      totalAssets: rows.length,
      withCanonicalPaid: rows.filter((r) => r.hasCanonicalPaid).length,
      withProviderCoverage: rows.filter((r) => r.hasProviderCoverage).length,
      completeForScope: rows.filter((r) => r.coverageStatus === 'COMPLETE_FOR_SCOPE').length,
      partial: rows.filter((r) => r.coverageStatus === 'PARTIAL').length,
      none: rows.filter((r) => r.coverageStatus === 'NONE').length,
      stale: rows.filter((r) => r.coverageStatus === 'STALE').length,
      futureEvents: rows.reduce((s, r) => s + r.futureEventCount, 0),
      pastDueUnconfirmed: rows.reduce((s, r) => s + r.pastDueEventCount, 0),
      conflicts,
      duplicatesAvoided: deduped.duplicatesAvoided,
      monthlyCoverage: Object.freeze(monthlyCoverage),
    }),
  });
}
