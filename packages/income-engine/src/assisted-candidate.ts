import { createHash } from 'node:crypto';
import { Money } from '@atlas/domain';
import type { ProviderReconciliationItem } from './provider-reconciliation';
import type { IncomeEventStatus } from './types';

/**
 * APP-26D-R2 — Assisted candidate domain (pure, deterministic, zero I/O).
 *
 * Temporal semantics are explicit and fail-closed:
 * - A past paymentDate is NOT payment proof (never PAID from provider alone).
 * - A future recordDate is NOT acquired entitlement (ANNOUNCED estimate only).
 * - Approvable NEW events must carry acquired entitlement evidence
 *   (recordDate <= referenceDate) or be ANNOUNCED future distributions.
 */

export type TemporalIncomeClassification =
  | 'FUTURE_RECORD_DATE'
  | 'ENTITLED_PAYMENT_DATE_UNKNOWN'
  | 'ENTITLED_FUTURE_PAYMENT'
  | 'PAST_DUE_UNCONFIRMED_PAYMENT'
  | 'HISTORICAL_PAYMENT_CONFIRMED'
  | 'INSUFFICIENT_TEMPORAL_EVIDENCE';

export type AssistedCandidateStatus =
  | 'PENDING_REVIEW'
  | 'BLOCKED'
  | 'APPROVED'
  | 'REJECTED'
  | 'STALE'
  | 'APPLIED'
  | 'APPLY_FAILED';

export const ASSISTED_CANDIDATE_EVALUATION_VERSION = 'APP_26D_R2_EVAL_V1' as const;
export const ASSISTED_PREVIEW_VERSION = 'APP_26D_R2_PREVIEW_V1' as const;

export function classifyTemporalIncome(input: {
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly paymentDate: string | null;
  readonly referenceDate: string; // civil YYYY-MM-DD preview date
  readonly observationStatus: 'CONFIRMED' | 'PAID' | 'CANCELLED';
  readonly hasSettlementEvidence?: boolean;
}): TemporalIncomeClassification {
  const ref = input.referenceDate;
  if (input.observationStatus === 'PAID' || input.hasSettlementEvidence) {
    return 'HISTORICAL_PAYMENT_CONFIRMED';
  }
  if (!input.recordDate && !input.declaredDate && !input.paymentDate) {
    return 'INSUFFICIENT_TEMPORAL_EVIDENCE';
  }
  if (!input.recordDate) {
    // Without a Data COM we cannot prove entitlement timing.
    return 'INSUFFICIENT_TEMPORAL_EVIDENCE';
  }
  if (input.recordDate > ref) return 'FUTURE_RECORD_DATE';
  if (!input.paymentDate) return 'ENTITLED_PAYMENT_DATE_UNKNOWN';
  if (input.paymentDate > ref) return 'ENTITLED_FUTURE_PAYMENT';
  return 'PAST_DUE_UNCONFIRMED_PAYMENT';
}

export interface AssistedCandidate {
  readonly candidateId: string;
  readonly portfolioId: string;
  readonly observationFingerprint: string;
  readonly ticker: string;
  readonly candidateType: string; // reconciliation outcome
  readonly economicIdentityKey: string | null;
  readonly proposedIdentityKey: string | null;
  readonly canonicalIdentityKey: string | null;
  readonly matchedIdentityKey: string | null;
  readonly temporalClassification: TemporalIncomeClassification;
  readonly proposedCanonicalStatus: IncomeEventStatus | null;
  readonly approvable: boolean;
  readonly blockingReasons: readonly string[];
  readonly eligibleQuantity: string | null;
  readonly grossAmount: string | null;
  readonly netAmount: string | null;
  readonly currency: string;
  readonly evaluationVersion: typeof ASSISTED_CANDIDATE_EVALUATION_VERSION;
}

