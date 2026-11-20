import { describe, expect, it } from 'vitest';
import {
  ATLAS_TEMPLATE_VERSION,
  UNIVERSAL_TEMPLATE_COLUMNS,
  findForeignDividendDuplicates,
  foreignDividendMatchKey,
  parseUniversalTemplateMatrix,
  type CanonicalInvestmentImportRow,
} from '@atlas/import-engine';

/**
 * APP-23F — foreign income & withholding persistence.
 *
 * The document's gross, withholding and net are preserved exactly. Withholding
 * is explicit (FOREIGN_WITHHOLDING), never IRRF, and an inconsistent document is
 * routed to review instead of being silently rewritten.
 */

const HEADERS = [...UNIVERSAL_TEMPLATE_COLUMNS];

function dividend(over: Partial<Record<(typeof HEADERS)[number], string>> = {}): string[] {
  const base: Record<string, string> = {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue - Investment Account',
    date: '2026-10-20',
    event_type: 'DIVIDEND',
    asset: 'AAPL',
    asset_type: 'STOCK',
    exchange: 'NASDAQ',
    currency: 'USD',
    quantity: '',
    unit_price: '',
    gross_amount: '10.00',
    fees: '',
    settlement_date: '',
    withholding: '3.00',
    withholding_kind: 'FOREIGN_WITHHOLDING',
    net_amount: '7.00',
    external_id: '',
    description: '',
    source_reference: '',
    notes: '',
  };
  return HEADERS.map((column) => over[column] ?? base[column] ?? '');
}

function parseRow(row: string[]): CanonicalInvestmentImportRow {
  return parseUniversalTemplateMatrix([HEADERS, row]).rows[0]!;
}

describe('APP-23F — foreign dividend gross/withholding/net', () => {
  it('CASE 1 — preserves gross 10, withholding 3 and net 7 in USD', () => {
    const row = parseRow(dividend());
    expect(row.grossAmount).toBe('10.00');
    expect(row.withholding).toBe('3.00');
    expect(row.withholdingKind).toBe('FOREIGN_WITHHOLDING');
    expect(row.netAmount).toBe('7.00');
    expect(row.currency).toBe('USD');
    expect(row.status).toBe('READY');
    expect(row.confirmCapable).toBe(true);
  });

  it('CASE 2 — a known zero withholding is preserved and confirmable', () => {
    const row = parseRow(dividend({ withholding: '0', net_amount: '10.00' }));
    expect(row.withholding).toBe('0');
    expect(row.status).toBe('READY');
    expect(row.confirmCapable).toBe(true);
  });

  it('CASE 3 — a missing withholding is null, never coerced to zero', () => {
    const row = parseRow(dividend({ withholding: '', withholding_kind: '', net_amount: '' }));
    expect(row.withholding).toBeNull();
    expect(row.status).toBe('READY');
    expect(row.confirmCapable).toBe(true);
  });

  it('CASE 4 — a net differing from gross without withholding is review-only', () => {
    const row = parseRow(dividend({ withholding: '', withholding_kind: '', net_amount: '7.00' }));
    expect(row.status).toBe('NEEDS_REVIEW');
    expect(row.confirmCapable).toBe(false);
    expect(row.issues.map((issue) => issue.code)).toContain('UNEXPLAINED_NET_DIFFERENCE');
  });

  it('CASE 5 — negative withholding is rejected', () => {
    const row = parseRow(dividend({ withholding: '-1.00', net_amount: '11.00' }));
    expect(row.status).toBe('INVALID');
    expect(row.issues.map((issue) => issue.code)).toContain('INVALID_WITHHOLDING');
    expect(row.confirmCapable).toBe(false);
  });

  it('CASE 6 — withholding greater than gross is rejected', () => {
    const row = parseRow(dividend({ withholding: '11.00', net_amount: '-1.00' }));
    expect(row.status).toBe('INVALID');
    expect(row.issues.map((issue) => issue.code)).toContain('WITHHOLDING_EXCEEDS_GROSS');
  });

  it('CASE 7 — gross minus withholding different from net is review-only', () => {
    const row = parseRow(dividend({ net_amount: '6.00' }));
    expect(row.status).toBe('NEEDS_REVIEW');
    expect(row.confirmCapable).toBe(false);
    expect(row.issues.map((issue) => issue.code)).toContain('NET_MISMATCH');
  });

  it('CASE 7b — withholding requires the explicit FOREIGN_WITHHOLDING kind', () => {
    const row = parseRow(dividend({ withholding_kind: '' }));
    expect(row.status).toBe('INVALID');
    expect(row.issues.map((issue) => issue.code)).toContain('MISSING_WITHHOLDING_KIND');
  });

  it('CASE 8 — fractional cents are preserved exactly', () => {
    const row = parseRow(
      dividend({
        gross_amount: '10.123456',
        withholding: '3.000001',
        net_amount: '7.123455',
      }),
    );
    expect(row.grossAmount).toBe('10.123456');
    expect(row.withholding).toBe('3.000001');
    expect(row.netAmount).toBe('7.123455');
    expect(row.status).toBe('READY');
  });

  it('CASE 8b — exact decimal consistency must be exact, not approximate', () => {
    const row = parseRow(
      dividend({ gross_amount: '10.00', withholding: '3.00', net_amount: '7.000000000000000001' }),
    );
    expect(row.status).toBe('NEEDS_REVIEW');
  });
});

