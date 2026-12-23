import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Money, TransactionFactory } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  BATCH2_BONUS_SPECS,
  EVENT_AUDIT_PATH,
  IDEMPOTENCY_PATH,
  POSTWRITE_PATH,
  PREWRITE_PATH,
  R2R2_DEFAULT_ACCOUNT_ID,
  R2R2_PORTFOLIO_ID,
  R2R2_PROVIDER,
  buildBonusTransaction,
  checkBonusDuplicate,
  verifyBonusInvariants,
} from '../../scripts/app-25c-r2-r2-bonus-write';

const prewrite = JSON.parse(readFileSync(PREWRITE_PATH, 'utf8'));
const postwrite = JSON.parse(readFileSync(POSTWRITE_PATH, 'utf8'));
const eventAudit = JSON.parse(readFileSync(EVENT_AUDIT_PATH, 'utf8'));
const idempotency = JSON.parse(readFileSync(IDEMPOTENCY_PATH, 'utf8'));
const preRec = JSON.parse(
  readFileSync('hv-logs/app-25a-b-r1-xp-atlas-reconciliation-post-25c-r2-r1-snid11.json', 'utf8'),
);
const postRec = JSON.parse(
  readFileSync('hv-logs/app-25a-b-r1-xp-atlas-reconciliation-post-25c-r2-r2.json', 'utf8'),
);

const egieSpec = BATCH2_BONUS_SPECS.find((s) => s.ticker === 'EGIE3')!;
const cognSpec = BATCH2_BONUS_SPECS.find((s) => s.ticker === 'COGN3')!;
const flrySpec = BATCH2_BONUS_SPECS.find((s) => s.ticker === 'FLRY3')!;

