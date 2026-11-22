import { describe, it, expect } from 'vitest';
import {
  reconcileAvenueStatement,
  type ReconcileAvenueStatementInput,
} from '../../packages/import-engine/src/avenue-reconciliation';
import type { AvenueStatementMetadata } from '../../packages/import-engine/src/avenue-adapter';

describe('APP-23C-R3B: Avenue Statement Reconciliation Pure Engine', () => {
  const sampleMetadata: AvenueStatementMetadata = {
    accountNumber: '025847080',
    statementPeriod: {
      raw: 'October 1, 2026 - October 31, 2026',
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      formatted: '01/10/2026 a 31/10/2026',
    },
    summaryTotals: {
      openingCash: '1.39',
      openingSecuritiesValue: '2182.59',
      openingTotalEquity: '2183.98',
      closingCash: '1.67',
      closingSecuritiesValue: '1997.01',
      closingTotalEquity: '1998.68',
      taxableDividends: '0.40',
      foreignTaxPaid: '0.12',
    },
    positions: [
      {
        ticker: 'XP',
        description: 'XP INC. CLASS A COMMON SHARES',
        quantity: '23.3454',
        price: '14.29',
        marketValue: '333.61',
        percentageOfTotal: '16.69',
      },
      {
        ticker: 'BRKB',
        description: 'BERKSHIRE HATHAWAY INC. CL B',
        quantity: '0.9432',
        price: '542.49',
        marketValue: '511.68',
        percentageOfTotal: '25.60',
      },
      {
        ticker: 'CRM',
        description: 'SALESFORCE INC',
        quantity: '0.9173',
        price: '229.17',
        marketValue: '210.22',
        percentageOfTotal: '10.52',
      },
      {
        ticker: 'JNJ',
        description: 'JOHNSON & JOHNSON',
        quantity: '1.2664',
        price: '273.20',
        marketValue: '345.98',
        percentageOfTotal: '17.31',
      },
      {
        ticker: 'STNE',
        description: 'STONECO LTD. CL A COM',
        quantity: '5.13513',
        price: '7.75',
        marketValue: '39.80',
        percentageOfTotal: '1.99',
      },
      {
        ticker: 'GOOGL',
        description: 'ALPHABET INC. CL A',
        quantity: '1.2502',
        price: '279.84',
        marketValue: '349.86',
        percentageOfTotal: '17.50',
      },
      {
        ticker: 'DIS',
        description: 'WALT DISNEY CO.',
        quantity: '1.85561',
        price: '110.94',
        marketValue: '205.86',
        percentageOfTotal: '10.30',
      },
    ],
    cashSnapshots: [
      { description: 'JP Morgan Bank DDA', amount: '0.00' },
      { description: 'JP Morgan U.S Government Money Market', amount: '1.67' },
      { description: 'Apex Cash', amount: '0.00' },
      { description: 'Velocity Cash', amount: '0.00' },
    ],
  };

  const catalogAssets = [
    {
      id: 'asset-stne-id',
      ticker: 'STNE',
      name: 'StoneCo Ltd. Class A Common Shares',
      exchange: 'NASDAQ',
      currency: 'USD',
    },
    {
      id: 'asset-crm-id',
      ticker: 'CRM',
      name: 'Salesforce, Inc. Common Stock',
      exchange: 'NYSE',
      currency: 'USD',
    },
  ];

  const avenueAccount = {
    id: 'acc-avenue-usd-id',
    name: 'Avenue Securities - Conta Investimento USD',
    currency: 'USD',
  };

  it('Section 8 & 41: reconciles STNE with exact quantity mismatch delta (+2.59735)', () => {
    const ledgerPositions = new Map<string, { quantity: string }>([
      ['asset-stne-id', { quantity: '2.53778' }],
    ]);

    const result = reconcileAvenueStatement({
      statementMetadata: sampleMetadata,
      accountRef: avenueAccount,
      catalogAssets,
      ledgerPositionsByAssetId: ledgerPositions,
    });

    const stneItem = result.items.find((i) => i.ticker === 'STNE');
    expect(stneItem).toBeDefined();
    expect(stneItem?.statementQuantity).toBe('5.13513');
    expect(stneItem?.ledgerQuantity).toBe('2.53778');
    expect(stneItem?.deltaQuantity).toBe('2.59735');
    expect(stneItem?.status).toBe('QUANTITY_MISMATCH');
    expect(stneItem?.reason).toBe('HISTORICAL_ACTIVITY_MISSING');
  });

  it('Section 10 & 42: reconciles CRM as STATEMENT_POSITION_ONLY when ledger has no trade position', () => {
    // CRM exists in catalog, but ledger has 0 trade quantity (only dividend recorded)
    const ledgerPositions = new Map<string, { quantity: string }>([
      ['asset-stne-id', { quantity: '2.53778' }],
    ]);

    const result = reconcileAvenueStatement({
      statementMetadata: sampleMetadata,
      accountRef: avenueAccount,
      catalogAssets,
      ledgerPositionsByAssetId: ledgerPositions,
    });

    const crmItem = result.items.find((i) => i.ticker === 'CRM');
    expect(crmItem).toBeDefined();
    expect(crmItem?.statementQuantity).toBe('0.9173');
    expect(crmItem?.ledgerQuantity).toBe('0');
    expect(crmItem?.deltaQuantity).toBe('0.9173');
    expect(crmItem?.status).toBe('STATEMENT_POSITION_ONLY');
    expect(crmItem?.reason).toBe('NO_LEDGER_HISTORY');
  });

  it('Section 11, 21 & 43: marks non-cataloged assets (XP, BRKB, JNJ, GOOGL, DIS) as ASSET_UNRESOLVED', () => {
    const ledgerPositions = new Map<string, { quantity: string }>([
      ['asset-stne-id', { quantity: '2.53778' }],
    ]);

    const result = reconcileAvenueStatement({
      statementMetadata: sampleMetadata,
      accountRef: avenueAccount,
      catalogAssets,
      ledgerPositionsByAssetId: ledgerPositions,
    });

    const xpItem = result.items.find((i) => i.ticker === 'XP');
    expect(xpItem).toBeDefined();
    expect(xpItem?.status).toBe('ASSET_UNRESOLVED');
    expect(xpItem?.reason).toBe('ASSET_NOT_MAPPED');
    expect(xpItem?.deltaQuantity).toBe('23.3454');

    const brkbItem = result.items.find((i) => i.ticker === 'BRKB');
    expect(brkbItem?.status).toBe('ASSET_UNRESOLVED');

    const jnjItem = result.items.find((i) => i.ticker === 'JNJ');
    expect(jnjItem?.status).toBe('ASSET_UNRESOLVED');

    const googlItem = result.items.find((i) => i.ticker === 'GOOGL');
    expect(googlItem?.status).toBe('ASSET_UNRESOLVED');

    const disItem = result.items.find((i) => i.ticker === 'DIS');
    expect(disItem?.status).toBe('ASSET_UNRESOLVED');
  });

  it('Section 16: identifies exact decimal MATCHED positions', () => {
    const ledgerPositions = new Map<string, { quantity: string }>([
      ['asset-stne-id', { quantity: '5.13513' }], // exact match
    ]);

    const result = reconcileAvenueStatement({
      statementMetadata: sampleMetadata,
      accountRef: avenueAccount,
      catalogAssets,
      ledgerPositionsByAssetId: ledgerPositions,
    });

    const stneItem = result.items.find((i) => i.ticker === 'STNE');
    expect(stneItem?.status).toBe('MATCHED');
    expect(stneItem?.reason).toBe('MATCHED');
    expect(stneItem?.deltaQuantity).toBe('0');
  });

  it('Section 19: detects LEDGER_POSITION_ONLY when ledger has position absent in statement', () => {
    const catalogWithExtra = [
      ...catalogAssets,
      { id: 'asset-aapl-id', ticker: 'AAPL', name: 'Apple Inc.', currency: 'USD' },
    ];
    const ledgerPositions = new Map<string, { quantity: string }>([
      ['asset-stne-id', { quantity: '2.53778' }],
      ['asset-aapl-id', { quantity: '10' }],
    ]);

    const result = reconcileAvenueStatement({
      statementMetadata: sampleMetadata,
      accountRef: avenueAccount,
      catalogAssets: catalogWithExtra,
      ledgerPositionsByAssetId: ledgerPositions,
    });

    const aaplItem = result.items.find((i) => i.ticker === 'AAPL');
    expect(aaplItem).toBeDefined();
    expect(aaplItem?.status).toBe('LEDGER_POSITION_ONLY');
    expect(aaplItem?.statementQuantity).toBe('0');
    expect(aaplItem?.ledgerQuantity).toBe('10');
    expect(aaplItem?.deltaQuantity).toBe('-10');
  });

  it('Section 28-34: produces honest cash reconciliation diagnostics (CASH_HISTORY_INCOMPLETE)', () => {
    const result = reconcileAvenueStatement({
      statementMetadata: sampleMetadata,
      accountRef: avenueAccount,
      catalogAssets,
      ledgerPositionsByAssetId: new Map(),
    });

    expect(result.cash.statementTotalCash).toBe('1.67');
    expect(result.cash.currency).toBe('USD');
    expect(result.cash.status).toBe('CASH_HISTORY_INCOMPLETE');
    expect(result.cash.reason).toBe('LEDGER_CASH_UNAVAILABLE');
    expect(result.cash.ledgerCash).toBeNull();
    expect(result.cash.components).toHaveLength(4);
    expect(result.cash.components[1]).toEqual({
      description: 'JP Morgan U.S Government Money Market',
      amount: '1.67',
    });
  });

  it('Section 53 & 77: correctly reflects asOfDate (2026-10-31) and summary totals', () => {
    const ledgerPositions = new Map<string, { quantity: string }>([
      ['asset-stne-id', { quantity: '2.53778' }],
    ]);

    const result = reconcileAvenueStatement({
      statementMetadata: sampleMetadata,
      accountRef: avenueAccount,
      catalogAssets,
      ledgerPositionsByAssetId: ledgerPositions,
    });

    expect(result.asOfDate).toBe('2026-10-31');
    expect(result.statementTotalEquity).toBe('1998.68');
    expect(result.statementSecuritiesValue).toBe('1997.01');
    expect(result.summary).toEqual({
      totalStatementPositions: 7,
      matched: 0,
      quantityMismatch: 1, // STNE
      statementOnly: 1, // CRM
      ledgerOnly: 0,
      unresolvedAssets: 5, // XP, BRKB, JNJ, GOOGL, DIS
    });
  });
});