describe('APP-23F — dividend identity and multi-currency', () => {
  it('CASE 9 — USD and BRL dividends with the same numbers never collide', () => {
    const base = {
      institutionCode: 'AVENUE' as const,
      accountId: 'acc-1',
      assetKey: 'NASDAQ:AAPL:USD',
      paymentDate: '2026-10-20',
      grossAmount: '10.00',
    };
    expect(foreignDividendMatchKey({ ...base, currency: 'USD' })).not.toBe(
      foreignDividendMatchKey({ ...base, currency: 'BRL' }),
    );
  });

  it('CASE 10 — the same dividend reported by two sources is a POSSIBLE_DUPLICATE', () => {
    const row = {
      institutionCode: 'AVENUE' as const,
      accountId: 'acc-1',
      assetKey: 'NASDAQ:AAPL:USD',
      paymentDate: '2026-10-20',
      grossAmount: '10.00',
      withholding: '3.00',
      currency: 'USD',
    };
    const groups = findForeignDividendDuplicates([
      { ...row, rowNumber: 1, sourceId: 'ATLAS_UNIVERSAL_TEMPLATE' },
      { ...row, rowNumber: 2, sourceId: 'AVENUE_INCOME_REPORT' },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.classification).toBe('POSSIBLE_DUPLICATE');
    expect(groups[0]!.sourceIds).toEqual(['ATLAS_UNIVERSAL_TEMPLATE', 'AVENUE_INCOME_REPORT']);
  });

  it("CASE 10b — divergent withholding between sources is a CONFLICTING_SOURCE", () => {
    const row = {
      institutionCode: 'AVENUE' as const,
      accountId: 'acc-1',
      assetKey: 'NASDAQ:AAPL:USD',
      paymentDate: '2026-10-20',
      grossAmount: '10.00',
      currency: 'USD',
    };
    const groups = findForeignDividendDuplicates([
      { ...row, rowNumber: 1, sourceId: 'ATLAS_UNIVERSAL_TEMPLATE', withholding: '3.00' },
      { ...row, rowNumber: 2, sourceId: 'AVENUE_INCOME_REPORT', withholding: '2.50' },
    ]);
    expect(groups[0]!.classification).toBe('CONFLICTING_SOURCE');
  });

  it('the same source never produces a cross-source group', () => {
    const row = {
      institutionCode: 'AVENUE' as const,
      accountId: 'acc-1',
      assetKey: 'NASDAQ:AAPL:USD',
      paymentDate: '2026-10-20',
      grossAmount: '10.00',
      withholding: '3.00',
      currency: 'USD',
    };
    expect(
      findForeignDividendDuplicates([
        { ...row, rowNumber: 1, sourceId: 'ATLAS_UNIVERSAL_TEMPLATE' },
        { ...row, rowNumber: 2, sourceId: 'ATLAS_UNIVERSAL_TEMPLATE' },
      ]),
    ).toHaveLength(0);
  });
});
