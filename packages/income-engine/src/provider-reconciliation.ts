import { Money, Quantity, type Currency, type Transaction } from '@atlas/domain';
import { buildIncomeEventIdentityKey, computeIncomeAmounts } from './identity';
import { resolveHistoricalEligibleQuantity } from './eligibility';
import type { CanonicalIncomeEvent, IncomeEventStatus, IncomeEventType } from './types';

export type ProviderSourceClass =
  | 'OFFICIAL_B3_PRIMARY'
  | 'OFFICIAL_ISSUER_CVM'
  | 'OFFICIAL_BROKER_ACCOUNT'
  | 'COMMERCIAL_MARKET_DATA'
  | 'USER_MANUAL';

export const PROVIDER_SOURCE_AUTHORITY_TIER: Readonly<Record<ProviderSourceClass, number>> =
  Object.freeze({
    OFFICIAL_B3_PRIMARY: 100,
    OFFICIAL_ISSUER_CVM: 90,
    OFFICIAL_BROKER_ACCOUNT: 80,
    COMMERCIAL_MARKET_DATA: 50,
    USER_MANUAL: 30,
  });

export type ProviderAdapterErrorCode =
  | 'BRAPI_CREDENTIAL_NOT_CONFIGURED'
  | 'AUTHENTICATION_ERROR'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'MALFORMED_PAYLOAD'
  | 'PARTIAL_PAGE_FAILURE'
  // APP-26D-R1-R1B: unexpected provider payload shape (never silently zero)
  | 'PROVIDER_SCHEMA_MISMATCH'
  // APP-26D-R1-R1B: single-symbol provider rejection (e.g. per-ticker 401
  // INVALID_TOKEN on a valid credential); must not poison the whole batch
  | 'PROVIDER_SYMBOL_REJECTED';

export interface NormalizedProviderIncomeObservation {
  readonly provider: string;
  readonly providerEventId: string | null;
  readonly providerSourceType: ProviderSourceClass;
  readonly sourceAuthorityTier: number;
  readonly adapterVersion: string;
  readonly observedAt: string; // ISO-8601 UTC
  readonly rawPayloadHash: string;
  readonly observationFingerprint: string;
  readonly ticker: string;
  readonly normalizedIncomeType: IncomeEventType | 'UNSUPPORTED_INCOME_TYPE';
  readonly rawLabel: string;
  readonly observationStatus: 'CONFIRMED' | 'PAID' | 'CANCELLED';
  readonly currency: Currency | string;
  readonly declaredDate: string | null;
  readonly recordDate: string | null; // Data COM / lastDatePrior
  readonly exDate: string | null;
  readonly paymentDate: string | null; // null = Indefinido (preserved!)
  readonly rawRate: string | null; // Unadjusted per-unit rate
  readonly grossAmount: string | null;
  readonly withholdingTax: string | null;
  readonly normalizedPayload: Readonly<Record<string, unknown>>;
}

export interface ProviderSymbolResult {
  readonly ticker: string;
  readonly endpointClass: 'STOCKS_DIVIDENDS_V2' | 'FII_DIVIDENDS_V2';
  readonly status: 'SUCCEEDED' | 'FAILED';
  readonly httpStatus: number;
  readonly errorCode?: ProviderAdapterErrorCode;
}

export interface ProviderFetchBatchResult {
  readonly observations: readonly NormalizedProviderIncomeObservation[];
  readonly partialFailure: boolean;
  readonly errors: readonly {
    readonly code: ProviderAdapterErrorCode;
    readonly message: string;
    readonly ticker?: string;
  }[];
  readonly requestMetrics: readonly {
    readonly endpointClass: string;
    readonly assetCount: number;
    readonly httpStatus: number;
    readonly durationMs: number;
    readonly timestamp: string;
  }[];
  // APP-26D-R1-R1B additive per-symbol outcomes (no secret material)
  readonly symbolResults?: readonly ProviderSymbolResult[];
}

export interface IConfirmedIncomeProviderAdapter {
  readonly providerName: string;
  readonly sourceClass: ProviderSourceClass;
  readonly sourceAuthorityTier: number;
  readonly adapterVersion: string;
  fetchConfirmedIncomeEvents(params: {
    readonly stockTickers: readonly string[];
    readonly fiiTickers: readonly string[];
    readonly startDate?: string;
  }): Promise<ProviderFetchBatchResult>;
}