const BLOCKED_OUTCOMES: ReadonlySet<string> = new Set([
  'SOURCE_CONFLICT',
  'AMBIGUOUS_MATCH',
  'UNRESOLVED_ASSET',
  'INVALID_PROVIDER_EVENT',
  'UNSUPPORTED_INCOME_TYPE',
  'NO_ENTITLEMENT',
  'NO_CHANGE',
  'MATCHED_EXISTING_EVENT',
]);

export function buildAssistedCandidateId(input: {
  readonly portfolioId: string;
  readonly observationFingerprint: string;
  readonly proposedIdentityKey: string | null;
  readonly matchedIdentityKey: string | null;
}): string {
  const key = [
    input.portfolioId,
    input.observationFingerprint,
    input.proposedIdentityKey ?? input.matchedIdentityKey ?? 'NONE',
    ASSISTED_CANDIDATE_EVALUATION_VERSION,
  ].join('|');
  return `CAND:${createHash('sha256').update(key).digest('hex').slice(0, 32)}`;
}

export function buildAssistedCandidate(input: {
  readonly item: ProviderReconciliationItem;
  readonly portfolioId: string;
  readonly observationStatus: 'CONFIRMED' | 'PAID' | 'CANCELLED';
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly paymentDate: string | null;
  readonly referenceDate: string;
  readonly hasSettlementEvidence?: boolean;
}): AssistedCandidate {
  const { item } = input;
  const temporal = classifyTemporalIncome({
    declaredDate: input.declaredDate,
    recordDate: input.recordDate,
    paymentDate: input.paymentDate,
    referenceDate: input.referenceDate,
    observationStatus: input.observationStatus,
    hasSettlementEvidence: input.hasSettlementEvidence,
  });

  const blocking: string[] = [];
  if (BLOCKED_OUTCOMES.has(item.outcome)) {
    blocking.push(`OUTCOME_BLOCKED:${item.outcome}`);
  }
  if (item.outcome === 'NEW_CONFIRMED_EVENT') {
    if (temporal === 'PAST_DUE_UNCONFIRMED_PAYMENT') {
      blocking.push(
        'PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE: provider paymentDate <= referenceDate does not prove individual settlement; PAID/PAYABLE promotion blocked',
      );
    }
    if (temporal === 'INSUFFICIENT_TEMPORAL_EVIDENCE') {
      blocking.push('INSUFFICIENT_TEMPORAL_EVIDENCE: recordDate missing; entitlement timing unprovable');
    }
    if (!item.eligibleQuantity || item.eligibleQuantity === '0') {
      blocking.push('NO_ENTITLEMENT_EVIDENCE: eligibleQuantity missing/zero');
    }
    if (!item.proposedGrossAmount || !item.proposedNetAmount) {
      blocking.push('INSUFFICIENT_FINANCIAL_EVIDENCE: proposed amounts missing');
    }
  }
  if (item.outcome === 'REVISION_REQUIRED' && temporal === 'PAST_DUE_UNCONFIRMED_PAYMENT') {
    blocking.push('PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE: revision to paid-like status blocked');
  }

  // Canonical status the guarded write would propose (never PAID from provider alone).
  let proposedStatus: IncomeEventStatus | null = null;
  if (item.outcome === 'NEW_CONFIRMED_EVENT' || item.outcome === 'REVISION_REQUIRED') {
    if (temporal === 'FUTURE_RECORD_DATE') proposedStatus = 'ANNOUNCED';
    else if (temporal === 'ENTITLED_FUTURE_PAYMENT') proposedStatus = 'PAYABLE';
    else if (temporal === 'ENTITLED_PAYMENT_DATE_UNKNOWN') proposedStatus = 'ENTITLED';
    else if (temporal === 'HISTORICAL_PAYMENT_CONFIRMED') proposedStatus = 'PAID';
    else proposedStatus = 'ANNOUNCED'; // blocked anyway; never PAID/PAYABLE
  }

  return Object.freeze({
    candidateId: buildAssistedCandidateId({
      portfolioId: input.portfolioId,
      observationFingerprint: item.observationFingerprint,
      proposedIdentityKey: item.proposedIdentityKey,
      matchedIdentityKey: item.matchedIdentityKey,
    }),
    portfolioId: input.portfolioId,
    observationFingerprint: item.observationFingerprint,
    ticker: item.ticker,
    candidateType: item.outcome,
    economicIdentityKey: item.proposedIdentityKey ?? item.matchedIdentityKey,
    proposedIdentityKey: item.proposedIdentityKey,
    canonicalIdentityKey: item.matchedIdentityKey,
    matchedIdentityKey: item.matchedIdentityKey,
    temporalClassification: temporal,
    proposedCanonicalStatus: proposedStatus,
    approvable: blocking.length === 0,
    blockingReasons: Object.freeze(blocking),
    eligibleQuantity: item.eligibleQuantity,
    grossAmount: item.proposedGrossAmount,
    netAmount: item.proposedNetAmount,
    currency: 'BRL',
    evaluationVersion: ASSISTED_CANDIDATE_EVALUATION_VERSION,
  });
}

