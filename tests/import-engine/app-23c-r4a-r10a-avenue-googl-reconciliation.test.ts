import { describe, it, expect } from 'vitest';
import { reconcileAvenueStatement, parseAvenueStatement } from '@atlas/import-engine';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('APP-23C-R4A-R10A: Avenue Statement Reconciliation with Post-Split GOOGL Position', () => {
  const accountRef = {
    id: '73c72bd0-8e77-4e59-803d-930a6fc69b09',
    name: 'Avenue Securities - Conta Investimento USD',
    currency: 'USD',
  };

  const catalogAssets = [
    { id: 'asset-xp-id', ticker: 'XP', exchange: 'NASDAQ', currency: 'USD' },
    { id: 'asset-brkb-id', ticker: 'BRKB', exchange: 'NYSE', currency: 'USD' },
    { id: 'asset-crm-id', ticker: 'CRM', exchange: 'NYSE', currency: 'USD' },
    { id: 'asset-jnj-id', ticker: 'JNJ', exchange: 'NYSE', currency: 'USD' },
    { id: 'asset-stne-id', ticker: 'STNE', exchange: 'NASDAQ', currency: 'USD' },
    { id: '764c0dcb-46fb-41d2-9630-5e5a077259b5', ticker: 'GOOGL', exchange: 'NASDAQ', currency: 'USD' },
    { id: 'asset-dis-id', ticker: 'DIS', exchange: 'NYSE', currency: 'USD' },
  ];

  it('Section 27-39: reconciles real Stmt_20261031.pdf with GOOGL MATCHED at 1.2502 and preserves regressions', () => {
    const statementPath = path.resolve('private-samples/avenue/Stmt_20261031.pdf');
    if (!fs.existsSync(statementPath)) return;

    const statementBuffer = fs.readFileSync(statementPath);
    const statementMetadata = parseAvenueStatement(statementBuffer);

    // Ledger positions matching actual owner DB state
    const ledgerPositions = new Map<string, { quantity: string; averageCost?: string }>([
      ['asset-xp-id', { quantity: '14.0854' }],
      ['asset-brkb-id', { quantity: '0.9432' }],
      ['asset-crm-id', { quantity: '0.9173' }],
      ['asset-jnj-id', { quantity: '1.2664' }],
      ['asset-stne-id', { quantity: '5.13513' }],
      ['764c0dcb-46fb-41d2-9630-5e5a077259b5', { quantity: '1.2502', averageCost: '122.06180803' }],
      ['asset-dis-id', { quantity: '0.56561' }],
    ]);

    const result = reconcileAvenueStatement({
      statementMetadata,
      accountRef,
      catalogAssets,
      ledgerPositionsByAssetId: ledgerPositions,
      asOfDate: '2026-10-31',
    });

    // Summary validation
    expect(result.summary.totalStatementPositions).toBe(7);
    expect(result.summary.matched).toBe(5);
    expect(result.summary.quantityMismatch).toBe(2);
    expect(result.summary.statementOnly).toBe(0);
    expect(result.summary.ledgerOnly).toBe(0);
    expect(result.summary.unresolvedAssets).toBe(0);

    // GOOGL MATCHED
    const googlItem = result.items.find((i) => i.ticker === 'GOOGL');
    expect(googlItem).toBeDefined();
    expect(googlItem!.status).toBe('MATCHED');
    expect(googlItem!.statementQuantity).toBe('1.2502');
    expect(googlItem!.ledgerQuantity).toBe('1.2502');
    expect(googlItem!.deltaQuantity).toBe('0');
    expect(googlItem!.reason).toBe('MATCHED');

    // XP MISMATCH
    const xpItem = result.items.find((i) => i.ticker === 'XP');
    expect(xpItem).toBeDefined();
    expect(xpItem!.status).toBe('QUANTITY_MISMATCH');
    expect(xpItem!.statementQuantity).toBe('23.3454');
    expect(xpItem!.ledgerQuantity).toBe('14.0854');
    expect(xpItem!.deltaQuantity).toBe('9.26');

    // DIS MISMATCH
    const disItem = result.items.find((i) => i.ticker === 'DIS');
    expect(disItem).toBeDefined();
    expect(disItem!.status).toBe('QUANTITY_MISMATCH');
    expect(disItem!.statementQuantity).toBe('1.85561');
    expect(disItem!.ledgerQuantity).toBe('0.56561');
    expect(disItem!.deltaQuantity).toBe('1.29');

    // STNE MATCHED
    const stneItem = result.items.find((i) => i.ticker === 'STNE');
    expect(stneItem!.status).toBe('MATCHED');
    expect(stneItem!.statementQuantity).toBe('5.13513');

    // BRKB MATCHED
    const brkbItem = result.items.find((i) => i.ticker === 'BRKB');
    expect(brkbItem!.status).toBe('MATCHED');
    expect(brkbItem!.statementQuantity).toBe('0.9432');

    // CRM MATCHED
    const crmItem = result.items.find((i) => i.ticker === 'CRM');
    expect(crmItem!.status).toBe('MATCHED');
    expect(crmItem!.statementQuantity).toBe('0.9173');

    // JNJ MATCHED
    const jnjItem = result.items.find((i) => i.ticker === 'JNJ');
    expect(jnjItem!.status).toBe('MATCHED');
    expect(jnjItem!.statementQuantity).toBe('1.2664');
  });
});