export type ProviderReconciliationOutcomeCode =
  | 'MATCHED_EXISTING_EVENT'
  | 'NEW_CONFIRMED_EVENT'
  | 'REVISION_REQUIRED'
  | 'AMBIGUOUS_MATCH'
  | 'SOURCE_CONFLICT'
  | 'UNRESOLVED_ASSET'
  | 'NO_ENTITLEMENT'
  | 'UNSUPPORTED_INCOME_TYPE'
  | 'INVALID_PROVIDER_EVENT'
  | 'NO_CHANGE';

export interface ProviderReconciliationItem {
  readonly observationFingerprint: string;
  readonly providerEventId: string | null;
  readonly ticker: string;
  readonly outcome: ProviderReconciliationOutcomeCode;
  readonly matchedIdentityKey: string | null;
  readonly proposedIdentityKey: string | null;
  readonly proposedStatus: IncomeEventStatus | null;
  readonly eligibleQuantity: string | null;
  readonly proposedGrossAmount: string | null;
  readonly proposedWithholdingTax: string | null;
  readonly proposedNetAmount: string | null;
  readonly receivableDeltaNet: string;
  readonly reason: string;
}

export interface ProviderReconciliationDryRunResult {
  readonly status: 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
  readonly mode: 'DRY_RUN';
  readonly provider: string;
  readonly referenceDate: string;
  readonly counts: {
    readonly fetched: number;
    readonly normalized: number;
    readonly matched: number;
    readonly newCandidates: number;
    readonly revisionCandidates: number;
    readonly noEntitlement: number;
    readonly ambiguous: number;
    readonly conflicts: number;
    readonly unresolved: number;
    readonly rejected: number;
    readonly errors: number;
  };
  readonly projectedReceivableDeltaNet: string;
  readonly anomalyFlags: readonly string[];
  readonly items: readonly ProviderReconciliationItem[];
}

function canonicalSourceTier(sourceType: string): number {
  switch (sourceType) {
    case 'B3_FILE':
      return PROVIDER_SOURCE_AUTHORITY_TIER.OFFICIAL_B3_PRIMARY;
    case 'XP_FILE':
      return PROVIDER_SOURCE_AUTHORITY_TIER.OFFICIAL_BROKER_ACCOUNT;
    case 'PROVIDER':
      return PROVIDER_SOURCE_AUTHORITY_TIER.COMMERCIAL_MARKET_DATA;
    case 'MANUAL':
    default:
      return PROVIDER_SOURCE_AUTHORITY_TIER.USER_MANUAL;
  }
}

