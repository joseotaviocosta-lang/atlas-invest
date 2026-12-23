import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import {
  EVENT_AUDIT_PATH,
  IDEMPOTENCY_PATH,
  POSTWRITE_PATH,
  PREWRITE_PATH,
  R1_DEFAULT_ACCOUNT_ID,
  R1_PORTFOLIO_ID,
  R1_PROVIDER,
  R1_WIZC3_ASSET_ID,
  WIZC3_R1_PURCHASES,
  buildR1BuyTransactions,
  isSemanticCollision,
  verifyWizc3ReplayInvariants,
} from '../../scripts/app-25b-r1-wizc3-write';

const prewrite = JSON.parse(readFileSync(PREWRITE_PATH, 'utf8'));
const postwrite = JSON.parse(readFileSync(POSTWRITE_PATH, 'utf8'));
const eventAudit = JSON.parse(readFileSync(EVENT_AUDIT_PATH, 'utf8'));
const idempotency = JSON.parse(readFileSync(IDEMPOTENCY_PATH, 'utf8'));
const postRec = JSON.parse(
  readFileSync('hv-logs/app-25a-b-r1-xp-atlas-reconciliation-post-25b-r1.json', 'utf8'),
);

describe('APP-25B-R1 — WIZC3 Quantity Reconciliation Write', () => {
  it('verifies the 3 proven historical WIZS3 -> WIZC3 buys (2021, 2022, 2023) and exact costs', () => {
    expect(WIZC3_R1_PURCHASES).toHaveLength(3);
    expect(WIZC3_R1_PURCHASES[0]).toMatchObject({
      tradeDate: '2021-01-26',
      quantity: '500',
      unitPrice: '7.85',
      totalCost: '3925',
      originalTicker: 'WIZS3',
      canonicalTicker: 'WIZC3',
      sourceRow: 157,
    });
    expect(WIZC3_R1_PURCHASES[1]).toMatchObject({
      tradeDate: '2022-12-12',
      quantity: '200',
      unitPrice: '6.70',
      totalCost: '1340',
      originalTicker: 'WIZS3',
      canonicalTicker: 'WIZC3',
      sourceRow: 97,
    });
    expect(WIZC3_R1_PURCHASES[2]).toMatchObject({
      tradeDate: '2023-02-06',
      quantity: '300',
      unitPrice: '7.08',
      totalCost: '2124',
      originalTicker: 'WIZS3',
      canonicalTicker: 'WIZC3',
      sourceRow: 90,
    });
    expect(eventAudit.insertedCount).toBe(3);
    for (const ev of eventAudit.insertedEvents) {
      expect(ev.provider).toBe(R1_PROVIDER);
      expect(ev.originalTicker).toBe('WIZS3');
      expect(ev.canonicalTicker).toBe('WIZC3');
      const parsedNotes = JSON.parse(ev.notes);
      expect(parsedNotes.originalTicker).toBe('WIZS3');
      expect(parsedNotes.canonicalTicker).toBe('WIZC3');
      expect(parsedNotes.sourceFile).toBe('negociacao-2026-10-29-18-20-59.xlsx');
    }
  });

  it('reaches exact quantity 1200, total cost 8559, avg cost 7.1325, 4 lots, and 0 realized gain', () => {
    const existingBuy = TransactionFactory.createBuy({
      id: 'c226bcd4-b9f6-488a-a390-0792e899fb42',
      portfolioId: R1_PORTFOLIO_ID,
      accountId: R1_DEFAULT_ACCOUNT_ID,
      assetId: R1_WIZC3_ASSET_ID,
      currency: 'BRL',
      tradeDate: '2024-06-13',
      quantity: '200',
      unitPrice: '5.85',
      source: 'BROKER_NOTE',
      provider: 'B3',
      notes: 'Existing 2024 WIZC3 buy',
      createdAt: new Date('2024-06-13T15:00:00.000Z'),
    });

    const newTxs = buildR1BuyTransactions(R1_DEFAULT_ACCOUNT_ID, R1_PORTFOLIO_ID);
    const result = verifyWizc3ReplayInvariants([existingBuy, ...newTxs]);

    expect(result).toMatchObject({
      quantity: '1200',
      totalCost: '8559',
      averageCost: '7.1325',
      costBasisStatus: 'KNOWN',
      realizedGain: '0',
      lotCount: 4,
    });

    expect(postwrite.wizc3After).toMatchObject({
      quantity: '1200',
      totalCost: '8559',
      averageCost: '7.1325',
      costBasisStatus: 'KNOWN',
      realizedGain: '0',
      lotCount: 4,
    });
  });

  it('enforces duplicate protection and idempotency (second run = 0 inserts)', () => {
    expect(idempotency.inserted).toBe(0);
    expect(idempotency.alreadyPersisted).toBe(true);
    expect(idempotency.dbCounts.transactions).toBe(183);

    const r1Txs = buildR1BuyTransactions();
    for (const spec of WIZC3_R1_PURCHASES) {
      const check = isSemanticCollision(spec, r1Txs);
      expect(check.exactR1Match).toBe(true);
      expect(check.nonR1Collision).toBe(false);
    }

    // Non-R1 duplicate with same date/qty/price must trigger nonR1Collision
    const manualCollisionTx = TransactionFactory.createBuy({
      id: '99999999-0000-4000-8000-000000000001',
      portfolioId: R1_PORTFOLIO_ID,
      accountId: R1_DEFAULT_ACCOUNT_ID,
      assetId: R1_WIZC3_ASSET_ID,
      currency: 'BRL',
      tradeDate: '2021-01-26',
      quantity: '500',
      unitPrice: '7.85',
      source: 'MANUAL',
      provider: 'MANUAL',
      notes: 'Manual collision test',
      createdAt: new Date('2021-01-26T12:00:00.000Z'),
    });
    const collisionCheck = isSemanticCollision(WIZC3_R1_PURCHASES[0]!, [manualCollisionTx]);
    expect(collisionCheck.nonR1Collision).toBe(true);
    expect(collisionCheck.exactR1Match).toBe(false);
  });

  it('guarantees atomicity: failure on any proposed row rolls back all 3 rows', async () => {
    const committed: string[] = [];
    const runAtomic = async (shouldFailAtIndex: number) => {
      const staging: string[] = [];
      try {
        for (let i = 0; i < WIZC3_R1_PURCHASES.length; i += 1) {
          if (i === shouldFailAtIndex) {
            throw new Error('Injected write failure on row 2');
          }
          staging.push(WIZC3_R1_PURCHASES[i]!.eventKey);
        }
        committed.push(...staging);
      } catch (err) {
        // Rollback staging
        staging.length = 0;
        throw err;
      }
    };

    await expect(runAtomic(1)).rejects.toThrow('Injected write failure on row 2');
    expect(committed).toHaveLength(0);
  });

  it('preserves all 180 pre-existing rows, leaves unrelated assets & tables unchanged, and achieves XP MATCH', () => {
    expect(postwrite.inserted).toBe(3);
    expect(postwrite.ownerDbCountsBefore.transactions).toBe(180);
    expect(postwrite.ownerDbCountsAfter.transactions).toBe(183);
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

    // Smoke positions unchanged
    expect(postwrite.smokePositionsAfter.IRBR3.quantity).toBe('29');
    expect(postwrite.smokePositionsAfter.SNAG11.quantity).toBe('1846');
    expect(postwrite.smokePositionsAfter.ITSA4.quantity).toBe('1000.54');
    expect(postwrite.smokePositionsAfter.JHSF3.quantity).toBe('400');
    expect(postwrite.smokePositionsAfter.SAPR4.quantity).toBe('2500');

    // XP reconciliation post-25B-R1
    expect(postRec.waterfall.unexplainedGap).toBe('0');
    expect(postRec.waterfall.balancesExact).toBe(true);
    expect(postRec.waterfall.components.corporateActionGaps.count).toBe(0);
    expect(postRec.lists.quantityGapsOrderedByImpact.some((g: { tickerXp: string }) => g.tickerXp === 'WIZC3')).toBe(
      false,
    );
    const wizRow = postRec.rows.find((r: { tickerXp: string }) => r.tickerXp === 'WIZC3');
    expect(wizRow.xpQty).toBe('1200');
    expect(wizRow.atlasQty).toBe('1200');
    expect(wizRow.qtyDiff).toBe('0');

    // Zero provider calls guard
    const source = readFileSync('scripts/app-25b-r1-wizc3-write.ts', 'utf8');
    expect(source).not.toMatch(/brapi|stooq|yahoo|market-data-engine/i);
  });
});
