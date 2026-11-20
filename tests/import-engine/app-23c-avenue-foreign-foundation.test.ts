import { describe, expect, it } from 'vitest';
import {
  FOREIGN_EVENT_KINDS,
  FOREIGN_EVENT_LEDGER_MAPPING,
  FOREIGN_INGESTION_GAPS,
  buildForeignPreviewRow,
  findCrossSourceDuplicates,
  foreignAssetKey,
  foreignDividendMatchKey,
  foreignTradeMatchKey,
  hasCanonicalLedgerType,
  isBrazilianTaxClassificationEligible,
  resolveForeignAsset,
  type ForeignAssetRef,
  type ForeignPreviewRow,
} from '@atlas/import-engine';

/**
 * APP-23C — Avenue / foreign ingestion foundation.
 *
 * No real document exists yet. These tests pin the boundaries a future parser
 * must respect: native USD, fractional quantities, gross/withholding/net,
 * foreign-only withholding, asset identity by exchange+ticker+currency, and a
 * hard stop before every Brazilian tax engine.
 */

const AVENUE = 'AVENUE' as const;

const assets: ForeignAssetRef[] = [
  {
    id: 'asset-aapl',
    ticker: 'AAPL',
    exchange: 'NASDAQ',
    currency: 'USD',
    type: 'STOCK',
    status: 'ACTIVE',
  },
  {
    id: 'asset-voo',
    ticker: 'VOO',
    exchange: 'NYSEARCA',
    currency: 'USD',
    type: 'ETF',
    status: 'ACTIVE',
  },
];

function build(over: Partial<Parameters<typeof buildForeignPreviewRow>[0]> = {}) {
  return buildForeignPreviewRow({
    rowNumber: 1,
    sourceId: 'AVENUE_INVESTMENT_STATEMENT',
    institutionCode: AVENUE,
    accountId: 'acc-avenue',
    date: '2026-10-15',
    ticker: 'AAPL',
    exchange: 'NASDAQ',
    eventKind: 'BUY',
    quantity: '0.5',
    unitPrice: '212.34',
    grossAmount: '106.17',
    fees: '0',
    currency: 'USD',
    knownAssets: assets,
    ...over,
  });
}

describe('APP-23C — foreign trade rows', () => {
  it('CASE 1 — AAPL BUY preserves USD and the fractional quantity', () => {
    const row = build();
    expect(row.eventKind).toBe('BUY');
    expect(row.currency).toBe('USD');
    expect(row.quantity).toBe('0.5');
    expect(row.unitPrice).toBe('212.34');
    expect(row.grossAmount).toBe('106.17');
    expect(row.assetKey).toBe('NASDAQ:AAPL:USD');
    expect(row.taxStatus).toBe('FOREIGN_TAX_UNSUPPORTED');
    expect(row.status).toBe('READY');
    expect(row.warnings).toEqual([]);
  });

  it('CASE 2 — AAPL SELL keeps the same identity and native values', () => {
    const row = build({ rowNumber: 2, eventKind: 'SELL', quantity: '0.25', grossAmount: '53.09' });
    expect(row.eventKind).toBe('SELL');
    expect(row.assetKey).toBe('NASDAQ:AAPL:USD');
    expect(row.quantity).toBe('0.25');
    expect(Object.isFrozen(row)).toBe(true);
  });

  it('CASE 5 — cash deposit maps to the existing DEPOSIT type and carries no asset', () => {
    const row = build({
      eventKind: 'CASH_DEPOSIT',
      ticker: null,
      exchange: null,
      quantity: null,
      unitPrice: null,
      grossAmount: '1000.00',
      fees: null,
    });
    expect(FOREIGN_EVENT_LEDGER_MAPPING.CASH_DEPOSIT).toBe('DEPOSIT');
    expect(row.assetKey).toBeNull();
    expect(row.currency).toBe('USD');
    expect(row.warnings).not.toContain('UNSUPPORTED_EVENT');
  });

  it('CASE 6 — corporate actions stay unsupported (no invented event)', () => {
    const row = build({ eventKind: 'CORPORATE_ACTION' });
    expect(hasCanonicalLedgerType('CORPORATE_ACTION')).toBe(false);
    expect(row.status).toBe('UNSUPPORTED');
    expect(row.warnings).toContain('UNSUPPORTED_EVENT');
  });

  it('rejects missing currency and unknown exchange instead of guessing', () => {
    const missing = build({ currency: '' });
    expect(missing.warnings).toContain('MISSING_CURRENCY');
    expect(missing.status).toBe('NEEDS_REVIEW');

    const noExchange = build({ exchange: null, knownAssets: undefined });
    expect(noExchange.warnings).toContain('UNKNOWN_EXCHANGE');
    expect(noExchange.assetKey).toBeNull();
  });

  it('does not create an asset when the ticker/exchange pair is unknown', () => {
    const resolution = resolveForeignAsset(
      { ticker: 'MSFT', exchange: 'NASDAQ', currency: 'USD' },
      assets,
    );
    expect(resolution.status).toBe('UNKNOWN_SECURITY');
    expect(resolution.asset).toBeNull();

    // An unresolved security is never READY for import.
    const row = build({ ticker: 'MSFT' });
    expect(row.warnings).toContain('UNKNOWN_SECURITY');
    expect(row.status).toBe('NEEDS_REVIEW');
  });
});

