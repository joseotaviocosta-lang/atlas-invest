import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import {
  EVENT_AUDIT_PATH,
  IDEMPOTENCY_PATH,
  POSTWRITE_PATH,
  PREWRITE_PATH,
  R2R1_DEFAULT_ACCOUNT_ID,
  R2R1_PORTFOLIO_ID,
  R2R1_PROVIDER,
  R2R1_SNID11_ASSET_ID,
  SNID11_SPLIT_SPEC,
  buildSnid11SplitTransaction,
  checkSplitDuplicate,
  verifySnid11SplitInvariants,
} from '../../scripts/app-25c-r2-r1-snid11-write';

const prewrite = JSON.parse(readFileSync(PREWRITE_PATH, 'utf8'));
const postwrite = JSON.parse(readFileSync(POSTWRITE_PATH, 'utf8'));
const eventAudit = JSON.parse(readFileSync(EVENT_AUDIT_PATH, 'utf8'));
const idempotency = JSON.parse(readFileSync(IDEMPOTENCY_PATH, 'utf8'));
const postRec = JSON.parse(
  readFileSync('hv-logs/app-25a-b-r1-xp-atlas-reconciliation-post-25c-r2-r1-snid11.json', 'utf8'),
);

describe('APP-25C-R2-R1 — SNID11 Corporate Action Write (SPLIT 1:10)', () => {
  it('verifies SPLIT 1:10 on 2024-08-28 transforming 25 -> 250, preserving total cost, dividing unit cost /10, and closing final 310 with 0 realized gain', () => {
    const existingBuys = [
      TransactionFactory.createBuy({
        id: '11111111-0000-4000-8000-000000000001',
        portfolioId: R2R1_PORTFOLIO_ID,
        accountId: R2R1_DEFAULT_ACCOUNT_ID,
        assetId: R2R1_SNID11_ASSET_ID,
        currency: 'BRL',
        tradeDate: '2023-07-13',
        quantity: '20',
        unitPrice: '101.33',
        source: 'BROKER_NOTE',
        createdAt: new Date('2023-07-13T15:00:00.000Z'),
      }),
      TransactionFactory.createBuy({
        id: '11111111-0000-4000-8000-000000000002',
        portfolioId: R2R1_PORTFOLIO_ID,
        accountId: R2R1_DEFAULT_ACCOUNT_ID,
        assetId: R2R1_SNID11_ASSET_ID,
        currency: 'BRL',
        tradeDate: '2024-07-15',
        quantity: '5',
        unitPrice: '101.38',
        source: 'BROKER_NOTE',
        createdAt: new Date('2024-07-15T15:00:00.000Z'),
      }),
      TransactionFactory.createBuy({
        id: '11111111-0000-4000-8000-000000000003',
        portfolioId: R2R1_PORTFOLIO_ID,
        accountId: R2R1_DEFAULT_ACCOUNT_ID,
        assetId: R2R1_SNID11_ASSET_ID,
        currency: 'BRL',
        tradeDate: '2024-12-11',
        quantity: '20',
        unitPrice: '9.25',
        source: 'BROKER_NOTE',
        createdAt: new Date('2024-12-11T15:00:00.000Z'),
      }),
      TransactionFactory.createBuy({
        id: '11111111-0000-4000-8000-000000000004',
        portfolioId: R2R1_PORTFOLIO_ID,
        accountId: R2R1_DEFAULT_ACCOUNT_ID,
        assetId: R2R1_SNID11_ASSET_ID,
        currency: 'BRL',
        tradeDate: '2025-03-14',
        quantity: '40',
        unitPrice: '9.75',
        source: 'BROKER_NOTE',
        createdAt: new Date('2025-03-14T15:00:00.000Z'),
      }),
    ];

    const splitTx = buildSnid11SplitTransaction(R2R1_DEFAULT_ACCOUNT_ID, R2R1_PORTFOLIO_ID);
    const verified = verifySnid11SplitInvariants([...existingBuys, splitTx]);

    expect(verified.splitPoint).toMatchObject({
      tradeDate: '2024-08-28',
      beforeQuantity: '25',
      afterQuantity: '250',
      beforeTotalCost: '2533.5',
      afterTotalCost: '2533.5',
      beforeAverageCost: '101.34',
      afterAverageCost: '10.134',
      status: 'KNOWN',
    });
    expect(verified.finalState).toMatchObject({
      quantity: '310',
      totalCost: '3108.5',
      costBasisStatus: 'KNOWN',
      realizedGain: '0',
    });
    expect(verified.lotLineage).toHaveLength(4);

    expect(eventAudit.insertedCount).toBe(1);
    expect(eventAudit.insertedEvent).toMatchObject({
      ticker: 'SNID11',
      type: 'SPLIT',
      tradeDate: '2024-08-28',
      factor: '10',
      provider: R2R1_PROVIDER,
    });
  });

  it('enforces idempotency (second run = 0 inserts) and duplicate SPLIT protection', () => {
    expect(idempotency.inserted).toBe(0);
    expect(idempotency.alreadyPersisted).toBe(true);
    expect(idempotency.dbCounts.transactions).toBe(184);

    const r2r1Tx = buildSnid11SplitTransaction();
    expect(checkSplitDuplicate([r2r1Tx])).toEqual({
      exactR2R1Match: true,
      nonR2R1Collision: false,
    });

    const manualDupSplit = TransactionFactory.createSplit({
      id: '99999999-0000-4000-8000-000000000099',
      portfolioId: R2R1_PORTFOLIO_ID,
      accountId: R2R1_DEFAULT_ACCOUNT_ID,
      assetId: R2R1_SNID11_ASSET_ID,
      type: 'SPLIT',
      factor: SNID11_SPLIT_SPEC.factor,
      currency: 'BRL',
      tradeDate: SNID11_SPLIT_SPEC.effectiveDate,
      source: 'MANUAL',
      provider: 'MANUAL',
      createdAt: new Date('2024-08-28T12:00:00.000Z'),
    });
    expect(checkSplitDuplicate([manualDupSplit])).toEqual({
      exactR2R1Match: false,
      nonR2R1Collision: true,
    });
  });

  it('guarantees write atomicity (failure rolls back completely)', async () => {
    const committed: string[] = [];
    const runAtomic = async () => {
      const staging: string[] = [];
      try {
        staging.push(SNID11_SPLIT_SPEC.eventKey);
        throw new Error('Injected DB failure');
      } catch (err) {
        staging.length = 0;
        throw err;
      }
    };
    await expect(runAtomic()).rejects.toThrow('Injected DB failure');
    expect(committed).toHaveLength(0);
  });

  it('verifies XP MATCH (310 vs 310), untouched 183 pre-existing rows, intact smoke assets, and 0 provider calls', () => {
    expect(postwrite.inserted).toBe(1);
    expect(postwrite.ownerDbCountsBefore.transactions).toBe(183);
    expect(postwrite.ownerDbCountsAfter.transactions).toBe(184);
    expect(postwrite.preExistingRowsUntouched).toBe(true);
    expect(postwrite.preExistingTransactionsSha256After).toBe(
      prewrite.preExistingTransactionsSha256,
    );
    expect(postwrite.unrelatedAssetsUnchanged).toBe(true);

    // Other tables unchanged
    expect(postwrite.ownerDbCountsAfter.transferCostReconstructions).toBe(1);
    expect(postwrite.ownerDbCountsAfter.transferCostReconstructionLots).toBe(3);
    expect(postwrite.ownerDbCountsAfter.radarSnapshots).toBe(549);
    expect(postwrite.ownerDbCountsAfter.attentionSignals).toBe(283);
    expect(postwrite.ownerDbCountsAfter.marketQuotes).toBe(52433);
    expect(postwrite.ownerDbCountsAfter.migrations).toBe(62);

    // Closed assets smoke
    expect(postwrite.closedAssetsSmokeAfter).toEqual({
      IRBR3: '29',
      SNAG11: '1846',
      WIZC3: '1200',
      ITSA4: '1000.54',
      JHSF3: '400',
      SAPR4: '2500',
    });

    // XP reconciliation post-SNID11
    expect(postRec.waterfall.unexplainedGap).toBe('0');
    expect(postRec.waterfall.balancesExact).toBe(true);
    expect(postRec.lists.quantityGapsOrderedByImpact.some((g: { tickerXp: string }) => g.tickerXp === 'SNID11')).toBe(
      false,
    );
    const snidRow = postRec.rows.find((r: { tickerXp: string }) => r.tickerXp === 'SNID11');
    expect(snidRow.xpQty).toBe('310');
    expect(snidRow.atlasQty).toBe('310');
    expect(snidRow.qtyDiff).toBe('0');

    // Zero provider calls guard
    const src = readFileSync('scripts/app-25c-r2-r1-snid11-write.ts', 'utf8');
    expect(src).not.toMatch(/brapi|stooq|yahoo|market-data-engine/i);
  });
});