export function reconcileProviderObservationAgainstCanonical(params: {
  readonly observation: NormalizedProviderIncomeObservation;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly referenceDate: string;
  readonly assetIdByTicker: ReadonlyMap<string, string>;
  readonly ledgerTransactions: readonly Transaction[];
  readonly existingCanonicalEvents: readonly CanonicalIncomeEvent[];
}): ProviderReconciliationItem {
  const { observation: obs } = params;
  const makeItem = (
    outcome: ProviderReconciliationOutcomeCode,
    reason: string,
    extra: Partial<ProviderReconciliationItem> = {},
  ): ProviderReconciliationItem => ({
    observationFingerprint: obs.observationFingerprint,
    providerEventId: obs.providerEventId,
    ticker: obs.ticker,
    outcome,
    matchedIdentityKey: null,
    proposedIdentityKey: null,
    proposedStatus: null,
    eligibleQuantity: null,
    proposedGrossAmount: null,
    proposedWithholdingTax: null,
    proposedNetAmount: null,
    receivableDeltaNet: '0',
    reason,
    ...extra,
  });

  // 1. BRL-only MVP scope guard
  if (obs.currency !== 'BRL') {
    return makeItem(
      'INVALID_PROVIDER_EVENT',
      `Currency ${obs.currency} is outside BRL MVP provider scope.`,
    );
  }

  // 2. Supported income type guard
  if (obs.normalizedIncomeType === 'UNSUPPORTED_INCOME_TYPE') {
    return makeItem(
      'UNSUPPORTED_INCOME_TYPE',
      `Raw provider label "${obs.rawLabel}" is not a supported canonical income type.`,
    );
  }

  // 3. Rate / amount validation (strictly positive Decimal; rawRate required when no grossAmount)
  if (obs.rawRate === null && obs.grossAmount === null) {
    return makeItem(
      'INVALID_PROVIDER_EVENT',
      'Missing rawRate and grossAmount; adjusted-only substitution is prohibited.',
    );
  }
  if (obs.rawRate !== null) {
    try {
      const q = Quantity.from(obs.rawRate);
      if (q.isNegative() || q.isZero()) {
        return makeItem('INVALID_PROVIDER_EVENT', `Non-positive rawRate (${obs.rawRate}) rejected.`);
      }
    } catch {
      return makeItem('INVALID_PROVIDER_EVENT', `Malformed decimal rawRate (${obs.rawRate}).`);
    }
  }
  if (obs.grossAmount !== null) {
    try {
      const m = Money.from(obs.grossAmount, 'BRL');
      if (m.isNegative() || m.isZero()) {
        return makeItem('INVALID_PROVIDER_EVENT', `Non-positive grossAmount (${obs.grossAmount}) rejected.`);
      }
    } catch {
      return makeItem('INVALID_PROVIDER_EVENT', `Malformed decimal grossAmount (${obs.grossAmount}).`);
    }
  }

  // 4. Date consistency guards
  if (obs.recordDate && obs.paymentDate && obs.paymentDate < obs.recordDate) {
    return makeItem(
      'INVALID_PROVIDER_EVENT',
      `Anomaly: paymentDate (${obs.paymentDate}) precedes recordDate (${obs.recordDate}).`,
    );
  }
  if (obs.paymentDate) {
    const refYear = Number(params.referenceDate.slice(0, 4));
    const payYear = Number(obs.paymentDate.slice(0, 4));
    if (payYear > refYear + 5) {
      return makeItem(
        'INVALID_PROVIDER_EVENT',
        `Anomaly: paymentDate (${obs.paymentDate}) exceeds 5-year horizon.`,
      );
    }
  }

  // 5. Asset resolution (never auto-create unresolved ticker)
  const assetId = params.assetIdByTicker.get(obs.ticker.toUpperCase());
  if (!assetId) {
    return makeItem(
      'UNRESOLVED_ASSET',
      `Ticker ${obs.ticker} is not registered in canonical assets; fail-closed.`,
    );
  }

  // 6. Historical Eligibility Replay at Data COM (recordDate) — NEVER current quantity!
  const entitlementDate = obs.recordDate ?? obs.declaredDate ?? obs.paymentDate ?? params.referenceDate;
  const replay = resolveHistoricalEligibleQuantity({
    portfolioId: params.portfolioId,
    transactions: params.ledgerTransactions,
    assetId,
    entitlementDate,
  });
  const eligibleQty = Quantity.from(replay.eligibleQuantity);

  if (obs.observationStatus !== 'CANCELLED' && (eligibleQty.isZero() || eligibleQty.isNegative())) {
    return makeItem(
      'NO_ENTITLEMENT',
      `Historical holding for ${obs.ticker} at recordDate ${entitlementDate} is 0; not provisioned.`,
      { eligibleQuantity: '0', proposedStatus: 'ANNOUNCED' },
    );
  }

  const computed =
    obs.observationStatus === 'CANCELLED'
      ? { grossAmount: '0', withholdingTax: null, netAmount: '0' }
      : computeIncomeAmounts({
          eligibleQuantity: replay.eligibleQuantity,
          amountPerUnit: obs.rawRate,
          grossAmount: obs.grossAmount,
          withholdingTax: obs.withholdingTax,
          currency: 'BRL',
        });

  // 7. Cross-source matching (APP-26D-R1-R1B hardened).
  // Identity requires same asset + incomeType + currency AND a meaningful
  // corporate-date identity (recordDate, declaredDate, or paymentDate).
  // Amounts (rawRate/amountPerUnit/grossAmount) are corroborating evidence
  // ONLY: recurring events routinely share the same amounts across months,
  // so amount equality alone must NEVER establish economic identity.
  const candidates = params.existingCanonicalEvents.filter((e) => {
    if (
      e.assetId !== assetId ||
      e.incomeType !== obs.normalizedIncomeType ||
      e.currency !== 'BRL' ||
      e.status === 'CANCELLED'
    ) {
      return false;
    }
    if (obs.recordDate && e.recordDate && obs.recordDate === e.recordDate) return true;
    if (obs.declaredDate && e.declaredDate && obs.declaredDate === e.declaredDate) return true;
    if (obs.paymentDate && e.paymentDate && obs.paymentDate === e.paymentDate) return true;
    return false;
  });

  if (candidates.length > 1) {
    return makeItem(
      'AMBIGUOUS_MATCH',
      `Multiple (${candidates.length}) canonical events match ${obs.ticker}; fail-closed.`,
      { eligibleQuantity: replay.eligibleQuantity },
    );
  }

  if (candidates.length === 1) {
    const existing = candidates[0]!;
    const existingTier = canonicalSourceTier(existing.provenance.sourceType);

    if (obs.observationStatus === 'CANCELLED') {
      if (obs.sourceAuthorityTier < existingTier) {
        return makeItem(
          'SOURCE_CONFLICT',
          `Tier ${obs.sourceAuthorityTier} (${obs.provider}) cannot cancel Tier ${existingTier} (${existing.provenance.sourceType}) event.`,
          { matchedIdentityKey: existing.identityKey },
        );
      }
      const delta =
        existing.productStatus === 'PROVISIONED'
          ? Money.from('0', 'BRL').subtract(Money.from(existing.netAmount, 'BRL')).amount
          : '0';
      return makeItem('REVISION_REQUIRED', 'Authoritative cancellation candidate.', {
        matchedIdentityKey: existing.identityKey,
        proposedIdentityKey: existing.identityKey,
        proposedStatus: 'CANCELLED',
        eligibleQuantity: existing.eligibleQuantity,
        proposedGrossAmount: existing.grossAmount,
        proposedWithholdingTax: existing.withholdingTax,
        proposedNetAmount: existing.netAmount,
        receivableDeltaNet: delta,
      });
    }

    const sameDate = existing.paymentDate === obs.paymentDate;
    const sameNet = Money.from(existing.netAmount, 'BRL').equals(Money.from(computed.netAmount, 'BRL'));
    const sameStatus =
      (obs.observationStatus === 'PAID' && existing.status === 'PAID') ||
      (obs.observationStatus === 'CONFIRMED' &&
        (existing.status === 'PAYABLE' || existing.status === 'ENTITLED'));

    if (sameDate && sameNet && sameStatus) {
      return makeItem(
        'MATCHED_EXISTING_EVENT',
        'Matches existing canonical event identically (NO_CHANGE).',
        {
          matchedIdentityKey: existing.identityKey,
          eligibleQuantity: existing.eligibleQuantity,
          proposedGrossAmount: existing.grossAmount,
          proposedWithholdingTax: existing.withholdingTax,
          proposedNetAmount: existing.netAmount,
        },
      );
    }

    // Lower-authority provider (e.g. brapi tier 50) contradicts stronger official B3/XP (100/80)
    if (obs.sourceAuthorityTier < existingTier) {
      return makeItem(
        'SOURCE_CONFLICT',
        `Tier ${obs.sourceAuthorityTier} (${obs.provider}) disagrees with stronger Tier ${existingTier} (${existing.provenance.sourceType}); fail-closed.`,
        {
          matchedIdentityKey: existing.identityKey,
          eligibleQuantity: replay.eligibleQuantity,
          proposedGrossAmount: computed.grossAmount,
          proposedNetAmount: computed.netAmount,
        },
      );
    }

    const nextStatus: IncomeEventStatus =
      obs.observationStatus === 'PAID' ? 'PAID' : obs.paymentDate ? 'PAYABLE' : 'ENTITLED';
    const prevRec =
      existing.productStatus === 'PROVISIONED'
        ? Money.from(existing.netAmount, 'BRL')
        : Money.from('0', 'BRL');
    const nextRec =
      nextStatus === 'PAYABLE' || nextStatus === 'ENTITLED'
        ? Money.from(computed.netAmount, 'BRL')
        : Money.from('0', 'BRL');

    return makeItem('REVISION_REQUIRED', 'Authoritative update candidate (dry-run only).', {
      matchedIdentityKey: existing.identityKey,
      proposedIdentityKey: existing.identityKey,
      proposedStatus: nextStatus,
      eligibleQuantity: replay.eligibleQuantity,
      proposedGrossAmount: computed.grossAmount,
      proposedWithholdingTax: computed.withholdingTax,
      proposedNetAmount: computed.netAmount,
      receivableDeltaNet: nextRec.subtract(prevRec).amount,
    });
  }

  // 8. Brand new confirmed candidate (DRY-RUN ONLY)
  if (obs.observationStatus === 'CANCELLED') {
    return makeItem('NO_CHANGE', 'Cancellation for non-existent canonical event; ignored.');
  }

  const proposedStatus: IncomeEventStatus =
    obs.observationStatus === 'PAID' ? 'PAID' : obs.paymentDate ? 'PAYABLE' : 'ENTITLED';
  const proposedIdentityKey = buildIncomeEventIdentityKey({
    portfolioId: params.portfolioId,
    accountId: params.accountId,
    assetId,
    incomeType: obs.normalizedIncomeType,
    entitlementDate,
    sourceIdentity: `${obs.provider}:${obs.providerEventId ?? obs.observationFingerprint.slice(0, 16)}`,
  });
  const delta =
    proposedStatus === 'PAYABLE' || proposedStatus === 'ENTITLED' ? computed.netAmount : '0';

  return makeItem(
    'NEW_CONFIRMED_EVENT',
    obs.paymentDate
      ? `New confirmed candidate (${replay.eligibleQuantity} @ ${obs.rawRate}) with paymentDate ${obs.paymentDate}.`
      : `New confirmed candidate (${replay.eligibleQuantity} @ ${obs.rawRate}) with paymentDate=null preserved.`,
    {
      proposedIdentityKey,
      proposedStatus,
      eligibleQuantity: replay.eligibleQuantity,
      proposedGrossAmount: computed.grossAmount,
      proposedWithholdingTax: computed.withholdingTax,
      proposedNetAmount: computed.netAmount,
      receivableDeltaNet: delta,
    },
  );
}

