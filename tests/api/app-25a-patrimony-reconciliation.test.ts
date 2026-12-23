import { describe, expect, it } from 'vitest';
import {
  buildPatrimonyReconciliation,
  classifyPatrimonyRow,
  isDomesticBaseCurrency,
  AtlasPatrimonyRow,
  XpPatrimonyRow,
} from '../../apps/api/src/application/portfolio-audit/patrimony-reconciliation';

/**
 * APP-25A-B — pure reconciliation framework tests.
 *
 * These tests never touch the database or a market-data provider. They prove
 * the classification precedence, currency scope and waterfall invariants that
 * the real XP × Atlas Brazil audit will consume once the owner supplies an XP
 * snapshot.
 */

function atlasRow(overrides: Partial<AtlasPatrimonyRow> & { ticker: string }): AtlasPatrimonyRow {
  return {
    ticker: overrides.ticker,
    assetId: `asset-${overrides.ticker}`,
    assetType: 'STOCK',
    currency: 'BRL',
    kind: 'POSITION',
    quantity: '0',
    price: '0',
    quoteDate: '2026-11-29',
    marketValue: '0',
    quoteFreshness: 'FRESH',
    ...overrides,
  };
}

function xpRow(overrides: Partial<XpPatrimonyRow> & { ticker: string }): XpPatrimonyRow {
  return {
    ticker: overrides.ticker,
    assetType: 'STOCK',
    currency: 'BRL',
    kind: 'POSITION',
    quantity: '0',
    price: '0',
    referenceDate: '2026-11-29',
    marketValue: '0',
    ...overrides,
  };
}