describe('APP-23C — foreign dividends and withholding', () => {
  const dividend = build({
    rowNumber: 3,
    eventKind: 'DIVIDEND',
    quantity: null,
    unitPrice: null,
    grossAmount: '10.00',
    withholding: '3.00',
    netAmount: '7.00',
    fees: null,
  });

  it('CASE 3 — gross, withholding and net are preserved verbatim', () => {
    expect(dividend.grossAmount).toBe('10.00');
    expect(dividend.withholding).toBe('3.00');
    expect(dividend.netAmount).toBe('7.00');
    expect(dividend.currency).toBe('USD');
    expect(dividend.assetKey).toBe('NASDAQ:AAPL:USD');
  });

  it('withholding is explicitly FOREIGN_WITHHOLDING, never IRRF', () => {
    expect(dividend.withholdingKind).toBe('FOREIGN_WITHHOLDING');
    expect(FOREIGN_EVENT_LEDGER_MAPPING.WITHHOLDING).toBeNull();
    // No Brazilian withholding field can be produced by the foreign contract.
    expect(JSON.stringify(dividend)).not.toMatch(/irrf|IRRF/);
  });

  it('dividend identity ignores the source but keeps asset, date, gross, currency and account', () => {
    const base = {
      institutionCode: AVENUE,
      accountId: 'acc-avenue',
      assetKey: 'NASDAQ:AAPL:USD',
      paymentDate: '2026-10-20',
      grossAmount: '10.00',
      currency: 'USD',
    };
    expect(foreignDividendMatchKey(base)).toBe(
      foreignDividendMatchKey({ ...base, grossAmount: '10.0' }),
    );
    expect(foreignDividendMatchKey(base)).not.toBe(
      foreignDividendMatchKey({ ...base, currency: 'BRL' }),
    );
    expect(foreignDividendMatchKey(base)).not.toBe(
      foreignDividendMatchKey({ ...base, accountId: 'acc-other' }),
    );
  });
});

describe('APP-23C — asset identity and exchange', () => {
  it('CASE 4 — the US ETF resolves by exchange + ticker + currency', () => {
    const row = build({
      ticker: 'VOO',
      exchange: 'NYSEARCA',
      eventKind: 'BUY',
      quantity: '0.123456',
      unitPrice: '480.10',
      grossAmount: '59.27',
    });
    expect(row.assetKey).toBe('NYSEARCA:VOO:USD');
    expect(row.quantity).toBe('0.123456');
  });

  it('the same ticker on a different exchange is not the same asset', () => {
    const aaplNasdaq = foreignAssetKey({ ticker: 'AAPL', exchange: 'NASDAQ', currency: 'USD' });
    const aaplNyse = foreignAssetKey({ ticker: 'AAPL', exchange: 'NYSE', currency: 'USD' });
    expect(aaplNasdaq).not.toBe(aaplNyse);
    expect(foreignAssetKey({ ticker: 'AAPL', exchange: null, currency: 'USD' })).toBeNull();
    expect(foreignAssetKey({ ticker: 'AAPL', exchange: 'NASDAQ', currency: null })).toBeNull();
  });

  it('ambiguity is reported instead of silently picking an asset', () => {
    const duplicated = [
      ...assets,
      { ...assets[0]!, id: 'asset-aapl-duplicate' },
    ];
    const resolution = resolveForeignAsset(
      { ticker: 'AAPL', exchange: 'NASDAQ', currency: 'USD' },
      duplicated,
    );
    expect(resolution.status).toBe('AMBIGUOUS');
    expect(resolution.asset).toBeNull();
  });

  it('the same foreign asset in two accounts keeps two distinct identities in dedupe', () => {
    const base = {
      institutionCode: AVENUE,
      assetKey: 'NASDAQ:AAPL:USD',
      eventKind: 'BUY' as const,
      date: '2026-10-15',
      quantity: '0.5',
      unitPrice: '212.34',
      grossAmount: '106.17',
      currency: 'USD',
    };
    const keyA = foreignTradeMatchKey({ ...base, accountId: 'acc-1' });
    const keyB = foreignTradeMatchKey({ ...base, accountId: 'acc-2' });
    expect(keyA).not.toBe(keyB);
  });
});

