import { describe, expect, it } from 'vitest';
import { classifyTemporalIncome } from '@atlas/income-engine';

/**
 * APP-26D-R2-HV01 — temporal boundary matrix (civil YYYY-MM-DD string semantics,
 * no Date/timezone conversion: comparisons are lexicographic on civil dates).
 */
const base = {
  declaredDate: '2026-12-02',
  recordDate: '2026-12-21',
  paymentDate: '2027-03-22',
  observationStatus: 'CONFIRMED' as const,
};

describe('HV01 temporal boundaries', () => {
  it('day before recordDate -> FUTURE_RECORD_DATE', () => {
    expect(classifyTemporalIncome({ ...base, referenceDate: '2026-12-20' })).toBe('FUTURE_RECORD_DATE');
  });
  it('on recordDate -> entitled (future payment)', () => {
    expect(classifyTemporalIncome({ ...base, referenceDate: '2026-12-21' })).toBe('ENTITLED_FUTURE_PAYMENT');
  });
  it('day before paymentDate -> ENTITLED_FUTURE_PAYMENT', () => {
    expect(classifyTemporalIncome({ ...base, referenceDate: '2027-03-21' })).toBe('ENTITLED_FUTURE_PAYMENT');
  });
  it('on paymentDate (no settlement evidence) -> PAST_DUE_UNCONFIRMED_PAYMENT', () => {
    expect(classifyTemporalIncome({ ...base, referenceDate: '2027-03-22' })).toBe('PAST_DUE_UNCONFIRMED_PAYMENT');
  });
  it('after paymentDate without settlement evidence -> PAST_DUE_UNCONFIRMED_PAYMENT', () => {
    expect(classifyTemporalIncome({ ...base, referenceDate: '2027-03-23' })).toBe('PAST_DUE_UNCONFIRMED_PAYMENT');
  });
  it('paymentDate null after recordDate -> ENTITLED_PAYMENT_DATE_UNKNOWN', () => {
    expect(
      classifyTemporalIncome({ ...base, paymentDate: null, referenceDate: '2027-01-01' }),
    ).toBe('ENTITLED_PAYMENT_DATE_UNKNOWN');
  });
  it('recordDate unknown -> INSUFFICIENT_TEMPORAL_EVIDENCE', () => {
    expect(
      classifyTemporalIncome({ ...base, recordDate: null, referenceDate: '2026-12-18' }),
    ).toBe('INSUFFICIENT_TEMPORAL_EVIDENCE');
  });
  it('PAID observation status -> HISTORICAL_PAYMENT_CONFIRMED', () => {
    expect(
      classifyTemporalIncome({ ...base, observationStatus: 'PAID', referenceDate: '2027-01-01' }),
    ).toBe('HISTORICAL_PAYMENT_CONFIRMED');
  });
  it('explicit settlement evidence -> HISTORICAL_PAYMENT_CONFIRMED', () => {
    expect(
      classifyTemporalIncome({ ...base, referenceDate: '2027-04-01', hasSettlementEvidence: true }),
    ).toBe('HISTORICAL_PAYMENT_CONFIRMED');
  });
});