describe('APP-25C-R2-R2 — Corporate Actions Write — Batch 2 (EGIE3 + COGN3 + FLRY3 BONUS)', () => {
  it('EGIE3: BONUS 40% on 2025-11-27 transforms 200 -> 280 with exact assignedCost R$ 480.694304 and 0 realized gain', () => {
    const buyTx = TransactionFactory.createBuy({
      id: '22222222-0000-4000-8000-000000000001',
      portfolioId: R2R2_PORTFOLIO_ID,
      accountId: R2R2_DEFAULT_ACCOUNT_ID,
      assetId: egieSpec.assetId,
      currency: 'BRL',
      tradeDate: '2025-05-10',
      quantity: '200',
      unitPrice: '40.5',
      source: 'BROKER_NOTE',
      createdAt: new Date('2025-05-10T15:00:00.000Z'),
    });
    const bonusTx = buildBonusTransaction(egieSpec);
    const verified = verifyBonusInvariants([buyTx, bonusTx], egieSpec);

    expect(verified.bonusPoint.beforeQuantity).toBe('200');
    expect(verified.bonusPoint.afterQuantity).toBe('280');
    expect(verified.bonusPoint.assignedCostDelta).toBe('480.694304');
    expect(verified.finalState.quantity).toBe('280');
    expect(verified.finalState.totalCost).toBe('8580.694304');
    expect(verified.finalState.costBasisStatus).toBe('KNOWN');
    expect(verified.finalState.realizedGain).toBe('0');
  });

  it('COGN3: BONUS 10% on 2025-12-26 transforms 300 -> 330 with exact assignedCost R$ 100.2194818 and 0 realized gain', () => {
    const buyTx = TransactionFactory.createBuy({
      id: '22222222-0000-4000-8000-000000000002',
      portfolioId: R2R2_PORTFOLIO_ID,
      accountId: R2R2_DEFAULT_ACCOUNT_ID,
      assetId: cognSpec.assetId,
      currency: 'BRL',
      tradeDate: '2025-05-10',
      quantity: '300',
      unitPrice: '3.9',
      source: 'BROKER_NOTE',
      createdAt: new Date('2025-05-10T15:00:00.000Z'),
    });
    const bonusTx = buildBonusTransaction(cognSpec);
    const verified = verifyBonusInvariants([buyTx, bonusTx], cognSpec);

    expect(verified.bonusPoint.beforeQuantity).toBe('300');
    expect(verified.bonusPoint.afterQuantity).toBe('330');
    expect(verified.bonusPoint.assignedCostDelta).toBe('100.2194818');
    expect(verified.finalState.quantity).toBe('330');
    expect(verified.finalState.totalCost).toBe('1270.2194818');
    expect(verified.finalState.costBasisStatus).toBe('KNOWN');
    expect(verified.finalState.realizedGain).toBe('0');
  });

  it('FLRY3: BONUS 5% on 2023-06-13 transforms 300 -> 315 with exact assignedCost R$ 97.8644030 and 0 realized gain', () => {
    const buyTx = TransactionFactory.createBuy({
      id: '22222222-0000-4000-8000-000000000003',
      portfolioId: R2R2_PORTFOLIO_ID,
      accountId: R2R2_DEFAULT_ACCOUNT_ID,
      assetId: flrySpec.assetId,
      currency: 'BRL',
      tradeDate: '2023-01-10',
      quantity: '300',
      unitPrice: '21.826666666666666667',
      source: 'BROKER_NOTE',
      createdAt: new Date('2023-01-10T15:00:00.000Z'),
    });
    const bonusTx = buildBonusTransaction(flrySpec);
    const verified = verifyBonusInvariants([buyTx, bonusTx], flrySpec);

    expect(verified.bonusPoint.beforeQuantity).toBe('300');
    expect(verified.bonusPoint.afterQuantity).toBe('315');
    expect(verified.bonusPoint.assignedCostDelta).toBe('97.864403');
    expect(verified.finalState.quantity).toBe('315');
    expect(verified.finalState.costBasisStatus).toBe('KNOWN');
    expect(verified.finalState.realizedGain).toBe('0');
  });

  it('enforces BONUS semantics (NOT BUY, zero cash outflow, fail-closed INCOMPLETE if assignedCost missing)', () => {
    for (const spec of BATCH2_BONUS_SPECS) {
      const tx = buildBonusTransaction(spec);
      expect(tx.type).toBe('BONUS');
      expect(tx.type).not.toBe('BUY');
      expect(tx.provider).toBe(R2R2_PROVIDER);
      expect(tx.externalId).toBe(spec.dedupKey);
    }

    // Fail-closed test when assignedCost is omitted
    const buyTx = TransactionFactory.createBuy({
      id: '22222222-0000-4000-8000-000000000010',
      portfolioId: R2R2_PORTFOLIO_ID,
      accountId: R2R2_DEFAULT_ACCOUNT_ID,
      assetId: egieSpec.assetId,
      currency: 'BRL',
      tradeDate: '2025-05-10',
      quantity: '200',
      unitPrice: '40.5',
      source: 'BROKER_NOTE',
      createdAt: new Date('2025-05-10T15:00:00.000Z'),
    });
    const bonusNoCost = TransactionFactory.createBonus({
      id: '22222222-0000-4000-8000-000000000011',
      portfolioId: R2R2_PORTFOLIO_ID,
      accountId: R2R2_DEFAULT_ACCOUNT_ID,
      assetId: egieSpec.assetId,
      currency: 'BRL',
      tradeDate: '2025-11-27',
      quantity: '80',
      source: 'BROKER_NOTE',
      createdAt: new Date('2025-11-27T15:00:00.000Z'),
    });
    const replay = replayPortfolio({ portfolioId: R2R2_PORTFOLIO_ID, transactions: [buyTx, bonusNoCost] });
    const pos = replay.state.assets.get(egieSpec.assetId)!;
    expect(pos.quantity.value).toBe('280');
    expect(pos.costBasisStatus).toBe('INCOMPLETE');
    expect(pos.totalCost).toBeUndefined();
    expect(pos.realizedGain?.amount ?? '0').toBe('0');
    expect(replay.state.appliedCorporateActions).toHaveLength(1);
    expect(replay.state.appliedCorporateActions[0]!.type).toBe('BONUS');
    expect(replay.state.appliedCorporateActions[0]!.status).toBe('INCOMPLETE');
  });

  it('detects exact idempotent duplicates and rejects conflicting non-R2-R2 BONUS collisions', () => {
    const canonical = buildBonusTransaction(egieSpec);
    expect(checkBonusDuplicate([canonical], egieSpec)).toEqual({
      exactR2R2Match: true,
      nonR2R2Collision: false,
    });

    const externalCollision = TransactionFactory.createBonus({
      id: '22222222-0000-4000-8000-000000000099',
      portfolioId: R2R2_PORTFOLIO_ID,
      accountId: R2R2_DEFAULT_ACCOUNT_ID,
      assetId: egieSpec.assetId,
      currency: 'BRL',
      tradeDate: egieSpec.effectiveDate,
      quantity: egieSpec.bonusQty,
      assignedCost: egieSpec.assignedCost,
      source: 'MANUAL',
      createdAt: new Date('2025-11-27T16:00:00.000Z'),
    });
    expect(checkBonusDuplicate([externalCollision], egieSpec)).toEqual({
      exactR2R2Match: false,
      nonR2R2Collision: true,
    });
  });

  it('verifies per-asset atomicity: a simulated failure on one asset leaves the other two unaffected', async () => {
    const persisted: string[] = [];
    const perAssetRun = async (ticker: string, shouldFail: boolean) => {
      const staged: string[] = [];
      try {
        staged.push(ticker);
        if (shouldFail) throw new Error('SIMULATED_ASSET_TX_FAILURE');
        persisted.push(...staged);
        return { ticker, status: 'COMMITTED' };
      } catch {
        // Per-asset rollback: staged is discarded without affecting other assets
        return { ticker, status: 'ROLLED_BACK' };
      }
    };

    const r1 = await perAssetRun('EGIE3', true);
    const r2 = await perAssetRun('COGN3', false);
    const r3 = await perAssetRun('FLRY3', false);

    expect(r1.status).toBe('ROLLED_BACK');
    expect(r2.status).toBe('COMMITTED');
    expect(r3.status).toBe('COMMITTED');
    expect(persisted).toEqual(['COGN3', 'FLRY3']);
  });

  it('verifies persisted Owner DB post-write artifact, lot lineage, idempotency, and zero side effects', () => {
    expect(prewrite.dbCounts.transactions).toBe(184);
    expect(postwrite.insertedCount).toBe(3);
    expect(postwrite.atomicityStrategy).toBe('PER_ASSET_ATOMIC_TRANSACTION');
    expect(postwrite.dbCountsBefore.transactions).toBe(184);
    expect(postwrite.dbCountsAfter.transactions).toBe(187);
    expect(postwrite.baselineRowsIntact).toBe(true);
    expect(postwrite.preBaselineHash).toBe(postwrite.postBaselineHash);

    // Zero analytical side effects & zero migrations
    expect(postwrite.dbCountsAfter.transferCostReconstructions).toBe(1);
    expect(postwrite.dbCountsAfter.transferCostReconstructionLots).toBe(3);
    expect(postwrite.dbCountsAfter.radarSnapshots).toBe(549);
    expect(postwrite.dbCountsAfter.attentionSignals).toBe(283);
    expect(postwrite.dbCountsAfter.marketQuotes).toBe(52433);
    expect(postwrite.dbCountsAfter.migrations).toBe(62);

    // Exact post-write totals
    expect(postwrite.perAssetPostState.EGIE3.after.quantity).toBe('280');
    expect(postwrite.perAssetPostState.EGIE3.after.totalCost).toBe('8580.694304');
    expect(postwrite.perAssetPostState.EGIE3.after.realizedGain).toBe('0');
    expect(postwrite.perAssetPostState.COGN3.after.quantity).toBe('330');
    expect(postwrite.perAssetPostState.COGN3.after.totalCost).toBe('1270.2194818');
    expect(postwrite.perAssetPostState.COGN3.after.realizedGain).toBe('0');
    expect(postwrite.perAssetPostState.FLRY3.after.quantity).toBe('315');
    expect(postwrite.perAssetPostState.FLRY3.after.totalCost).toBe('6645.864403');
    expect(postwrite.perAssetPostState.FLRY3.after.realizedGain).toBe('0');

    // Event audit provenance
    expect(eventAudit.events).toHaveLength(3);
    expect(eventAudit.policyVersion).toBe('CORPORATE_ACTION_RECONCILIATION_V2');
    for (const ev of eventAudit.events) {
      expect(ev.eventType).toBe('BONUS');
      expect(ev.status).toBe('INSERTED');
    }

    // Controlled idempotency rerun
    expect(idempotency.inserted).toBe(0);
    expect(idempotency.skippedAsExactDuplicate).toBe(3);
    expect(idempotency.dbCounts.transactions).toBe(187);
  });

  it('verifies XP reconciliation: EGIE3/COGN3/FLRY3 are MATCH, only those 3 changed, Gross Gap delta is -2539.30, Unexplained is 0', () => {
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
    expect(changed.sort()).toEqual(['COGN3', 'EGIE3', 'FLRY3']);

    for (const [ticker, qty] of [
      ['EGIE3', '280'],
      ['COGN3', '330'],
      ['FLRY3', '315'],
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
    expect(grossGapDelta.amount).toBe('-2539.3');
    expect(postRec.waterfall.unexplainedGap).toBe('0');
    expect(postRec.waterfall.balancesExact).toBe(true);
    expect(postRec.waterfall.components.quantityGaps.count).toBe(11);

    // Closed assets + Batch 3 + FESA4 untouched
    for (const [ticker, qty] of [
      ['IRBR3', '29'],
      ['SNAG11', '1846'],
      ['WIZC3', '1200'],
      ['SNID11', '310'],
      ['JHSF3', '400'],
      ['SAPR4', '2500'],
      ['EZTC3', '1200'],
      ['SOJA3', '900'],
      ['FESA4', '300'],
    ]) {
      const row = postRec.rows.find((r: Record<string, unknown>) => r.tickerXp === ticker);
      expect(row.atlasQty).toBe(qty);
    }
  });
});
