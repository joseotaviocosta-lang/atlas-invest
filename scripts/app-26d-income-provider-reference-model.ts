import { createHash } from 'node:crypto';
import { Money, Quantity, type Currency, type Transaction } from '@atlas/domain';
import {
  buildIncomeEventIdentityKey,
  computeIncomeAmounts,
  resolveHistoricalEligibleQuantity,
  type CanonicalIncomeEvent,
  type IncomeEventStatus,
  type IncomeEventType,
} from '@atlas/income-engine';

export type ProviderSourceClass =
  | 'OFFICIAL_B3_PRIMARY'
  | 'OFFICIAL_ISSUER_CVM'
  | 'OFFICIAL_BROKER_ACCOUNT'
  | 'COMMERCIAL_MARKET_DATA'
  | 'USER_MANUAL';

export const SOURCE_AUTHORITY_TIER: Readonly<Record<ProviderSourceClass, number>> = Object.freeze({
  OFFICIAL_B3_PRIMARY: 100,
  OFFICIAL_ISSUER_CVM: 90,
  OFFICIAL_BROKER_ACCOUNT: 80,
  COMMERCIAL_MARKET_DATA: 50,
  USER_MANUAL: 30,
});

export type ProviderErrorCode =
  | 'AUTHENTICATION_ERROR'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'MALFORMED_PAYLOAD'
  | 'UNSUPPORTED_EVENT'
  | 'PARTIAL_PAGE_FAILURE';

export interface ProviderIncomeObservation {
  readonly provider: string;
  readonly providerEventId: string;
  readonly sourceClass: ProviderSourceClass;
  readonly adapterVersion: string;
  readonly observedAt: string; // ISO-8601 UTC
  readonly rawPayloadHash?: string;
  readonly ticker: string;
  readonly incomeType: IncomeEventType | 'REIMBURSEMENT' | 'SUBSCRIPTION_RECEIPT';
  readonly observationStatus: 'CONFIRMED' | 'PAID' | 'CANCELLED';
  readonly currency: Currency;
  readonly declaredDate: string | null;
  readonly recordDate: string | null; // Data COM
  readonly exDate: string | null;
  readonly paymentDate: string | null; // null = Indefinido (allowed!)
  readonly amountPerUnit: string | null; // Decimal string
  readonly grossAmount?: string | null; // Optional account-specific gross
  readonly withholdingTax?: string | null; // Never inferred if null
  readonly accountSpecificQuantity?: string | null; // Optional broker-reported qty
}

export interface ProviderFetchResult {
  readonly observations: readonly ProviderIncomeObservation[];
  readonly partialFailure: boolean;
  readonly errors: readonly { readonly code: ProviderErrorCode; readonly message: string }[];
}

export interface IConfirmedIncomeProviderAdapter {
  readonly providerName: string;
  readonly sourceClass: ProviderSourceClass;
  readonly adapterVersion: string;
  fetchConfirmedIncomeEvents(params: {
    readonly tickers: readonly string[];
    readonly sinceDate: string;
    readonly cursor?: string | null;
  }): Promise<ProviderFetchResult>;
}

export type ReconciliationDecision =
  | 'MATCHED_EXISTING_EVENT'
  | 'NEW_CONFIRMED_EVENT'
  | 'ANNOUNCED_ONLY'
  | 'REVISION_REQUIRED'
  | 'AMBIGUOUS_MATCH'
  | 'SOURCE_CONFLICT'
  | 'UNRESOLVED_ASSET'
  | 'OUT_OF_SCOPE_CURRENCY'
  | 'REJECTED_INVALID_OBSERVATION';

export type SyncRunStatus = 'STARTED' | 'SUCCEEDED' | 'PARTIAL' | 'FAILED';

export interface ReconciledObservationOutcome {
  readonly providerEventId: string;
  readonly ticker: string;
  readonly decision: ReconciliationDecision;
  readonly matchedIdentityKey: string | null;
  readonly proposedIdentityKey: string | null;
  readonly proposedStatus: IncomeEventStatus | null;
  readonly eligibleQuantity: string | null;
  readonly proposedGrossAmount: string | null;
  readonly proposedWithholdingTax: string | null;
  readonly proposedNetAmount: string | null;
  readonly receivableDeltaNet: string; // Decimal string ('0' if no change)
  readonly reason: string;
}