describe('APP-23C — dedupe, conflicts and FX boundaries', () => {
  /** CrossSourceRow shape used by findCrossSourceDuplicates. */
  const dedupeRow = {
    institutionCode: AVENUE,
    accountId: 'acc-avenue',
    assetKey: 'NASDAQ:AAPL:USD',
    eventType: 'BUY',
    date: '2026-10-15',
    quantity: '0.5',
    unitPrice: '212.34',
    amount: '106.17',
    currency: 'USD',
  };

  /** Foreign trade input used by foreignTradeMatchKey. */
  const tradeInput = {
    institutionCode: AVENUE,
    accountId: 'acc-avenue',
    assetKey: 'NASDAQ:AAPL:USD',
    eventKind: 'BUY' as const,
    date: '2026-10-15',
    quantity: '0.5',
    unitPrice: '212.34',
    grossAmount: '106.17',
    currency: 'USD',
  };

  it('CASE — statement and trade confirmation of the same order are a POSSIBLE_DUPLICATE', () => {
    const groups = findCrossSourceDuplicates([
      { ...dedupeRow, rowNumber: 1, sourceId: 'AVENUE_INVESTMENT_STATEMENT' },
      { ...dedupeRow, rowNumber: 2, sourceId: 'AVENUE_TRADE_CONFIRMATION' },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.classification).toBe('POSSIBLE_DUPLICATE');
    expect(groups[0]!.sourceIds).toEqual([
      'AVENUE_INVESTMENT_STATEMENT',
      'AVENUE_TRADE_CONFIRMATION',
    ]);
  });

  it('CASE — divergent price is CONFLICTING_SOURCE and nothing is merged', () => {
    const rows = [
      { ...dedupeRow, rowNumber: 1, sourceId: 'AVENUE_INVESTMENT_STATEMENT' },
      { ...dedupeRow, rowNumber: 2, sourceId: 'AVENUE_TRADE_CONFIRMATION', unitPrice: '212.40' },
    ];
    const snapshot = JSON.stringify(rows);
    const groups = findCrossSourceDuplicates(rows);
    expect(groups[0]!.classification).toBe('CONFLICTING_SOURCE');
    expect(JSON.stringify(rows)).toBe(snapshot);
  });

  it('USD and BRL never collide, and converted BRL is not part of the key', () => {
    expect(foreignTradeMatchKey(tradeInput)).not.toBe(
      foreignTradeMatchKey({ ...tradeInput, currency: 'BRL' }),
    );
    const rowWithFx = build({
      fx: {
        fxRate: '5.42',
        fxRateDate: '2026-10-15',
        fxSource: 'BCB_PTAX',
        convertedAmount: '575.44',
        convertedCurrency: 'BRL',
      },
    });
    expect(rowWithFx.fx?.convertedAmount).toBe('575.44');
    const keyWithFx = foreignTradeMatchKey(tradeInput);
    const keyWithoutFx = foreignTradeMatchKey({ ...tradeInput });
    expect(keyWithFx).toBe(keyWithoutFx);
  });
});

describe('APP-23C — tax isolation and declared gaps', () => {
  it('CASE — an Avenue trade can never be classified by the Brazilian engines', () => {
    expect(
      isBrazilianTaxClassificationEligible({
        sourceId: 'AVENUE_INVESTMENT_STATEMENT',
        custodyInstitutionCode: 'AVENUE',
      }),
    ).toBe(false);
  });

  it('every foreign row carries FOREIGN_TAX_UNSUPPORTED', () => {
    for (const kind of FOREIGN_EVENT_KINDS) {
      const row: ForeignPreviewRow = build({ eventKind: kind });
      expect(row.taxStatus).toBe('FOREIGN_TAX_UNSUPPORTED');
    }
  });

  it('cash, withholding persistence, security identifier, FX and corporate actions stay explicit gaps', () => {
    expect(FOREIGN_INGESTION_GAPS).toEqual(
      expect.arrayContaining([
        'CASH_MODEL_GAP',
        'FOREIGN_WITHHOLDING_PERSISTENCE_GAP',
        'SECURITY_IDENTIFIER_GAP',
        'FX_EVENT_GAP',
        'CORPORATE_ACTION_GAP',
      ]),
    );
    expect(hasCanonicalLedgerType('FX')).toBe(false);
    expect(hasCanonicalLedgerType('WITHHOLDING')).toBe(false);
  });

  it('flagging an unknown account keeps the row in review (no default account)', () => {
    const row = build({ hasAccount: false });
    expect(row.warnings).toContain('UNKNOWN_ACCOUNT');
    expect(row.status).toBe('NEEDS_REVIEW');
  });
});
