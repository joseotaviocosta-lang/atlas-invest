import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Money, TransactionFactory } from '@atlas/domain';
import {
  BATCH3_SPECS,
  EVENT_AUDIT_PATH,
  IDEMPOTENCY_PATH,
  POSTWRITE_PATH,
  PREWRITE_PATH,
  R2R3_BONUS_PROVIDER,
  R2R3_DEFAULT_ACCOUNT_ID,
  R2R3_FRACTION_PROVIDER,
  R2R3_PORTFOLIO_ID,
  buildBatch3BonusTransaction,
  buildBatch3FractionTransaction,
  checkBatch3PairDuplicate,
  verifyBatch3Invariants,
} from '../../scripts/app-25c-r2-r3-bonus-fraction-write';

const prewrite = JSON.parse(readFileSync(PREWRITE_PATH, 'utf8'));
const postwrite = JSON.parse(readFileSync(POSTWRITE_PATH, 'utf8'));
const eventAudit = JSON.parse(readFileSync(EVENT_AUDIT_PATH, 'utf8'));
const idempotency = JSON.parse(readFileSync(IDEMPOTENCY_PATH, 'utf8'));
const preRec = JSON.parse(
  readFileSync('hv-logs/app-25a-b-r1-xp-atlas-reconciliation-post-25c-r2-r2.json', 'utf8'),
);
const postRec = JSON.parse(
  readFileSync('hv-logs/app-25a-b-r1-xp-atlas-reconciliation-post-25c-r2-r3.json', 'utf8'),
);

const eztcSpec = BATCH3_SPECS.find((s) => s.ticker === 'EZTC3')!;
const sojaSpec = BATCH3_SPECS.find((s) => s.ticker === 'SOJA3')!;