export interface SyncRunMetrics {
  readonly fetched: number;
  readonly matched: number;
  readonly newEvents: number;
  readonly revised: number;
  readonly announcedOnly: number;
  readonly ambiguous: number;
  readonly conflicts: number;
  readonly unresolved: number;
  readonly skipped: number;
  readonly rejected: number;
  readonly errors: number;
}

export interface ProviderDryRunReport {
  readonly status: SyncRunStatus;
  readonly provider: string;
  readonly dryRun: true;
  readonly providerCallsExecuted: 0;
  readonly referenceDate: string;
  readonly metrics: SyncRunMetrics;
  readonly projectedReceivableDeltaNet: string;
  readonly anomalyGuardsTriggered: readonly string[];
  readonly outcomes: readonly ReconciledObservationOutcome[];
}

function sourceTypeToAuthorityTier(sourceType: string): number {
  switch (sourceType) {
    case 'B3_FILE':
      return SOURCE_AUTHORITY_TIER.OFFICIAL_B3_PRIMARY;
    case 'XP_FILE':
      return SOURCE_AUTHORITY_TIER.OFFICIAL_BROKER_ACCOUNT;
    case 'PROVIDER':
      return SOURCE_AUTHORITY_TIER.COMMERCIAL_MARKET_DATA;
    case 'MANUAL':
    default:
      return SOURCE_AUTHORITY_TIER.USER_MANUAL;
  }
}

function isReasonableFutureDate(dateStr: string, referenceDate: string): boolean {
  const refYear = Number(referenceDate.slice(0, 4));
  const targetYear = Number(dateStr.slice(0, 4));
  return targetYear <= refYear + 5;
}