describe('APP-25A-B: patrimony reconciliation helpers', () => {
  it('classifies an exact quantity/price/value match as MATCH', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [atlasRow({ ticker: 'JHSF3', quantity: '400', price: '11.00', marketValue: '4400' })],
      xp: [xpRow({ ticker: 'JHSF3', quantity: '400', price: '11.00', marketValue: '4400' })],
    });
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.classification).toBe('MATCH');
    expect(result.rows[0]?.quantityDifference).toBe('0');
    expect(result.waterfall.grossGap).toBe('0');
    expect(result.waterfall.balances).toBe(true);
  });

  it('quantity is primary: a quantity divergence is never hidden by matching value', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [atlasRow({ ticker: 'JHSF3', quantity: '400', price: '11.00', marketValue: '4400' })],
      xp: [xpRow({ ticker: 'JHSF3', quantity: '500', price: '8.80', marketValue: '4400' })],
    });
    expect(result.rows[0]?.classification).toBe('QUANTITY_GAP');
    expect(result.rows[0]?.quantityDifference).toBe('100');
    expect(result.waterfall.quantityGap).toBe('0');
  });

  it('classifies a price gap only after quantity matches', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [atlasRow({ ticker: 'SAPR4', quantity: '2500', price: '6.83', marketValue: '17075' })],
      xp: [xpRow({ ticker: 'SAPR4', quantity: '2500', price: '7.00', marketValue: '17500' })],
    });
    expect(result.rows[0]?.classification).toBe('PRICE_GAP');
    expect(result.waterfall.priceGap).toBe('425');
    expect(result.waterfall.balances).toBe(true);
  });

  it('classifies an older Atlas quote as STALE_QUOTE when quantity matches', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [
        atlasRow({
          ticker: 'PETR4',
          quantity: '100',
          price: '40.00',
          quoteDate: '2026-11-27',
          marketValue: '4000',
        }),
      ],
      xp: [
        xpRow({
          ticker: 'PETR4',
          quantity: '100',
          price: '41.00',
          referenceDate: '2026-11-29',
          marketValue: '4100',
        }),
      ],
    });
    expect(result.rows[0]?.classification).toBe('STALE_QUOTE');
    expect(result.waterfall.staleQuote).toBe('100');
    expect(result.waterfall.balances).toBe(true);
  });

  it('classifies XP-only and Atlas-only assets as missing', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [
        atlasRow({ ticker: 'ITSA4', quantity: '1000', price: '14.09', marketValue: '14090' }),
      ],
      xp: [xpRow({ ticker: 'IRBR3', quantity: '10', price: '64.97', marketValue: '649.70' })],
    });
    const byTicker = new Map(result.rows.map((row) => [row.ticker, row]));
    expect(byTicker.get('IRBR3')?.classification).toBe('MISSING_IN_ATLAS');
    expect(byTicker.get('ITSA4')?.classification).toBe('MISSING_IN_XP');
    expect(result.waterfall.missingInAtlas).toBe('649.7');
    expect(result.waterfall.missingInXp).toBe('-14090');
    expect(result.waterfall.grossGap).toBe('-13440.3');
    expect(result.waterfall.balances).toBe(true);
  });

  it('excludes USD/Avenue holdings from the XP × Atlas Brazil reconciliation (no FX)', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [
        atlasRow({ ticker: 'JHSF3', quantity: '400', price: '11.00', marketValue: '4400' }),
        atlasRow({
          ticker: 'GOOGL',
          currency: 'USD',
          quantity: '10',
          price: '295.16',
          marketValue: '2951.60',
        }),
      ],
      xp: [xpRow({ ticker: 'JHSF3', quantity: '400', price: '11.00', marketValue: '4400' })],
    });
    expect(result.rows.map((row) => row.ticker)).toEqual(['JHSF3']);
    expect(result.excludedRows).toEqual([{ ticker: 'GOOGL', currency: 'USD', kind: 'POSITION' }]);
    expect(result.waterfall.atlasDomesticTotal).toBe('4400');
    expect(result.waterfall.grossGap).toBe('0');
    expect(isDomesticBaseCurrency('USD')).toBe(false);
    expect(isDomesticBaseCurrency('brl')).toBe(true);
  });

  it('keeps cash and income receivable as separate explained components', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [],
      xp: [
        xpRow({
          ticker: '__CASH__',
          kind: 'CASH',
          assetType: 'CASH',
          quantity: '1',
          price: '1000',
          marketValue: '1000',
        }),
        xpRow({
          ticker: '__INCOME__',
          kind: 'INCOME',
          assetType: 'INCOME',
          quantity: '1',
          price: '50',
          marketValue: '50',
        }),
      ],
    });
    const byKind = new Map(result.rows.map((row) => [row.kind, row.classification]));
    expect(byKind.get('CASH')).toBe('CASH_OR_BALANCE');
    expect(byKind.get('INCOME')).toBe('INCOME_RECEIVABLE');
    expect(result.waterfall.cashAndBalances).toBe('1000');
    expect(result.waterfall.incomeReceivable).toBe('50');
    expect(result.waterfall.missingInAtlas).toBe('1050');
    expect(result.waterfall.balances).toBe(true);
  });

  it('detects a corporate-action quantity factor when explicitly supplied', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [atlasRow({ ticker: 'IRBR3', quantity: '100', price: '64.97', marketValue: '6497' })],
      xp: [xpRow({ ticker: 'IRBR3', quantity: '1000', price: '6.497', marketValue: '6497' })],
      corporateActionFactors: { IRBR3: '10' },
    });
    expect(result.rows[0]?.classification).toBe('CORPORATE_ACTION_GAP');
    expect(result.waterfall.corporateActionGap).toBe('0');
  });

  it('leaves a genuine residual as UNEXPLAINED instead of forcing a balancing category', () => {
    const result = buildPatrimonyReconciliation({
      atlas: [
        atlasRow({
          ticker: 'SNAG11',
          quantity: '100',
          price: null,
          marketValue: '955',
        }),
      ],
      xp: [
        xpRow({
          ticker: 'SNAG11',
          quantity: '100',
          price: '9.60',
          marketValue: '960',
        }),
      ],
    });
    expect(result.rows[0]?.classification).toBe('UNKNOWN');
    expect(result.waterfall.unexplained).toBe('5');
    expect(result.waterfall.balances).toBe(true);
  });

  it('classifyPatrimonyRow respects quantity before price', () => {
    const { classification } = classifyPatrimonyRow({
      atlas: atlasRow({ ticker: 'X', quantity: '10', price: '1', marketValue: '10' }),
      xp: xpRow({ ticker: 'X', quantity: '20', price: '0.50', marketValue: '10' }),
      tolerance: '0.01',
    });
    expect(classification).toBe('QUANTITY_GAP');
  });

  it('does not mutate frozen inputs and always balances', () => {
    const atlas = Object.freeze([
      Object.freeze(
        atlasRow({ ticker: 'JHSF3', quantity: '400', price: '11.00', marketValue: '4400' }),
      ),
    ]);
    const xp = Object.freeze([
      Object.freeze(
        xpRow({ ticker: 'JHSF3', quantity: '400', price: '11.00', marketValue: '4400' }),
      ),
    ]);
    const result = buildPatrimonyReconciliation({ atlas, xp });
    expect(result.waterfall.explainedTotal).toBe('0');
    expect(result.waterfall.unexplained).toBe('0');
    expect(result.waterfall.balances).toBe(true);
    expect(atlas[0]?.quantity).toBe('400');
    expect(xp[0]?.quantity).toBe('400');
  });
});
