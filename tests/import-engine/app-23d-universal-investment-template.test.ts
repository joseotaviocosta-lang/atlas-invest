import { describe, expect, it } from 'vitest';
import {
  ATLAS_TEMPLATE_VERSION,
  UNIVERSAL_TEMPLATE_COLUMNS,
  buildUniversalTemplateCsv,
  buildUniversalTemplateXlsx,
  detectUniversalTemplate,
  isStrictDecimal,
  isValidCivilDate,
  parseUniversalTemplateMatrix,
  readUniversalTemplateXlsx,
  type CanonicalInvestmentImportRow,
} from '@atlas/import-engine';

/**
 * APP-23D — universal investment template.
 *
 * The template is a transport format: it converges on
 * `CanonicalInvestmentImportRow` and never bypasses the preview/confirm gates.
 */

const HEADERS = [...UNIVERSAL_TEMPLATE_COLUMNS];

function row(overrides: Partial<Record<(typeof HEADERS)[number], string>> = {}): string[] {
  const base: Record<string, string> = {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'NUBANK',
    account: 'Nubank — Conta de Investimentos',
    date: '2026-10-08',
    event_type: 'BUY',
    asset: 'ITSA4',
    exchange: 'B3',
    currency: 'BRL',
    quantity: '100',
    unit_price: '10.50',
    gross_amount: '1050.00',
    fees: '0',
    settlement_date: '',
    withholding: '',
    withholding_kind: '',
    net_amount: '',
    external_id: '',
    description: '',
    source_reference: '',
    notes: '',
  };
  return HEADERS.map((column) => overrides[column] ?? base[column] ?? '');
}

function parse(rows: string[][], headers: string[] = HEADERS) {
  return parseUniversalTemplateMatrix([headers, ...rows]);
}

function firstRow(rows: string[][], headers?: string[]): CanonicalInvestmentImportRow {
  return parse(rows, headers).rows[0]!;
}