export function hashRawObservationPayload(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function reconcileProviderObservation(params: {
  readonly observation: ProviderIncomeObservation;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly referenceDate: string;
  readonly assetIdByTicker: ReadonlyMap<string, string>;
  readonly ledgerTransactions: readonly Transaction[];
  readonly existingCanonicalEvents: readonly CanonicalIncomeEvent[];
}): ReconciledObservationOutcome {
  const { observation: obs } = params;
  const zeroOutcome = (
    decision: ReconciliationDecision,
    reason: string,
    extra: Partial<ReconciledObservationOutcome> = {},
  ): ReconciledObservationOutcome => ({
    providerEventId: obs.providerEventId,
    ticker: obs.ticker,
    decision,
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

  // 1. BRL MVP Scope Guard (USD stays excluded without FX)
  if (obs.currency !== 'BRL') {
    return zeroOutcome('OUT_OF_SCOPE_CURRENCY', `Currency ${obs.currency} excluded from BRL MVP.`);
  }

  // 2. Non-income corporate events fail-closed
  if (obs.incomeType === 'REIMBURSEMENT' || obs.incomeType === 'SUBSCRIPTION_RECEIPT') {
    return zeroOutcome(
      'REJECTED_INVALID_OBSERVATION',
      `Event type ${obs.incomeType} is not a canonical provento.`,
    );
  }

  // 3. Amount validity & sign guards (Decimal-only)
  if (obs.amountPerUnit !== null) {
    try {
      const unitQ = Quantity.from(obs.amountPerUnit);
      if (unitQ.isNegative() || unitQ.isZero()) {
        return zeroOutcome('REJECTED_INVALID_OBSERVATION', 'Non-positive amountPerUnit rejected fail-closed.');
      }
    } catch {
      return zeroOutcome('REJECTED_INVALID_OBSERVATION', 'Malformed decimal amountPerUnit.');
    }
  }
  if (obs.grossAmount !== undefined && obs.grossAmount !== null) {
    try {
      const g = Money.from(obs.grossAmount, 'BRL');
      if (g.isNegative() || g.isZero()) {
        return zeroOutcome('REJECTED_INVALID_OBSERVATION', 'Non-positive grossAmount rejected fail-closed.');
      }
    } catch {
      return zeroOutcome('REJECTED_INVALID_OBSERVATION', 'Malformed decimal grossAmount.');
    }
  }

  // 4. Date sanity guards
  if (obs.recordDate && obs.paymentDate && obs.paymentDate < obs.recordDate) {
    return zeroOutcome(
      'REJECTED_INVALID_OBSERVATION',
      `paymentDate (${obs.paymentDate}) precedes recordDate (${obs.recordDate}).`,
    );
  }
  if (obs.paymentDate && !isReasonableFutureDate(obs.paymentDate, params.referenceDate)) {
    return zeroOutcome(
      'REJECTED_INVALID_OBSERVATION',
      `paymentDate (${obs.paymentDate}) exceeds reasonable 5-year horizon.`,
    );
  }

  // 5. Asset resolution (never auto-create unresolved assets)
  const assetId = params.assetIdByTicker.get(obs.ticker.toUpperCase());
  if (!assetId) {
    return zeroOutcome('UNRESOLVED_ASSET', `Ticker ${obs.ticker} not found in canonical asset registry.`);
  }

  // 6. Historical Eligibility Replay at recordDate (NEVER current quantity, independent of cost basis!)
  const entitlementDate = obs.recordDate ?? obs.declaredDate ?? obs.paymentDate ?? params.referenceDate;
  const replay = resolveHistoricalEligibleQuantity({
    portfolioId: params.portfolioId,
    transactions: params.ledgerTransactions,
    assetId,
    entitlementDate,
  });
  const eligibleQty = Quantity.from(replay.eligibleQuantity);

  if (obs.observationStatus !== 'CANCELLED' && (eligibleQty.isZero() || eligibleQty.isNegative())) {
    return zeroOutcome(
      'ANNOUNCED_ONLY',
      `No proven historical holding for ${obs.ticker} at entitlementDate ${entitlementDate}; not provisioned.`,
      { eligibleQuantity: '0', proposedStatus: 'ANNOUNCED' },
    );
  }

  // Compute canonical Decimal amounts (no inferred withholdingTax!)
  const computed =
    obs.observationStatus === 'CANCELLED'
      ? { grossAmount: '0', withholdingTax: null, netAmount: '0' }
      : computeIncomeAmounts({
          eligibleQuantity: replay.eligibleQuantity,
          amountPerUnit: obs.amountPerUnit,
          grossAmount: obs.grossAmount ?? null,
          withholdingTax: obs.withholdingTax ?? null,
          currency: 'BRL',
        });

  // 7. Cross-source matching against existing canonical events (independent of vendor ID)
  const candidates = params.existingCanonicalEvents.filter((e) => {
    if (e.assetId !== assetId || e.incomeType !== obs.incomeType || e.currency !== 'BRL') {
      return false;
    }
    if (e.status === 'CANCELLED') return false;

    // Match by recordDate when both have it
    if (obs.recordDate && e.recordDate && obs.recordDate === e.recordDate) return true;
    // Match by paymentDate when both have it
    if (obs.paymentDate && e.paymentDate && obs.paymentDate === e.paymentDate) return true;
    // Match by exact amountPerUnit or grossAmount when dates shifted or unknown
    if (
      obs.amountPerUnit &&
      e.amountPerUnit &&
      Quantity.from(obs.amountPerUnit).equals(Quantity.from(e.amountPerUnit))
    ) {
      return true;
    }
    if (
      computed.grossAmount !== '0' &&
      Money.from(computed.grossAmount, 'BRL').equals(Money.from(e.grossAmount, 'BRL'))
    ) {
      return true;
    }
    return false;
  });

  if (candidates.length > 1) {
    return zeroOutcome(
      'AMBIGUOUS_MATCH',
      `Multiple (${candidates.length}) existing canonical events plausibly match ${obs.ticker}; fail-closed.`,
      { eligibleQuantity: replay.eligibleQuantity },
    );
  }

  const providerTier = SOURCE_AUTHORITY_TIER[obs.sourceClass];

  if (candidates.length === 1) {
    const existing = candidates[0]!;
    const existingTier = sourceTypeToAuthorityTier(existing.provenance.sourceType);

    // Cancellation -> append-only revision (never delete!)
    if (obs.observationStatus === 'CANCELLED') {
      if (providerTier < existingTier) {
        return zeroOutcome(
          'SOURCE_CONFLICT',
          `Lower-authority provider (${obs.sourceClass}) cannot cancel higher-authority event (${existing.provenance.sourceType}).`,
          { matchedIdentityKey: existing.identityKey },
        );
      }
      const delta =
        existing.productStatus === 'PROVISIONED'
          ? Money.from('0', 'BRL').subtract(Money.from(existing.netAmount, 'BRL')).amount
          : '0';
      return zeroOutcome('REVISION_REQUIRED', 'Confirmed event cancelled by authoritative provider; append CANCELLED revision.', {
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
      return zeroOutcome('MATCHED_EXISTING_EVENT', 'Identical to existing canonical event; NO_CHANGE (idempotent).', {
        matchedIdentityKey: existing.identityKey,
        eligibleQuantity: existing.eligibleQuantity,
        proposedGrossAmount: existing.grossAmount,
        proposedWithholdingTax: existing.withholdingTax,
        proposedNetAmount: existing.netAmount,
      });
    }

    // Disagreement with stronger official source -> fail-closed SOURCE_CONFLICT
    if (providerTier < existingTier) {
      return zeroOutcome(
        'SOURCE_CONFLICT',
        `Provider (${obs.sourceClass}, tier ${providerTier}) disagrees with stronger source (${existing.provenance.sourceType}, tier ${existingTier}); fail-closed.`,
        {
          matchedIdentityKey: existing.identityKey,
          eligibleQuantity: replay.eligibleQuantity,
          proposedGrossAmount: computed.grossAmount,
          proposedNetAmount: computed.netAmount,
        },
      );
    }

    // Authoritative revision (paymentDate change, amount correction, or transition to PAID)
    const nextStatus: IncomeEventStatus =
      obs.observationStatus === 'PAID'
        ? 'PAID'
        : obs.paymentDate
          ? 'PAYABLE'
          : 'ENTITLED';
    const prevReceivable =
      existing.productStatus === 'PROVISIONED' ? Money.from(existing.netAmount, 'BRL') : Money.from('0', 'BRL');
    const nextReceivable =
      nextStatus === 'PAYABLE' || nextStatus === 'ENTITLED'
        ? Money.from(computed.netAmount, 'BRL')
        : Money.from('0', 'BRL');

    return zeroOutcome(
      'REVISION_REQUIRED',
      `Authoritative update detected (${!sameDate ? 'paymentDate' : ''}${!sameDate && !sameNet ? '+' : ''}${!sameNet ? 'amount' : ''}${sameDate && sameNet ? 'status' : ''}); append revision ${existing.latestRevisionNumber + 1}.`,
      {
        matchedIdentityKey: existing.identityKey,
        proposedIdentityKey: existing.identityKey,
        proposedStatus: nextStatus,
        eligibleQuantity: replay.eligibleQuantity,
        proposedGrossAmount: computed.grossAmount,
        proposedWithholdingTax: computed.withholdingTax,
        proposedNetAmount: computed.netAmount,
        receivableDeltaNet: nextReceivable.subtract(prevReceivable).amount,
      },
    );
  }

  // 8. Brand new confirmed event with proven entitlement
  if (obs.observationStatus === 'CANCELLED') {
    return zeroOutcome('MATCHED_EXISTING_EVENT', 'Cancellation for non-existent local event; skipped cleanly.');
  }

  const proposedStatus: IncomeEventStatus =
    obs.observationStatus === 'PAID' ? 'PAID' : obs.paymentDate ? 'PAYABLE' : 'ENTITLED';
  const proposedIdentityKey = buildIncomeEventIdentityKey({
    portfolioId: params.portfolioId,
    accountId: params.accountId,
    assetId,
    incomeType: obs.incomeType,
    entitlementDate,
    sourceIdentity: `${obs.provider}:${obs.providerEventId}`,
  });
  const delta =
    proposedStatus === 'PAYABLE' || proposedStatus === 'ENTITLED' ? computed.netAmount : '0';

  return zeroOutcome(
    'NEW_CONFIRMED_EVENT',
    obs.paymentDate
      ? `Confirmed ${obs.incomeType} with proven entitlement (${replay.eligibleQuantity}) and paymentDate ${obs.paymentDate}.`
      : `Confirmed ${obs.incomeType} with proven entitlement (${replay.eligibleQuantity}) and unknown paymentDate (null preserved).`,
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

export function simulateProviderSyncDryRun(params: {
  readonly provider: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly referenceDate: string;
  readonly assetIdByTicker: ReadonlyMap<string, string>;
  readonly ledgerTransactions: readonly Transaction[];
  readonly existingCanonicalEvents: readonly CanonicalIncomeEvent[];
  readonly fetchResult: ProviderFetchResult;
  readonly anomalySpikeThresholdBrl?: string;
}): ProviderDryRunReport {
  const threshold = Money.from(params.anomalySpikeThresholdBrl ?? '50000', 'BRL');
  const outcomes: ReconciledObservationOutcome[] = [];
  let projectedDelta = Money.from('0', 'BRL');

  let matched = 0;
  let newEvents = 0;
  let revised = 0;
  let announcedOnly = 0;
  let ambiguous = 0;
  let conflicts = 0;
  let unresolved = 0;
  let skipped = 0;
  let rejected = 0;

  for (const obs of params.fetchResult.observations) {
    const out = reconcileProviderObservation({
      observation: obs,
      portfolioId: params.portfolioId,
      accountId: params.accountId,
      referenceDate: params.referenceDate,
      assetIdByTicker: params.assetIdByTicker,
      ledgerTransactions: params.ledgerTransactions,
      existingCanonicalEvents: params.existingCanonicalEvents,
    });
    outcomes.push(out);
    projectedDelta = projectedDelta.add(Money.from(out.receivableDeltaNet, 'BRL'));

    switch (out.decision) {
      case 'MATCHED_EXISTING_EVENT':
        matched += 1;
        break;
      case 'NEW_CONFIRMED_EVENT':
        newEvents += 1;
        break;
      case 'REVISION_REQUIRED':
        revised += 1;
        break;
      case 'ANNOUNCED_ONLY':
        announcedOnly += 1;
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
      case 'OUT_OF_SCOPE_CURRENCY':
        skipped += 1;
        break;
      case 'REJECTED_INVALID_OBSERVATION':
        rejected += 1;
        break;
    }
  }

  const anomalyGuardsTriggered: string[] = [];
  if (projectedDelta.compare(threshold) > 0) {
    anomalyGuardsTriggered.push(
      `ANOMALY_RECEIVABLE_SPIKE: projected delta R$ ${projectedDelta.amount} exceeds threshold R$ ${threshold.amount}`,
    );
  }

  const errorsCount = params.fetchResult.errors.length;
  let status: SyncRunStatus = 'SUCCEEDED';
  if (errorsCount > 0 && params.fetchResult.observations.length === 0) {
    status = 'FAILED';
  } else if (params.fetchResult.partialFailure || errorsCount > 0 || anomalyGuardsTriggered.length > 0) {
    status = 'PARTIAL';
  }

  return Object.freeze({
    status,
    provider: params.provider,
    dryRun: true,
    providerCallsExecuted: 0,
    referenceDate: params.referenceDate,
    metrics: Object.freeze({
      fetched: params.fetchResult.observations.length,
      matched,
      newEvents,
      revised,
      announcedOnly,
      ambiguous,
      conflicts,
      unresolved,
      skipped,
      rejected,
      errors: errorsCount,
    }),
    projectedReceivableDeltaNet: projectedDelta.amount,
    anomalyGuardsTriggered: Object.freeze(anomalyGuardsTriggered),
    outcomes: Object.freeze(outcomes),
  });
}