export function runProviderReconciliationDryRun(params: {
  readonly provider: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly referenceDate: string;
  readonly assetIdByTicker: ReadonlyMap<string, string>;
  readonly ledgerTransactions: readonly Transaction[];
  readonly existingCanonicalEvents: readonly CanonicalIncomeEvent[];
  readonly fetchResult: ProviderFetchBatchResult;
  readonly anomalyDeltaThresholdBrl?: string;
}): ProviderReconciliationDryRunResult {
  const threshold = Money.from(params.anomalyDeltaThresholdBrl ?? '50000', 'BRL');
  const items: ProviderReconciliationItem[] = [];
  let projectedDelta = Money.from('0', 'BRL');

  let matched = 0;
  let newCandidates = 0;
  let revisionCandidates = 0;
  let noEntitlement = 0;
  let ambiguous = 0;
  let conflicts = 0;
  let unresolved = 0;
  let rejected = 0;

  // Dedupe within the same poll by observationFingerprint
  const seenFingerprints = new Set<string>();
  const uniqueObservations: NormalizedProviderIncomeObservation[] = [];
  for (const obs of params.fetchResult.observations) {
    if (!seenFingerprints.has(obs.observationFingerprint)) {
      seenFingerprints.add(obs.observationFingerprint);
      uniqueObservations.push(obs);
    }
  }

  for (const obs of uniqueObservations) {
    const item = reconcileProviderObservationAgainstCanonical({
      observation: obs,
      portfolioId: params.portfolioId,
      accountId: params.accountId,
      referenceDate: params.referenceDate,
      assetIdByTicker: params.assetIdByTicker,
      ledgerTransactions: params.ledgerTransactions,
      existingCanonicalEvents: params.existingCanonicalEvents,
    });
    items.push(item);
    projectedDelta = projectedDelta.add(Money.from(item.receivableDeltaNet, 'BRL'));

    switch (item.outcome) {
      case 'MATCHED_EXISTING_EVENT':
      case 'NO_CHANGE':
        matched += 1;
        break;
      case 'NEW_CONFIRMED_EVENT':
        newCandidates += 1;
        break;
      case 'REVISION_REQUIRED':
        revisionCandidates += 1;
        break;
      case 'NO_ENTITLEMENT':
        noEntitlement += 1;
        break;
      case 'AMBIGUOUS_MATCH':
        ambiguous += 1;
        break;
      case 'SOURCE_CONFLICT':
        conflicts += 1;
        break;
      case 'UNRESOLVED_ASSET':
        unresolved += 1;
        break;
      case 'UNSUPPORTED_INCOME_TYPE':
      case 'INVALID_PROVIDER_EVENT':
        rejected += 1;
        break;
    }
  }

  const anomalyFlags: string[] = [];
  if (projectedDelta.compare(threshold) > 0) {
    anomalyFlags.push(
      `ANOMALOUS_RECEIVABLE_DELTA: projected delta R$ ${projectedDelta.amount} exceeds pilot guard R$ ${threshold.amount}`,
    );
  }

  const errorsCount = params.fetchResult.errors.length;
  let status: 'SUCCEEDED' | 'PARTIAL' | 'FAILED' = 'SUCCEEDED';
  if (errorsCount > 0 && uniqueObservations.length === 0) {
    status = 'FAILED';
  } else if (params.fetchResult.partialFailure || errorsCount > 0 || anomalyFlags.length > 0) {
    status = 'PARTIAL';
  }

  return Object.freeze({
    status,
    mode: 'DRY_RUN',
    provider: params.provider,
    referenceDate: params.referenceDate,
    counts: Object.freeze({
      fetched: params.fetchResult.observations.length,
      normalized: uniqueObservations.length,
      matched,
      newCandidates,
      revisionCandidates,
      noEntitlement,
      ambiguous,
      conflicts,
      unresolved,
      rejected,
      errors: errorsCount,
    }),
    projectedReceivableDeltaNet: projectedDelta.amount,
    anomalyFlags: Object.freeze(anomalyFlags),
    items: Object.freeze(items),
  });
}