export interface FinancialImpactBreakdown {
  readonly currency: string;
  readonly entitledReceivableNet: string; // ENTITLED_FUTURE_PAYMENT + ENTITLED_PAYMENT_DATE_UNKNOWN (approvable NEW)
  readonly futureRecordAnnouncedNet: string; // FUTURE_RECORD_DATE estimates (NOT acquired rights)
  readonly pastDueUnconfirmedNet: string; // payment date passed, no settlement evidence
  readonly confirmedReceivedNet: string; // HISTORICAL_PAYMENT_CONFIRMED only
  readonly revisionNetDelta: string; // signed delta of approvable REVISION_REQUIRED
  readonly blockedConflictNet: string; // SOURCE_CONFLICT proposed net (excluded from receivable)
  readonly previousProjectedReceivableDeltaNet: string; // legacy sum (for reconciliation only)
  readonly counts: {
    readonly approvableNew: number;
    readonly approvableRevision: number;
    readonly blocked: number;
    readonly futureRecordDate: number;
    readonly pastDueUnconfirmed: number;
    readonly entitled: number;
    readonly confirmedReceived: number;
  };
}

/**
 * Semantic decomposition replacing the legacy single projectedReceivableDelta.
 * Categories are NEVER summed into one "receivable" figure; the legacy total
 * is carried separately for audit reconciliation only.
 */