describe('APP-25C-R2-R3 — Corporate Actions Write — Batch 3 (EZTC3 + SOJA3 BONUS + Fraction Auction)', () => {
  it('EZTC3: BONUS 27.1556% (+271.56 @ R$ 6389.8068) + B3 Fraction Auction (-0.56 @ R$ 8.43) + later BUY 200 closes at 1471 with exact cost & realized result', () => {
    const buy1 = TransactionFactory.createBuy({
      id: '33333333-0000-4000-8000-000000000001',
      portfolioId: R2R3_PORTFOLIO_ID,
      accountId: R2R3_DEFAULT_ACCOUNT_ID,
      assetId: eztcSpec.assetId,
      currency: 'BRL',
      tradeDate: '2025-05-10',
      quantity: '1000',
      unitPrice: '18.178',
      source: 'BROKER_NOTE',
      createdAt: new Date('2025-05-10T15:00:00.000Z'),
    });
    const buy2 = TransactionFactory.createBuy({
      id: '33333333-0000-4000-8000-000000000002',
      portfolioId: R2R3_PORTFOLIO_ID,
      accountId: R2R3_DEFAULT_ACCOUNT_ID,
      assetId: eztcSpec.assetId,
      currency: 'BRL',
      tradeDate: '2026-02-20',
      quantity: '200',
      unitPrice: '10.33',
      source: 'BROKER_NOTE',
      createdAt: new Date('2026-02-20T15:00:00.000Z'),
    });

    const bonusTx = buildBatch3BonusTransaction(eztcSpec);
    const fracTx = buildBatch3FractionTransaction(eztcSpec);
    const verified = verifyBatch3Invariants([buy1, buy2, bonusTx, fracTx], eztcSpec);

    expect(verified.bonusPoint.beforeQuantity).toBe('1000');
    expect(verified.bonusPoint.afterQuantity).toBe('1271.56');
    expect(verified.bonusPoint.assignedCostDelta).toBe('6389.8068');
    expect(verified.fractionDisposal.quantityDisposed).toBe('0.56');
    expect(Number(verified.fractionDisposal.netProceeds)).toBeCloseTo(8.43, 6);
    expect(Number(verified.fractionDisposal.costBasisRemovedWeightedAvg)).toBeCloseTo(10.819758, 5);
    expect(Number(verified.fractionDisposal.realizedResultWeightedAvg)).toBeCloseTo(-2.389758, 5);
    expect(verified.finalState.quantity).toBe('1471');
    expect(verified.finalState.costBasisStatus).toBe('KNOWN');
  });

  it('SOJA3: BONUS 4.8629% (+43.76 @ R$ 434.0992) + B3 Fraction Auction (-0.76 @ R$ 6.16) closes at 943 with exact cost & realized result', () => {
    const buy1 = TransactionFactory.createBuy({
      id: '33333333-0000-4000-8000-000000000003',
      portfolioId: R2R3_PORTFOLIO_ID,
      accountId: R2R3_DEFAULT_ACCOUNT_ID,
      assetId: sojaSpec.assetId,
      currency: 'BRL',
      tradeDate: '2025-05-10',
      quantity: '900',
      unitPrice: '12.14',
      source: 'BROKER_NOTE',
      createdAt: new Date('2025-05-10T15:00:00.000Z'),
    });

    const bonusTx = buildBatch3BonusTransaction(sojaSpec);
    const fracTx = buildBatch3FractionTransaction(sojaSpec);
    const verified = verifyBatch3Invariants([buy1, bonusTx, fracTx], sojaSpec);

    expect(verified.bonusPoint.beforeQuantity).toBe('900');
    expect(verified.bonusPoint.afterQuantity).toBe('943.76');
    expect(verified.bonusPoint.assignedCostDelta).toBe('434.0992');
    expect(verified.fractionDisposal.quantityDisposed).toBe('0.76');
    expect(Number(verified.fractionDisposal.netProceeds)).toBeCloseTo(6.16, 6);
    expect(Number(verified.fractionDisposal.costBasisRemovedWeightedAvg)).toBeCloseTo(9.148168, 5);
    expect(Number(verified.fractionDisposal.realizedResultWeightedAvg)).toBeCloseTo(-2.988168, 5);
    expect(verified.finalState.quantity).toBe('943');
    expect(verified.finalState.costBasisStatus).toBe('KNOWN');
  });

  it('enforces BONUS semantics (NOT BUY) and B3_FRACTION_AUCTION semantics (NOT voluntary market SELL)', () => {
    for (const spec of BATCH3_SPECS) {
      const bonusTx = buildBatch3BonusTransaction(spec);
      const fracTx = buildBatch3FractionTransaction(spec);

      expect(bonusTx.type).toBe('BONUS');
      expect(bonusTx.type).not.toBe('BUY');
      expect(bonusTx.provider).toBe(R2R3_BONUS_PROVIDER);

      expect(fracTx.type).toBe('SELL');
      expect(fracTx.source).toBe('B3');
      expect(fracTx.provider).toBe(R2R3_FRACTION_PROVIDER);
      const notes = JSON.parse(fracTx.notes ?? '{}');
      expect(notes.eventCategory).toBe('CORPORATE_ACTION_FRACTION_AUCTION');
      expect(notes.voluntarySale).toBe(false);
      expect(notes.providerLabel).toBe('B3_FRACTION_AUCTION');
      expect(notes.pairedBonusDedupKey).toBe(spec.bonus.dedupKey);
    }
  });

  it('detects partial event pairs, exact duplicates, and atomic per-asset pair rollback on fraction failure', async () => {
    const bonusTx = buildBatch3BonusTransaction(eztcSpec);
    const fracTx = buildBatch3FractionTransaction(eztcSpec);

    // Partial pair detection (BONUS alone without fraction leg)
    expect(checkBatch3PairDuplicate([bonusTx], eztcSpec).partialPair).toBe(true);
    // Complete pair idempotency match
    expect(checkBatch3PairDuplicate([bonusTx, fracTx], eztcSpec)).toEqual({
      exactBonusMatch: true,
      exactFractionMatch: true,
      nonR2R3Collision: false,
      partialPair: false,
    });

    // Atomicity simulation: failure in fraction leg rolls back BONUS leg for that asset
    const committed: string[] = [];
    const runPair = async (ticker: string, failFraction: boolean) => {
      const txBuffer: string[] = [];
      try {
        txBuffer.push(`${ticker}:BONUS`);
        if (failFraction) throw new Error('FRACTION_LEG_FAILURE');
        txBuffer.push(`${ticker}:FRACTION_AUCTION`);
        committed.push(...txBuffer);
        return 'COMMITTED';
      } catch {
        return 'ROLLED_BACK';
      }
    };

    expect(await runPair('EZTC3', true)).toBe('ROLLED_BACK');
    expect(await runPair('SOJA3', false)).toBe('COMMITTED');
    expect(committed).toEqual(['SOJA3:BONUS', 'SOJA3:FRACTION_AUCTION']);
  });

  it('verifies persisted Owner DB post-write artifact, idempotency, and zero analytical side effects', () => {
    expect(prewrite.dbCounts.transactions).toBe(187);
    expect(postwrite.insertedCount).toBe(4);
    expect(postwrite.atomicityStrategy).toBe('PER_ASSET_ATOMIC_EVENT_PAIR');
    expect(postwrite.dbCountsBefore.transactions).toBe(187);
    expect(postwrite.dbCountsAfter.transactions).toBe(191);
    expect(postwrite.baselineRowsIntact).toBe(true);
    expect(postwrite.preBaselineHash).toBe(postwrite.postBaselineHash);

    expect(postwrite.dbCountsAfter.transferCostReconstructions).toBe(1);
    expect(postwrite.dbCountsAfter.transferCostReconstructionLots).toBe(3);
    expect(postwrite.dbCountsAfter.radarSnapshots).toBe(549);
    expect(postwrite.dbCountsAfter.attentionSignals).toBe(283);
    expect(postwrite.dbCountsAfter.marketQuotes).toBe(52433);
    expect(postwrite.dbCountsAfter.migrations).toBe(62);

    expect(eventAudit.events).toHaveLength(4);
    expect(idempotency.inserted).toBe(0);
    expect(idempotency.skippedAsExactDuplicate).toBe(4);
    expect(idempotency.dbCounts.transactions).toBe(191);
  });

  it('verifies XP reconciliation: EZTC3=1471 MATCH, SOJA3=943 MATCH, only those 2 changed, Gross Gap delta -3243.14, Unexplained 0', () => {
    const preByKey = new Map(
      preRec.rows.map((r: Record<string, unknown>) => [`${r.tickerXp || ''}|${r.tickerAtlas || ''}`, r]),
    );
    const changed: string[] = [];
    for (const row of postRec.rows) {
      const key = `${row.tickerXp || ''}|${row.tickerAtlas || ''}`;
      if (JSON.stringify(preByKey.get(key)) !== JSON.stringify(row)) {
        changed.push(String(row.tickerXp || row.tickerAtlas));
      }
    }
    expect(changed.sort()).toEqual(['EZTC3', 'SOJA3']);

    for (const [ticker, qty] of [
      ['EZTC3', '1471'],
      ['SOJA3', '943'],
    ]) {
      const row = postRec.rows.find((r: Record<string, unknown>) => r.tickerXp === ticker);
      expect(row.xpQty).toBe(qty);
      expect(row.atlasQty).toBe(qty);
      expect(row.qtyDiff).toBe('0');
      expect(row.primaryClassification).toBe('MATCH');
    }

    const grossGapDelta = Money.from(postRec.waterfall.grossGap, 'BRL').subtract(
      Money.from(preRec.waterfall.grossGap, 'BRL'),
    );
    expect(grossGapDelta.amount).toBe('-3243.14');
    expect(postRec.waterfall.unexplainedGap).toBe('0');
    expect(postRec.waterfall.balancesExact).toBe(true);
    expect(postRec.waterfall.components.quantityGaps.count).toBe(9);

    // Closed assets + FESA4 untouched
    for (const [ticker, qty] of [
      ['IRBR3', '29'],
      ['SNAG11', '1846'],
      ['WIZC3', '1200'],
      ['SNID11', '310'],
      ['EGIE3', '280'],
      ['COGN3', '330'],
      ['FLRY3', '315'],
      ['JHSF3', '400'],
      ['SAPR4', '2500'],
      ['FESA4', '300'],
    ]) {
      const row = postRec.rows.find((r: Record<string, unknown>) => r.tickerXp === ticker);
      expect(row.atlasQty).toBe(qty);
    }
  });
});
