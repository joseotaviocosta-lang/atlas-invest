/**
 * APP-26B — Canonical income event projection (restored in APP-26I after an
 * accidental overwrite; logic verified byte-equivalent against the shipped
 * bundle implementation).
 */
import { LocalDate, Money, Quantity } from '@atlas/domain';
import { buildLegacyPaidIdentityKey, computeIncomeAmounts } from './identity';
import type {
  CanonicalIncomeEvent,
  IncomeDataQualityStatus,
  IncomeEventRevisionInput,
  IncomeEventStatus,
  LegacyPaidIncomeTransactionInput,
  ProductIncomeStatus,
} from './types';

const STATUS_PRECEDENCE: Record<IncomeEventStatus, number> = {
  ANNOUNCED: 1,
  ENTITLED: 2,
  PAYABLE: 3,
  PAID: 4,
  CANCELLED: 5,
};

function validateOptionalCivilDate(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.trim() === '') return null;
  LocalDate.from(value);
  return value;
}

function deriveProductStatus(rev: IncomeEventRevisionInput): ProductIncomeStatus | null {
  if (rev.status === 'PAID') return 'RECEIVED';
  if (rev.status === 'ENTITLED' || rev.status === 'PAYABLE') {
    const hasProvenQty =
      rev.eligibleQuantity != null && Quantity.from(rev.eligibleQuantity).isPositive();
    const hasOfficialStatementProvenance =
      (rev.provenance.sourceType === 'B3_FILE' || rev.provenance.sourceType === 'XP_FILE') &&
      Money.from(rev.grossAmount, rev.currency as never).isPositive();
    return hasProvenQty || hasOfficialStatementProvenance ? 'PROVISIONED' : null;
  }
  return null;
}

function compareRevisions(a: IncomeEventRevisionInput, b: IncomeEventRevisionInput): number {
  if (a.revisionNumber !== b.revisionNumber) return a.revisionNumber - b.revisionNumber;
  const sa = STATUS_PRECEDENCE[a.status];
  const sb = STATUS_PRECEDENCE[b.status];
  if (sa !== sb) return sa - sb;
  const oa = a.provenance.observedAt;
  const ob = b.provenance.observedAt;
  if (oa !== ob) return oa.localeCompare(ob);
  return a.id.localeCompare(b.id);
}

