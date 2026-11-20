import { describe, expect, it } from 'vitest';
import {
  ATLAS_TEMPLATE_VERSION,
  UNIVERSAL_TEMPLATE_COLUMNS,
  canonicalCashFingerprint,
  crossSourceMatchKey,
  findCrossSourceDuplicates,
  parseUniversalTemplateMatrix,
} from '@atlas/import-engine';

/**
 * APP-23G — cash movement foundation.
 * DEPOSIT/WITHDRAWAL/FEE are value-only events in the native currency; FX
 * remains explicitly unsupported until a two-sided model exists.
 */

const HEADERS = [...UNIVERSAL_TEMPLATE_COLUMNS];

function cashRow(over: Partial<Record<(typeof HEADERS)[number], string>> = {}): string[] {
  const base: Record<string, string> = {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue - Investment Account',
    date: '2026-10-21',
    event_type: 'DEPOSIT',
    asset: '',
    asset_type: '',
    exchange: '',
    currency: 'USD',
    quantity: '',
    unit_price: '',
    gross_amount: '1000.00',
    fees: '',
    settlement_date: '',
    withholding: '',
    withholding_kind: '',
    net_amount: '',
    external_id: '',
    description: '',
    source_reference: '',
    notes: '',
  };
  return HEADERS.map((column) => over[column] ?? base[column] ?? '');
}

function parseRow(row: string[]) {
  return parseUniversalTemplateMatrix([HEADERS, row]).rows[0]!;
}

describe('APP-23G — cash events', () => {
  it('CASE 1 — a USD deposit is confirmable and carries no asset', () => {
    const row = parseRow(cashRow());
    expect(row.eventType).toBe('DEPOSIT');
    expect(row.asset).toBeNull();
    expect(row.currency).toBe('USD');
    expect(row.grossAmount).toBe('1000.00');
    expect(row.status).toBe('READY');
    expect(row.confirmCapable).toBe(true);
  });

  it('CASE 2 — a USD withdrawal is confirmable', () => {
    const row = parseRow(cashRow({ event_type: 'WITHDRAWAL', gross_amount: '200.00' }));
    expect(row.status).toBe('READY');
    expect(row.confirmCapable).toBe(true);
  });

  it('CASE 3 — a USD fee is confirmable', () => {
    const row = parseRow(cashRow({ event_type: 'FEE', gross_amount: '5.00' }));
    expect(row.status).toBe('READY');
    expect(row.confirmCapable).toBe(true);
  });

  it('cash without an amount is invalid', () => {
    const row = parseRow(cashRow({ gross_amount: '' }));
    expect(row.status).toBe('INVALID');
    expect(row.confirmCapable).toBe(false);
  });

  it('an unsupported cash currency fails closed', () => {
    const row = parseRow(cashRow({ currency: 'EUR' }));
    expect(row.status).toBe('INVALID');
    expect(row.issues.map((issue) => issue.code)).toContain('UNSUPPORTED_CURRENCY');
  });

  it('CASE 4 — FX remains unsupported in v1 (no two-sided model yet)', () => {
    const row = parseRow(
      cashRow({ template_version: '1', event_type: 'FX', gross_amount: '5400.00' }),
    );
    expect(row.status).toBe('UNSUPPORTED');
    expect(row.confirmCapable).toBe(false);
    expect(row.issues.map((issue) => issue.code)).toContain('UNSUPPORTED_EVENT');
  });

  it('cash is never an income event', () => {
    const row = parseRow(cashRow({ event_type: 'DEPOSIT', gross_amount: '1000.00' }));
    expect(row.eventType).not.toBe('DIVIDEND');
    expect(row.withholding).toBeNull();
    expect(row.eventType).toBe('DEPOSIT');
  });
});

describe('APP-23G — cash identity and multi-currency', () => {
  const fingerprint = (over: Partial<Parameters<typeof canonicalCashFingerprint>[0]> = {}) =>
    canonicalCashFingerprint({
      portfolioId: 'p1',
      accountId: 'acc-usd',
      type: 'DEPOSIT',
      tradeDate: '2026-10-21',
      amount: '1000.00',
      currency: 'USD',
      ...over,
    });

  it('same cash event is idempotent; different amount or type is not', () => {
    expect(fingerprint()).toBe(fingerprint({ amount: '1000' }));
    expect(fingerprint()).not.toBe(fingerprint({ amount: '200.00' }));
    expect(fingerprint()).not.toBe(fingerprint({ type: 'WITHDRAWAL' }));
    expect(fingerprint()).not.toBe(fingerprint({ accountId: 'acc-other' }));
  });

  it('BRL and USD cash never share identity', () => {
    expect(fingerprint()).not.toBe(fingerprint({ currency: 'BRL' }));
  });

  it('CASE 7 — the same deposit seen in two sources is a POSSIBLE_DUPLICATE', () => {
    const row = {
      institutionCode: 'AVENUE' as const,
      accountId: 'acc-usd',
      assetKey: null,
      eventType: 'DEPOSIT',
      date: '2026-10-21',
      quantity: null,
      unitPrice: null,
      amount: '1000.00',
      currency: 'USD',
    };
    const groups = findCrossSourceDuplicates([
      { ...row, rowNumber: 1, sourceId: 'ATLAS_UNIVERSAL_TEMPLATE' },
      { ...row, rowNumber: 2, sourceId: 'AVENUE_INVESTMENT_STATEMENT' },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.classification).toBe('POSSIBLE_DUPLICATE');
  });

  it('CASE 8 — a FX-like conflict is detected when amounts diverge', () => {
    const row = {
      institutionCode: 'AVENUE' as const,
      accountId: 'acc-usd',
      assetKey: null,
      eventType: 'DEPOSIT',
      date: '2026-10-21',
      quantity: null,
      unitPrice: null,
      amount: '1000.00',
      currency: 'USD',
    };
    const key = crossSourceMatchKey(row);
    expect(key).not.toBe(crossSourceMatchKey({ ...row, amount: '900.00' }));
  });
});
