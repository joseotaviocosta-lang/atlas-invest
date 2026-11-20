import { describe, expect, it } from 'vitest';
import {
  ATLAS_TEMPLATE_VERSION,
  SUPPORTED_TEMPLATE_VERSIONS,
  UNIVERSAL_TEMPLATE_COLUMNS,
  buildUniversalTemplateCsv,
  buildUniversalTemplateXlsx,
  crossSourceMatchKey,
  findCrossSourceDuplicates,
  parseUniversalTemplateMatrix,
  readUniversalTemplateXlsx,
} from '@atlas/import-engine';

/**
 * APP-23G-R1 — two-sided FX template (v2) and backward-compatible v1.
 */

const HEADERS = [...UNIVERSAL_TEMPLATE_COLUMNS];

function row(over: Partial<Record<(typeof HEADERS)[number], string>> = {}): string[] {
  const base: Record<string, string> = {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue - Investment Account',
    date: '2026-10-21',
    event_type: 'FX',
    asset: '',
    asset_type: '',
    exchange: '',
    currency: '',
    quantity: '',
    unit_price: '',
    gross_amount: '',
    fees: '',
    from_currency: 'BRL',
    from_amount: '5400.00',
    to_currency: 'USD',
    to_amount: '1000.00',
    fx_rate: '5.40',
    fee_currency: '',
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

function parseRow(values: string[]) {
  return parseUniversalTemplateMatrix([HEADERS, values]).rows[0]!;
}

describe('APP-23G-R1 — FX template v2', () => {
  it('exposes v2 as the current version while accepting v1', () => {
    expect(ATLAS_TEMPLATE_VERSION).toBe('2');
    expect(SUPPORTED_TEMPLATE_VERSIONS).toEqual(['1', '2']);
  });

  it('CASE 1 — BRL 5400 → USD 1000 is a valid two-sided event', () => {
    const parsed = parseRow(row());
    expect(parsed.eventType).toBe('FX');
    expect(parsed.status).toBe('READY');
    expect(parsed.confirmCapable).toBe(true);
    expect(parsed.fromCurrency).toBe('BRL');
    expect(parsed.fromAmount).toBe('5400.00');
    expect(parsed.toCurrency).toBe('USD');
    expect(parsed.toAmount).toBe('1000.00');
    expect(parsed.fxRate).toBe('5.40');
  });

  it('CASE 2 — USD 1000 → BRL 5500 is valid', () => {
    const parsed = parseRow(
      row({ from_currency: 'USD', from_amount: '1000.00', to_currency: 'BRL', to_amount: '5500.00' }),
    );
    expect(parsed.status).toBe('READY');
  });

  it('CASE 3/4 — fee with its own currency is preserved', () => {
    const brlFee = parseRow(row({ fees: '20.00', fee_currency: 'BRL' }));
    expect(brlFee.fees).toBe('20.00');
    expect(brlFee.feeCurrency).toBe('BRL');
    expect(brlFee.status).toBe('READY');

    const usdFee = parseRow(
      row({ from_currency: 'USD', from_amount: '1000', to_currency: 'BRL', to_amount: '5500', fees: '5.00', fee_currency: 'USD' }),
    );
    expect(usdFee.feeCurrency).toBe('USD');
    expect(usdFee.status).toBe('READY');
  });

  it('CASE 5 — fractional rate is preserved exactly', () => {
    const parsed = parseRow(row({ fx_rate: '5.403333333333333333' }));
    expect(parsed.fxRate).toBe('5.403333333333333333');
    expect(parsed.status).toBe('READY');
  });

  it('CASE 6 — rate is optional and not invented', () => {
    const parsed = parseRow(row({ fx_rate: '' }));
    expect(parsed.fxRate).toBeNull();
    expect(parsed.status).toBe('READY');
  });

  it('CASE 7 — same currency on both sides is invalid', () => {
    const parsed = parseRow(row({ to_currency: 'BRL' }));
    expect(parsed.status).toBe('INVALID');
    expect(parsed.issues.map((issue) => issue.code)).toContain('SAME_CURRENCY_FX');
  });

  it('CASE 8 — missing destination amount is invalid', () => {
    const parsed = parseRow(row({ to_amount: '' }));
    expect(parsed.status).toBe('INVALID');
    expect(parsed.issues.map((issue) => issue.code)).toContain('MISSING_TO_AMOUNT');
  });

  it('CASE 9 — zero/negative amounts are invalid', () => {
    expect(parseRow(row({ from_amount: '0' })).status).toBe('INVALID');
    expect(parseRow(row({ to_amount: '-1' })).status).toBe('INVALID');
    expect(parseRow(row({ fx_rate: '0' })).status).toBe('INVALID');
  });

  it('CASE 10 — fee without currency (and currency without fee) is invalid', () => {
    const noCurrency = parseRow(row({ fees: '20.00', fee_currency: '' }));
    expect(noCurrency.issues.map((issue) => issue.code)).toContain('MISSING_FEE_CURRENCY');

    const noAmount = parseRow(row({ fees: '', fee_currency: 'BRL' }));
    expect(noAmount.issues.map((issue) => issue.code)).toContain('MISSING_FEE_AMOUNT');
  });

  it('CASE 8b — unsupported currency on either side is rejected', () => {
    const parsed = parseRow(row({ to_currency: 'EUR' }));
    expect(parsed.status).toBe('INVALID');
    expect(parsed.issues.map((issue) => issue.code)).toContain('UNSUPPORTED_CURRENCY');
  });

  it('CASE 19 — a v1 file remains importable (BUY)', () => {
    const parsed = parseRow(
      row({
        template_version: '1',
        event_type: 'BUY',
        asset: 'ITSA4',
        asset_type: 'STOCK',
        exchange: 'B3',
        currency: 'BRL',
        quantity: '100',
        unit_price: '10.50',
        gross_amount: '1050.00',
        from_currency: '',
        from_amount: '',
        to_currency: '',
        to_amount: '',
        fx_rate: '',
      }),
    );
    expect(parsed.status).toBe('READY');
    expect(parsed.confirmCapable).toBe(true);
  });

  it('CASE 20 — generated XLSX/CSV carry the v2 columns', async () => {
    const csvHeader = buildUniversalTemplateCsv().split('\r\n')[0]!.split(',');
    expect(csvHeader).toContain('from_currency');
    expect(csvHeader).toContain('to_amount');

    const { matrix } = await readUniversalTemplateXlsx(await buildUniversalTemplateXlsx());
    expect(matrix[0]).toContain('fx_rate');
    expect(matrix[0]).toContain('fee_currency');
    expect(parseUniversalTemplateMatrix(matrix).empty).toBe(true);
  });
});

describe('APP-23G-R1 — FX identity', () => {
  it('CASE 16/17/18 — same FX from two sources matches; different toAmount conflicts', () => {
    const base = {
      institutionCode: 'AVENUE' as const,
      accountId: 'acc-usd',
      assetKey: null,
      eventType: 'FX',
      date: '2026-10-21',
      quantity: null,
      unitPrice: null,
      amount: '5400.00',
      currency: 'BRL',
    };
    const key = crossSourceMatchKey(base);
    expect(key).not.toBe(crossSourceMatchKey({ ...base, amount: '5500.00' }));

    const groups = findCrossSourceDuplicates([
      { ...base, rowNumber: 1, sourceId: 'ATLAS_UNIVERSAL_TEMPLATE' },
      { ...base, rowNumber: 2, sourceId: 'AVENUE_INVESTMENT_STATEMENT' },
    ]);
    expect(groups[0]!.classification).toBe('POSSIBLE_DUPLICATE');
  });
});
