import { describe, expect, it } from 'vitest';
import {
  buildAssistedCandidate,
  buildFinancialImpactBreakdown,
  buildPreviewSnapshot,
  classifyTemporalIncome,
  computePreviewFingerprint,
  type ProviderReconciliationItem,
} from '@atlas/income-engine';

const REF = '2026-12-18';

function item(over: Partial<ProviderReconciliationItem>): ProviderReconciliationItem {
  return {
    observationFingerprint: 'fp1',
    providerEventId: null,
    ticker: 'MXRF11',
    outcome: 'NEW_CONFIRMED_EVENT',
    matchedIdentityKey: null,
    proposedIdentityKey: 'INC:abc',
    proposedStatus: 'PAYABLE',
    eligibleQuantity: '620',
    proposedGrossAmount: '58.9',
    proposedWithholdingTax: null,
    proposedNetAmount: '58.9',
    receivableDeltaNet: '58.9',
    reason: 'test',
    ...over,
  };
}

describe('APP-26D-R2 temporal classification', () => {
  it('S03: past paymentDate without settlement evidence is PAST_DUE, never PAID', () => {
    expect(
      classifyTemporalIncome({
        declaredDate: '2026-10-30',
        recordDate: '2026-10-30',
        paymentDate: '2026-11-16',
        referenceDate: REF,
        observationStatus: 'CONFIRMED',
      }),
    ).toBe('PAST_DUE_UNCONFIRMED_PAYMENT');
    const c = buildAssistedCandidate({
      item: item({}),
      portfolioId: 'p1',
      observationStatus: 'CONFIRMED',
      declaredDate: '2026-10-30',
      recordDate: '2026-10-30',
      paymentDate: '2026-11-16',
      referenceDate: REF,
    });
    expect(c.approvable).toBe(false);
    expect(c.proposedCanonicalStatus).not.toBe('PAID');
    expect(c.blockingReasons.join(' ')).toContain('PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE');
  });

  it('S02: future recordDate is FUTURE_RECORD_DATE / ANNOUNCED estimate', () => {
    const c = buildAssistedCandidate({
      item: item({ ticker: 'PETR4', eligibleQuantity: '200', proposedGrossAmount: '72.38792', proposedNetAmount: '72.38792' }),
      portfolioId: 'p1',
      observationStatus: 'CONFIRMED',
      declaredDate: '2026-12-02',
      recordDate: '2026-12-21',
      paymentDate: '2027-03-22',
      referenceDate: REF,
    });
    expect(c.temporalClassification).toBe('FUTURE_RECORD_DATE');
    expect(c.proposedCanonicalStatus).toBe('ANNOUNCED');
    expect(c.approvable).toBe(true);
  });

  it('S01: entitled future payment is approvable PAYABLE', () => {
    const c = buildAssistedCandidate({
      item: item({}),
      portfolioId: 'p1',
      observationStatus: 'CONFIRMED',
      declaredDate: '2026-11-30',
      recordDate: '2026-11-30',
      paymentDate: '2026-12-28',
      referenceDate: REF,
    });
    expect(c.temporalClassification).toBe('ENTITLED_FUTURE_PAYMENT');
    expect(c.proposedCanonicalStatus).toBe('PAYABLE');
    expect(c.approvable).toBe(true);
  });

  it('S04: paymentDate null preserved -> ENTITLED_PAYMENT_DATE_UNKNOWN', () => {
    const c = buildAssistedCandidate({
      item: item({}),
      portfolioId: 'p1',
      observationStatus: 'CONFIRMED',
      declaredDate: '2026-11-30',
      recordDate: '2026-11-30',
      paymentDate: null,
      referenceDate: REF,
    });
    expect(c.temporalClassification).toBe('ENTITLED_PAYMENT_DATE_UNKNOWN');
    expect(c.proposedCanonicalStatus).toBe('ENTITLED');
  });

  it('S05/S07/S08: conflict, ambiguous and no-entitlement outcomes are blocked', () => {
    for (const outcome of ['SOURCE_CONFLICT', 'AMBIGUOUS_MATCH', 'NO_ENTITLEMENT', 'INVALID_PROVIDER_EVENT'] as const) {
      const c = buildAssistedCandidate({
        item: item({ outcome, proposedIdentityKey: null }),
        portfolioId: 'p1',
        observationStatus: 'CONFIRMED',
        declaredDate: '2026-11-30',
        recordDate: '2026-11-30',
        paymentDate: '2026-12-14',
        referenceDate: REF,
      });
      expect(c.approvable).toBe(false);
    }
  });

  it('missing recordDate -> INSUFFICIENT_TEMPORAL_EVIDENCE blocked', () => {
    const c = buildAssistedCandidate({
      item: item({}),
      portfolioId: 'p1',
      observationStatus: 'CONFIRMED',
      declaredDate: null,
      recordDate: null,
      paymentDate: '2027-01-15',
      referenceDate: REF,
    });
    expect(c.temporalClassification).toBe('INSUFFICIENT_TEMPORAL_EVIDENCE');
    expect(c.approvable).toBe(false);
  });
});

describe('APP-26D-R2 preview fingerprint', () => {
  it('is deterministic and changes when material fields change (stale detection)', () => {
    const cand = buildAssistedCandidate({
      item: item({}),
      portfolioId: 'p1',
      observationStatus: 'CONFIRMED',
      declaredDate: '2026-11-30',
      recordDate: '2026-11-30',
      paymentDate: '2026-12-28',
      referenceDate: REF,
    });
    const snap = buildPreviewSnapshot({ candidate: cand, referenceDate: REF });
    expect(computePreviewFingerprint(snap)).toBe(computePreviewFingerprint({ ...snap }));
    const changed = buildPreviewSnapshot({
      candidate: { ...cand, netAmount: '59.9' },
      referenceDate: REF,
    });
    expect(computePreviewFingerprint(changed)).not.toBe(computePreviewFingerprint(snap));
  });
});

describe('APP-26D-R2 financial impact breakdown', () => {
  it('separates entitled, future-announced and past-due; legacy total reconciles', () => {
    const mk = (
      fp: string,
      recordDate: string,
      paymentDate: string,
      net: string,
    ) =>
      buildAssistedCandidate({
        item: item({ observationFingerprint: fp, proposedNetAmount: net, proposedGrossAmount: net, receivableDeltaNet: net }),
        portfolioId: 'p1',
        observationStatus: 'CONFIRMED',
        declaredDate: recordDate,
        recordDate,
        paymentDate,
        referenceDate: REF,
      });
    const entitled = mk('a', '2026-11-30', '2026-12-28', '100');
    const future = mk('b', '2026-12-21', '2027-03-22', '50');
    const pastDue = mk('c', '2026-10-30', '2026-11-16', '58.9');
    const legacyItems = [entitled, future, pastDue].map((c) =>
      item({ observationFingerprint: c.observationFingerprint, proposedNetAmount: c.netAmount, receivableDeltaNet: c.netAmount }),
    );
    const bd = buildFinancialImpactBreakdown([entitled, future, pastDue], legacyItems);
    expect(bd.entitledReceivableNet).toBe('100');
    expect(bd.futureRecordAnnouncedNet).toBe('50');
    expect(bd.pastDueUnconfirmedNet).toBe('58.9');
    expect(bd.confirmedReceivedNet).toBe('0');
    expect(bd.previousProjectedReceivableDeltaNet).toBe('208.9');
    expect(bd.counts.approvableNew).toBe(2);
    expect(bd.counts.pastDueUnconfirmed).toBe(1);
  });
});