export function projectCanonicalIncomeEvents(input: {
  readonly revisions: readonly IncomeEventRevisionInput[];
  readonly legacyPaidTransactions?: readonly LegacyPaidIncomeTransactionInput[];
  readonly tickerByAssetId?: ReadonlyMap<string, string>;
}): readonly CanonicalIncomeEvent[] {
  const revisionsByIdentity = new Map<string, IncomeEventRevisionInput[]>();
  for (const rev of input.revisions) {
    const list = revisionsByIdentity.get(rev.identityKey);
    if (list) list.push(rev);
    else revisionsByIdentity.set(rev.identityKey, [rev]);
  }
  const canonicalEvents: CanonicalIncomeEvent[] = [];
  const linkedPaidTransactionIds = new Set<string>();
  for (const [identityKey, revList] of revisionsByIdentity.entries()) {
    const sorted = [...revList].sort(compareRevisions);
    const latest = sorted[sorted.length - 1]!;
    const currency = latest.currency;
    const declaredDate = validateOptionalCivilDate(latest.declaredDate);
    const recordDate = validateOptionalCivilDate(latest.recordDate);
    const exDate = validateOptionalCivilDate(latest.exDate);
    const paymentDate = validateOptionalCivilDate(latest.paymentDate);
    const amounts = computeIncomeAmounts({
      eligibleQuantity: latest.eligibleQuantity,
      amountPerUnit: latest.amountPerUnit,
      grossAmount: latest.grossAmount,
      withholdingTax: latest.withholdingTax,
      currency: currency as never,
    });
    if (latest.status === 'PAID' && latest.paidTransactionId) {
      linkedPaidTransactionIds.add(latest.paidTransactionId);
    }
    const productStatus = deriveProductStatus(latest);
    const paymentDateClassification = paymentDate ? 'KNOWN_DATE' : 'CONFIRMED_PAYMENT_DATE_UNKNOWN';
    const eventQuality: IncomeDataQualityStatus =
      recordDate && paymentDate && latest.eligibleQuantity ? 'COMPLETE' : 'PARTIAL';
    const ticker = latest.ticker ?? input.tickerByAssetId?.get(latest.assetId) ?? latest.assetId;
    canonicalEvents.push(
      Object.freeze({
        eventId: latest.id,
        identityKey,
        revisionNumber: latest.revisionNumber,
        revisionCount: sorted.length,
        portfolioId: latest.portfolioId,
        accountId: latest.accountId,
        assetId: latest.assetId,
        ticker,
        incomeType: latest.incomeType,
        status: latest.status,
        productStatus,
        currency: currency as never,
        declaredDate,
        recordDate,
        exDate,
        paymentDate,
        paymentDateClassification: paymentDateClassification as CanonicalIncomeEvent['paymentDateClassification'],
        eligibleQuantity: latest.eligibleQuantity ?? null,
        amountPerUnit: latest.amountPerUnit ?? null,
        grossAmount: amounts.grossAmount,
        withholdingTax: amounts.withholdingTax,
        netAmount: amounts.netAmount,
        paidTransactionId: latest.paidTransactionId ?? null,
        isLegacyTransaction: false,
        provenance: Object.freeze({ ...latest.provenance }),
        eventQuality,
      }),
    );
  }
  for (const legacy of input.legacyPaidTransactions ?? []) {
    if (linkedPaidTransactionIds.has(legacy.transactionId)) continue;
    const currency = legacy.currency;
    const paymentDate = validateOptionalCivilDate(legacy.settlementDate ?? legacy.tradeDate);
    const amounts = computeIncomeAmounts({
      grossAmount: legacy.grossAmount,
      withholdingTax: legacy.withholdingTax ?? null,
      currency: currency as never,
    });
    const ticker = legacy.ticker ?? input.tickerByAssetId?.get(legacy.assetId) ?? legacy.assetId;
    const sourceType = (legacy.provider ?? '').toUpperCase().includes('AVENUE')
      ? 'AVENUE'
      : legacy.source === 'B3'
        ? 'B3_FILE'
        : 'LEDGER_TRANSACTION';
    canonicalEvents.push(
      Object.freeze({
        eventId: legacy.transactionId,
        identityKey: buildLegacyPaidIdentityKey(legacy.transactionId),
        revisionNumber: 1,
        revisionCount: 1,
        portfolioId: legacy.portfolioId,
        accountId: legacy.accountId,
        assetId: legacy.assetId,
        ticker,
        incomeType: legacy.type,
        status: 'PAID',
        productStatus: 'RECEIVED',
        currency: currency as never,
        declaredDate: null,
        recordDate: null,
        exDate: null,
        paymentDate,
        paymentDateClassification: (paymentDate ? 'KNOWN_DATE' : 'CONFIRMED_PAYMENT_DATE_UNKNOWN') as CanonicalIncomeEvent['paymentDateClassification'],
        eligibleQuantity: null,
        amountPerUnit: null,
        grossAmount: amounts.grossAmount,
        withholdingTax: amounts.withholdingTax,
        netAmount: amounts.netAmount,
        paidTransactionId: legacy.transactionId,
        isLegacyTransaction: true,
        provenance: Object.freeze({
          sourceType: sourceType as CanonicalIncomeEvent['provenance']['sourceType'],
          sourceName: legacy.provider ?? legacy.source,
          sourceReference: legacy.externalId ?? legacy.transactionId,
          externalId: legacy.externalId ?? null,
          observedAt: legacy.createdAt,
          metadata: null,
        }),
        eventQuality: 'PARTIAL',
      }),
    );
  }
  return Object.freeze(
    canonicalEvents.sort((a, b) => {
      const da = a.paymentDate ?? '9999-99-99';
      const db = b.paymentDate ?? '9999-99-99';
      if (da !== db) return da.localeCompare(db);
      if (a.ticker !== b.ticker) return a.ticker.localeCompare(b.ticker);
      return a.identityKey.localeCompare(b.identityKey);
    }),
  );
}