export function buildFinancialImpactBreakdown(
  candidates: readonly AssistedCandidate[],
  legacyItems: readonly ProviderReconciliationItem[],
): FinancialImpactBreakdown {
  const zero = () => Money.from('0', 'BRL');
  let entitled = zero();
  let futureAnnounced = zero();
  let pastDue = zero();
  let confirmed = zero();
  let revisionDelta = zero();
  let blockedConflict = zero();
  let legacy = zero();
  const counts = {
    approvableNew: 0,
    approvableRevision: 0,
    blocked: 0,
    futureRecordDate: 0,
    pastDueUnconfirmed: 0,
    entitled: 0,
    confirmedReceived: 0,
  };
  const deltaByFingerprint = new Map(legacyItems.map((i) => [i.observationFingerprint, i]));
  for (const c of candidates) {
    const net = c.netAmount ? Money.from(c.netAmount, 'BRL') : zero();
    const legacyDelta = deltaByFingerprint.get(c.observationFingerprint)?.receivableDeltaNet ?? '0';
    legacy = legacy.add(Money.from(legacyDelta, 'BRL'));
    if (c.temporalClassification === 'FUTURE_RECORD_DATE') counts.futureRecordDate += 1;
    if (c.temporalClassification === 'PAST_DUE_UNCONFIRMED_PAYMENT') counts.pastDueUnconfirmed += 1;
    if (
      c.temporalClassification === 'ENTITLED_FUTURE_PAYMENT' ||
      c.temporalClassification === 'ENTITLED_PAYMENT_DATE_UNKNOWN'
    ) {
      counts.entitled += 1;
    }
    if (c.temporalClassification === 'HISTORICAL_PAYMENT_CONFIRMED') counts.confirmedReceived += 1;
    if (!c.approvable) {
      counts.blocked += 1;
      if (c.candidateType === 'SOURCE_CONFLICT' && c.netAmount) blockedConflict = blockedConflict.add(net);
      continue;
    }
    if (c.candidateType === 'NEW_CONFIRMED_EVENT') {
      counts.approvableNew += 1;
      if (c.temporalClassification === 'FUTURE_RECORD_DATE') futureAnnounced = futureAnnounced.add(net);
      else if (c.temporalClassification === 'HISTORICAL_PAYMENT_CONFIRMED') confirmed = confirmed.add(net);
      else entitled = entitled.add(net);
    } else if (c.candidateType === 'REVISION_REQUIRED') {
      counts.approvableRevision += 1;
      revisionDelta = revisionDelta.add(Money.from(legacyDelta, 'BRL'));
    }
  }
  // Past-due unconfirmed value (blocked NEW candidates) reported separately.
  for (const c of candidates) {
    if (
      c.candidateType === 'NEW_CONFIRMED_EVENT' &&
      !c.approvable &&
      c.temporalClassification === 'PAST_DUE_UNCONFIRMED_PAYMENT' &&
      c.netAmount
    ) {
      pastDue = pastDue.add(Money.from(c.netAmount, 'BRL'));
    }
  }
  return Object.freeze({
    currency: 'BRL',
    entitledReceivableNet: entitled.amount,
    futureRecordAnnouncedNet: futureAnnounced.amount,
    pastDueUnconfirmedNet: pastDue.amount,
    confirmedReceivedNet: confirmed.amount,
    revisionNetDelta: revisionDelta.amount,
    blockedConflictNet: blockedConflict.amount,
    previousProjectedReceivableDeltaNet: legacy.amount,
    counts: Object.freeze(counts),
  });
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export interface AssistedPreviewSnapshot {
  readonly previewVersion: typeof ASSISTED_PREVIEW_VERSION;
  readonly candidateId: string;
  readonly portfolioId: string;
  readonly observationFingerprint: string;
  readonly ticker: string;
  readonly candidateType: string;
  readonly temporalClassification: TemporalIncomeClassification;
  readonly proposedCanonicalStatus: IncomeEventStatus | null;
  readonly economicIdentityKey: string | null;
  readonly eligibleQuantity: string | null;
  readonly grossAmount: string | null;
  readonly netAmount: string | null;
  readonly currency: string;
  readonly referenceDate: string;
  readonly evaluationVersion: string;
}

export function buildPreviewSnapshot(input: {
  readonly candidate: AssistedCandidate;
  readonly referenceDate: string;
}): AssistedPreviewSnapshot {
  const c = input.candidate;
  return Object.freeze({
    previewVersion: ASSISTED_PREVIEW_VERSION,
    candidateId: c.candidateId,
    portfolioId: c.portfolioId,
    observationFingerprint: c.observationFingerprint,
    ticker: c.ticker,
    candidateType: c.candidateType,
    temporalClassification: c.temporalClassification,
    proposedCanonicalStatus: c.proposedCanonicalStatus,
    economicIdentityKey: c.economicIdentityKey,
    eligibleQuantity: c.eligibleQuantity,
    grossAmount: c.grossAmount,
    netAmount: c.netAmount,
    currency: c.currency,
    referenceDate: input.referenceDate,
    evaluationVersion: c.evaluationVersion,
  });
}

export function computePreviewFingerprint(snapshot: AssistedPreviewSnapshot): string {
  return createHash('sha256').update(stableStringify(snapshot)).digest('hex');
}