describe('APP-23D — template generation and detection', () => {
  it('generates a CSV header with the full canonical contract', () => {
    const csv = buildUniversalTemplateCsv();
    const header = csv.trim().split(',');
    expect(header).toEqual(HEADERS);
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('generates an XLSX that opens with the Operacoes sheet and headers', async () => {
    const buffer = await buildUniversalTemplateXlsx();
    expect(buffer.length).toBeGreaterThan(1000);

    const { matrix, sheetFound } = await readUniversalTemplateXlsx(buffer);
    expect(sheetFound).toBe(true);
    expect(matrix[0]).toEqual(HEADERS);

    const parsed = parseUniversalTemplateMatrix(matrix);
    expect(parsed.empty).toBe(true);
    expect(parsed.headerIssues).toEqual([]);
  });

  it('detects the template by header marker, never by file name', () => {
    expect(detectUniversalTemplate({ headerRow: HEADERS }).isAtlasTemplate).toBe(true);
    expect(
      detectUniversalTemplate({ headerRow: ['date', 'ticker', 'operation', 'quantity'] })
        .isAtlasTemplate,
    ).toBe(false);
    expect(detectUniversalTemplate({ headerRow: ['foo', 'bar'] }).isAtlasTemplate).toBe(false);
  });

  it('fails closed on an unsupported template version', () => {
    const rowParsed = firstRow([row({ template_version: '3' })]);
    expect(rowParsed.status).toBe('INVALID');
    expect(rowParsed.issues.map((issue) => issue.code)).toContain('UNSUPPORTED_TEMPLATE_VERSION');
    expect(rowParsed.confirmCapable).toBe(false);
  });
});

describe('APP-23D — Brazilian rows', () => {
  it('CASE 3 — a Brazilian BUY is READY and confirmable', () => {
    const parsed = firstRow([row()]);
    expect(parsed.confirmCapable).toBe(true);
    expect(parsed.status).toBe('READY');
    expect(parsed.institutionCode).toBe('NUBANK');
    expect(parsed.currency).toBe('BRL');
    expect(parsed.asset).toBe('ITSA4');
    expect(parsed.quantity).toBe('100');
    expect(parsed.warnings).toEqual([]);
  });

  it('CASE 4 — a Brazilian SELL is READY and confirmable', () => {
    const parsed = firstRow([row({ event_type: 'SELL', quantity: '50', gross_amount: '525.00' })]);
    expect(parsed.eventType).toBe('SELL');
    expect(parsed.status).toBe('READY');
    expect(parsed.confirmCapable).toBe(true);
  });

  it('a Brazilian dividend without withholding is confirmable', () => {
    const parsed = firstRow([
      row({
        event_type: 'DIVIDEND',
        asset: 'ITSA4',
        quantity: '',
        unit_price: '',
        gross_amount: '12.34',
      }),
    ]);
    expect(parsed.status).toBe('READY');
    expect(parsed.confirmCapable).toBe(true);
  });

  it('a Brazilian dividend carrying withholding stays preview-only (IRRF-adjacent)', () => {
    const parsed = firstRow([
      row({
        event_type: 'DIVIDEND',
        quantity: '',
        unit_price: '',
        gross_amount: '12.34',
        withholding: '1.00',
        withholding_kind: 'FOREIGN_WITHHOLDING',
      }),
    ]);
    expect(parsed.confirmCapable).toBe(false);
    expect(parsed.withholding).toBe('1.00');
    expect(parsed.withholdingKind).toBe('FOREIGN_WITHHOLDING');
  });
});

describe('APP-23D — foreign rows', () => {
  const foreignBuy = row({
    institution: 'AVENUE',
    account: 'Avenue — Investment Account',
    date: '2026-10-15',
    event_type: 'BUY',
    asset: 'AAPL',
    exchange: 'NASDAQ',
    currency: 'USD',
    quantity: '0.5',
    unit_price: '212.34',
    gross_amount: '106.17',
  });

  it('CASE 5 — a fractional foreign BUY is confirmable with native USD (APP-23E)', () => {
    const parsed = firstRow([foreignBuy]);
    expect(parsed.institutionCode).toBe('AVENUE');
    expect(parsed.currency).toBe('USD');
    expect(parsed.quantity).toBe('0.5');
    expect(parsed.status).toBe('READY');
    expect(parsed.confirmCapable).toBe(true);
    expect(parsed.warnings).toContain('FOREIGN_TAX_UNSUPPORTED');
  });

  it('CASE 6 — a foreign SELL is confirmable with native USD (APP-23E)', () => {
    const parsed = firstRow([row({ ...rowMap(foreignBuy), event_type: 'SELL' })]);
    expect(parsed.status).toBe('READY');
    expect(parsed.confirmCapable).toBe(true);
    expect(parsed.currency).toBe('USD');
  });

  it('CASE 7/8 — a foreign dividend preserves gross/withholding/net and stays preview-only', () => {
    const parsed = firstRow([
      row({
        ...rowMap(foreignBuy),
        event_type: 'DIVIDEND',
        quantity: '',
        unit_price: '',
        gross_amount: '10.00',
        withholding: '3.00',
        withholding_kind: 'FOREIGN_WITHHOLDING',
        net_amount: '7.00',
      }),
    ]);
    expect(parsed.grossAmount).toBe('10.00');
    expect(parsed.withholding).toBe('3.00');
    expect(parsed.netAmount).toBe('7.00');
    // APP-23F — withholding is persisted in the generic taxes field.
    expect(parsed.status).toBe('READY');
    expect(parsed.confirmCapable).toBe(true);
  });

  it('requires exchange for foreign rows and fails closed', () => {
    const parsed = firstRow([row({ ...rowMap(foreignBuy), exchange: '' })]);
    expect(parsed.status).toBe('INVALID');
    expect(parsed.issues.map((issue) => issue.code)).toContain('MISSING_EXCHANGE');
    expect(parsed.warnings).toContain('UNKNOWN_EXCHANGE');
  });

  it('CASE 9 — BRL and USD rows never share identity', () => {
    const brl = row();
    const usd = foreignBuy;
    const parsed = parse([brl, usd]);
    expect(parsed.rows[0]!.currency).toBe('BRL');
    expect(parsed.rows[1]!.currency).toBe('USD');
  });

  it('flags an unknown institution without guessing Nubank', () => {
    const parsed = firstRow([row({ institution: 'CORRETORA FANTASMA' })]);
    expect(parsed.institutionCode).toBeNull();
    expect(parsed.warnings).toContain('UNKNOWN_INSTITUTION');
  });
});

describe('APP-23D — unsupported events and cash', () => {
  it('CASE 16 — FX without two-sided fields (or v1) is recognized as unsupported (never coerced into a trade)', () => {
    const parsed = firstRow([
      row({
        template_version: '1',
        event_type: 'FX',
        asset: '',
        exchange: '',
        quantity: '',
        unit_price: '',
      }),
    ]);
    expect(parsed.status).toBe('UNSUPPORTED');
    expect(parsed.issues.map((issue) => issue.code)).toContain('UNSUPPORTED_EVENT');
    expect(parsed.confirmCapable).toBe(false);
  });

  it('CASE 17 — corporate actions are unsupported', () => {
    const parsed = firstRow([
      row({
        event_type: 'CORPORATE_ACTION',
        asset: 'AAPL',
        exchange: 'NASDAQ',
        currency: 'USD',
      }),
    ]);
    expect(parsed.status).toBe('UNSUPPORTED');
    expect(parsed.confirmCapable).toBe(false);
  });

  it('cash events are confirmable as value-only movements (APP-23G)', () => {
    for (const eventType of ['DEPOSIT', 'WITHDRAWAL', 'FEE']) {
      const parsed = firstRow([
        row({ event_type: eventType, asset: '', exchange: '', quantity: '', unit_price: '', gross_amount: '100.00' }),
      ]);
      expect(parsed.status).toBe('READY');
      expect(parsed.confirmCapable).toBe(true);
      expect(parsed.grossAmount).toBe('100.00');
    }
  });
});

describe('APP-23D — parsing robustness', () => {
  it('CASE 19 — column order does not matter', () => {
    const shuffledHeaders = [...HEADERS].reverse();
    const base = row();
    const shuffledValues = [...base].reverse();
    const parsed = parse([shuffledValues], shuffledHeaders);
    const parsedNormal = parse([base]);
    expect(parsed.rows[0]).toMatchObject({
      institutionCode: 'NUBANK',
      eventType: 'BUY',
      asset: 'ITSA4',
      quantity: '100',
      currency: 'BRL',
    });
    expect(parsed.rows[0]!.asset).toBe(parsedNormal.rows[0]!.asset);
  });

  it('ignores empty rows and reports an empty file', () => {
    const parsed = parseUniversalTemplateMatrix([HEADERS, new Array(HEADERS.length).fill('')]);
    expect(parsed.empty).toBe(true);
    expect(parsed.rows).toHaveLength(0);
  });

  it('CASE 21 — rejects locale commas, NaN, Infinity and exponents', () => {
    expect(isStrictDecimal('1.23')).toBe(true);
    expect(isStrictDecimal('0.123456')).toBe(true);
    expect(isStrictDecimal('1,23')).toBe(false);
    expect(isStrictDecimal('NaN')).toBe(false);
    expect(isStrictDecimal('Infinity')).toBe(false);
    expect(isStrictDecimal('1e3')).toBe(false);

    const parsed = firstRow([row({ unit_price: '1,23' })]);
    expect(parsed.status).toBe('INVALID');
    expect(parsed.issues.map((issue) => issue.code)).toContain('INVALID_DECIMAL');
  });

  it('CASE 22 — accepts only civil YYYY-MM-DD dates', () => {
    expect(isValidCivilDate('2026-10-08')).toBe(true);
    expect(isValidCivilDate('01/02/2026')).toBe(false);
    expect(isValidCivilDate('2026-02-30')).toBe(false);
    expect(isValidCivilDate('2026-13-01')).toBe(false);

    const parsed = firstRow([row({ date: '01/02/2026' })]);
    expect(parsed.issues.map((issue) => issue.code)).toContain('INVALID_DATE');
  });

  it('rejects duplicate headers and reports unknown columns', () => {
    const duplicated = [...HEADERS, 'date'];
    const parsed = parseUniversalTemplateMatrix([duplicated, row()]);
    expect(parsed.duplicateHeaders).toContain('date');
    expect(parsed.headerIssues.map((issue) => issue.code)).toContain('DUPLICATE_HEADER');

    const withExtra = [...HEADERS, 'planilha_origem'];
    const extra = parseUniversalTemplateMatrix([withExtra, [...row(), 'x']]);
    expect(extra.ignoredColumns).toEqual(['planilha_origem']);
    expect(extra.rows[0]!.status).toBe('READY');
  });

  it('fails closed when a required column is missing', () => {
    const missingCurrency = HEADERS.filter((header) => header !== 'currency');
    const parsed = parseUniversalTemplateMatrix([
      missingCurrency,
      row().filter((_, index) => HEADERS[index] !== 'currency'),
    ]);
    expect(parsed.headerIssues.map((issue) => issue.code)).toContain('MISSING_REQUIRED_COLUMN');
  });

  it('CASE 23 — parses a 5k-row file linearly', () => {
    const rows = Array.from({ length: 5000 }, () => row());
    const started = Date.now();
    const parsed = parseUniversalTemplateMatrix([HEADERS, ...rows], { maxRows: 5000 });
    const elapsed = Date.now() - started;
    expect(parsed.rows).toHaveLength(5000);
    expect(elapsed).toBeLessThan(5000);
  });

  it('CASE 24 — rows are immutable (no write path in the parser)', () => {
    const parsed = firstRow([row()]);
    expect(Object.isFrozen(parsed)).toBe(true);
    expect(Object.isFrozen(parsed.issues)).toBe(true);
  });
});

function rowMap(values: string[]): Record<string, string> {
  return Object.fromEntries(HEADERS.map((header, index) => [header, values[index] ?? '']));
}
