import { describe, it, expect } from 'vitest';
import {
  resolveAsset,
  US_TICKER_ALIASES,
  normalizeUsTickerAlias,
  reconcileAvenueStatement,
} from '../../packages/import-engine/src';
import type { AssetRef } from '../../packages/import-engine/src/types';
import type { AvenueStatementMetadata } from '../../packages/import-engine/src/avenue-adapter';

describe('APP-23C-R3C: Avenue Historical Asset Mapping & Evidence Plan', () => {
  const catalogAssets: AssetRef[] = [
    {
      id: 'asset-stne',
      ticker: 'STNE',
      name: 'StoneCo Ltd. Class A Common Shares',
      type: 'STOCK',
      currency: 'USD',
      exchange: 'NASDAQ',
      status: 'ACTIVE',
    },
    {
      id: 'asset-crm',
      ticker: 'CRM',
      name: 'Salesforce, Inc. Common Stock',
      type: 'STOCK',
      currency: 'USD',
      exchange: 'NYSE',
      status: 'ACTIVE',
    },
    {
      id: 'asset-xp',
      ticker: 'XP',
      name: 'XP Inc. Class A Common Shares',
      type: 'STOCK',
      currency: 'USD',
      exchange: 'NASDAQ',
      status: 'ACTIVE',
    },
    {
      id: 'asset-brkb',
      ticker: 'BRKB',
      name: 'Berkshire Hathaway Inc. Class B',
      type: 'STOCK',
      currency: 'USD',
      exchange: 'NYSE',
      status: 'ACTIVE',
    },
    {
      id: 'asset-jnj',
      ticker: 'JNJ',
      name: 'Johnson & Johnson Common Stock',
      type: 'STOCK',
      currency: 'USD',
      exchange: 'NYSE',
      status: 'ACTIVE',
    },
    {
      id: 'asset-googl',
      ticker: 'GOOGL',
      name: 'Alphabet Inc. Class A Common Stock',
      type: 'STOCK',
      currency: 'USD',
      exchange: 'NASDAQ',
      status: 'ACTIVE',
    },
    {
      id: 'asset-dis',
      ticker: 'DIS',
      name: 'The Walt Disney Company Common Stock',
      type: 'STOCK',
      currency: 'USD',
      exchange: 'NYSE',
      status: 'ACTIVE',
    },
    // BDRs to test collision resistance
    {
      id: 'bdr-xp',
      ticker: 'XPBR31',
      name: 'XP Inc BDR',
      type: 'BDR',
      currency: 'BRL',
      exchange: 'BVMF',
      status: 'ACTIVE',
    },
    {
      id: 'bdr-berk',
      ticker: 'BERK34',
      name: 'Berkshire Hathaway BDR',
      type: 'BDR',
      currency: 'BRL',
      exchange: 'BVMF',
      status: 'ACTIVE',
    },
    {
      id: 'bdr-jnj',
      ticker: 'JNJB34',
      name: 'Johnson & Johnson BDR',
      type: 'BDR',
      currency: 'BRL',
      exchange: 'BVMF',
      status: 'ACTIVE',
    },
    {
      id: 'bdr-gogl34',
      ticker: 'GOGL34',
      name: 'Alphabet Class A BDR',
      type: 'BDR',
      currency: 'BRL',
      exchange: 'BVMF',
      status: 'ACTIVE',
    },
    {
      id: 'bdr-dis',
      ticker: 'DISB34',
      name: 'Walt Disney BDR',
      type: 'BDR',
      currency: 'BRL',
      exchange: 'BVMF',
      status: 'ACTIVE',
    },
  ];

  it('Section 56: resolves exact foreign asset by ticker and expected exchange', () => {
    const xpMatch = resolveAsset('XP', catalogAssets, 'NASDAQ');
    expect(xpMatch.resolution).toBe('RESOLVED');
    expect(xpMatch.asset?.id).toBe('asset-xp');
    expect(xpMatch.asset?.ticker).toBe('XP');
    expect(xpMatch.asset?.exchange).toBe('NASDAQ');

    const jnjMatch = resolveAsset('JNJ', catalogAssets, 'NYSE');
    expect(jnjMatch.resolution).toBe('RESOLVED');
    expect(jnjMatch.asset?.id).toBe('asset-jnj');

    const disMatch = resolveAsset('DIS', catalogAssets, 'NYSE');
    expect(disMatch.resolution).toBe('RESOLVED');
    expect(disMatch.asset?.id).toBe('asset-dis');
  });

  it('Section 57: prevents BDR collision (foreign stock does not resolve to BDR)', () => {
    const xpMatch = resolveAsset('XP', catalogAssets);
    expect(xpMatch.resolution).toBe('RESOLVED');
    expect(xpMatch.asset?.id).toBe('asset-xp');
    expect(xpMatch.asset?.ticker).not.toBe('XPBR31');
    expect(xpMatch.asset?.exchange).toBe('NASDAQ');

    const bdrMatch = resolveAsset('XPBR31', catalogAssets);
    expect(bdrMatch.resolution).toBe('RESOLVED');
    expect(bdrMatch.asset?.id).toBe('bdr-xp');
    expect(bdrMatch.asset?.ticker).toBe('XPBR31');
    expect(bdrMatch.asset?.exchange).toBe('BVMF');
  });

  it('Section 58: rejects when expected exchange does not match catalog exchange', () => {
    // Attempting to resolve XP on NYSE when it is on NASDAQ
    const wrongExch = resolveAsset('XP', catalogAssets, 'NYSE');
    expect(wrongExch.resolution).toBe('AMBIGUOUS');
    expect(wrongExch.asset).toBeNull();
  });

  it('Section 59: strictly separates GOOGL (Class A) and GOOG (Class C)', () => {
    const googlMatch = resolveAsset('GOOGL', catalogAssets);
    expect(googlMatch.resolution).toBe('RESOLVED');
    expect(googlMatch.asset?.ticker).toBe('GOOGL');
    expect(googlMatch.asset?.id).toBe('asset-googl');

    // GOOG is NOT in catalog, must not resolve to GOOGL
    const googMatch = resolveAsset('GOOG', catalogAssets);
    expect(googMatch.resolution).toBe('NOT_FOUND');
    expect(googMatch.asset).toBeNull();
  });

  it('Section 60: resolves BRKB via documented aliases (BRK.B, BRK/B, BRK-B)', () => {
    // Exact match
    const exact = resolveAsset('BRKB', catalogAssets);
    expect(exact.resolution).toBe('RESOLVED');
    expect(exact.asset?.id).toBe('asset-brkb');

    // Alias BRK.B
    const dotAlias = resolveAsset('BRK.B', catalogAssets);
    expect(dotAlias.resolution).toBe('RESOLVED');
    expect(dotAlias.asset?.id).toBe('asset-brkb');

    // Alias BRK/B
    const slashAlias = resolveAsset('BRK/B', catalogAssets);
    expect(slashAlias.resolution).toBe('RESOLVED');
    expect(slashAlias.asset?.id).toBe('asset-brkb');

    // Alias BRK-B
    const dashAlias = resolveAsset('BRK-B', catalogAssets);
    expect(dashAlias.resolution).toBe('RESOLVED');
    expect(dashAlias.asset?.id).toBe('asset-brkb');

    expect(normalizeUsTickerAlias('BRK.B')).toBe('BRKB');
    expect(normalizeUsTickerAlias('BRKB')).toBe('BRKB');
  });

  it('Section 62: transforms UNRESOLVED assets into STATEMENT_POSITION_ONLY when cataloged', () => {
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
        closingCash: '1.67',
        taxableDividends: '0.40',
        foreignTaxPaid: '0.12',
      },
      positions: [
        { ticker: 'XP', description: 'XP Inc - Class A', quantity: '23.3454', price: '14.29', marketValue: '333.61' },
        { ticker: 'BRKB', description: 'Berkshire Hathaway Inc. Cl B', quantity: '0.9432', price: '542.49', marketValue: '511.68' },
        { ticker: 'CRM', description: 'Salesforce Inc', quantity: '0.9173', price: '229.17', marketValue: '210.22' },
        { ticker: 'JNJ', description: 'Johnson & Johnson', quantity: '1.2541', price: '158.42', marketValue: '198.67' },
        { ticker: 'STNE', description: 'StoneCo Ltd - Class A', quantity: '5.13513', price: '7.75', marketValue: '39.80' },
        { ticker: 'GOOGL', description: 'Alphabet Inc - Class A', quantity: '2.1054', price: '172.65', marketValue: '363.50' },
        { ticker: 'DIS', description: 'Walt Disney Co', quantity: '3.5512', price: '95.61', marketValue: '339.53' },
      ],
      cashSnapshots: [
        { description: 'JP Morgan U.S Government Money Market', amount: '1.67' },
      ],
    };

    // Ledger has only STNE custody 2.53778; CRM has 0 custody
    const ledgerPositionsByAssetId = new Map<string, { quantity: string }>([
      ['asset-stne', { quantity: '2.53778' }],
    ]);

    const result = reconcileAvenueStatement({
      statementMetadata: sampleMetadata,
      accountRef: { id: 'acc-avenue-usd', name: 'Avenue Securities - Conta Investimento USD', currency: 'USD' },
      catalogAssets,
      ledgerPositionsByAssetId,
      asOfDate: '2026-10-31',
    });

    // Summary verification: all 7 positions resolve!
    expect(result.summary.totalStatementPositions).toBe(7);
    expect(result.summary.matched).toBe(0); // None are matched (STNE has delta, others have 0 ledger custody)
    expect(result.summary.quantityMismatch).toBe(1); // STNE
    expect(result.summary.statementOnly).toBe(6); // CRM, XP, BRKB, JNJ, GOOGL, DIS
    expect(result.summary.unresolvedAssets).toBe(0); // ZERO unresolved!

    // Verify STNE
    const stne = result.items.find((i) => i.ticker === 'STNE');
    expect(stne?.status).toBe('QUANTITY_MISMATCH');
    expect(stne?.deltaQuantity).toBe('2.59735');
    expect(stne?.reason).toBe('HISTORICAL_ACTIVITY_MISSING');

    // Verify CRM
    const crm = result.items.find((i) => i.ticker === 'CRM');
    expect(crm?.status).toBe('STATEMENT_POSITION_ONLY');
    expect(crm?.reason).toBe('NO_LEDGER_HISTORY');

    // Verify XP, BRKB, JNJ, GOOGL, DIS are now STATEMENT_POSITION_ONLY
    const newlyResolvedTickers = ['XP', 'BRKB', 'JNJ', 'GOOGL', 'DIS'];
    for (const ticker of newlyResolvedTickers) {
      const item = result.items.find((i) => i.ticker === ticker);
      expect(item).toBeDefined();
      expect(item?.status).toBe('STATEMENT_POSITION_ONLY');
      expect(item?.reason).toBe('NO_LEDGER_HISTORY');
      expect(item?.ledgerQuantity).toBe('0');
      expect(item?.deltaQuantity).toBe(item?.statementQuantity);
    }
  });
});
