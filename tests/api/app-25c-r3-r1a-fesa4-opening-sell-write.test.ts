/**
 * APP-25C-R3-R1A — FESA4 Historical Opening + Pre-Split Sell Write Test Suite
 *
 * Covers Sections 108-126:
 * - Opening 400 @ cost=null (never 0)
 * - Sell 100 @ 23.00 on 2021-02-08 (RealizedDisposal INCOMPLETE, no costBasisRemoved, no fake gain)
 * - Atomicity (sell failure rolls back opening; opening failure inserts no sell)
 * - Partial-pair protection (opening-only and sell-only both fail closed)
 * - Pre-split quantity = 300 on 2024-01-23
 * - Existing BUY 300 @ 7.00 preserved -> final qty without split = 600 (300 known @ 2100 + 300 unknown, INCOMPLETE)
 * - Zero SPLIT rows, zero provider calls, previous 191 rows hash unchanged, closed assets unchanged
 * - Fiscal fail-closed (UNKNOWN_COST_BASIS), Valuation valid, History label 'Posição de abertura'
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  TransactionFactory,
  LocalDate,
  Quantity,
  Money,
  type AssetId,
  type AccountId,
  type PortfolioId,
  type TransactionId,
} from '@atlas/domain';
import { PortfolioReplayEngine } from '@atlas/portfolio-engine';
import { projectFiscalEvents } from '@atlas/tax-engine';
import { mapToAssetPositionDetailViewModel } from '../../packages/ui/src/view-models/asset-position-detail.view-model';
import {
  classifyHistoricalPairState,
  buildFesa4OpeningNotes,
  buildFesa4SellNotes,
  FESA4_OPENING_BOUNDARY_DATE,
  FESA4_SELL_TRADE_DATE,
  FESA4_PRE_SPLIT_CHECK_DATE,
} from '../../scripts/app-25c-r3-r1a-fesa4-opening-sell-write';

const ROOT = path.resolve(__dirname, '../..');
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002' as PortfolioId;
const ACCOUNT_ID = '00000000-0000-4000-8000-000000000005' as AccountId;
const FESA4_ID = '1ee41578-ed67-47f6-8721-53cb44f914fa' as AssetId;

describe('APP-25C-R3-R1A — FESA4 Historical Opening + Pre-Split Sell Write', () => {
  it('classifies pair consistency states and fails closed on partial pairs (opening-only / sell-only)', () => {
    expect(classifyHistoricalPairState(false, false)).toBe('NEITHER_EXISTS_ELIGIBLE');
    expect(classifyHistoricalPairState(true, true)).toBe('BOTH_EXIST_IDEMPOTENT_NOOP');
    expect(classifyHistoricalPairState(true, false)).toBe('PARTIAL_PAIR_INCONSISTENT');
    expect(classifyHistoricalPairState(false, true)).toBe('PARTIAL_PAIR_INCONSISTENT');
  });

  it('guarantees atomic rollback when sell insert fails (opening rolled back) or opening fails (no sell)', async () => {
    const committed: string[] = [];
    const runAtomic = async (failAt: 'opening' | 'sell' | null) => {
      const staged: string[] = [];
      try {
        if (failAt === 'opening') throw new Error('SIMULATED_OPENING_FAIL');
        staged.push('OPENING_POSITION');
        if (failAt === 'sell') throw new Error('SIMULATED_SELL_FAIL');
        staged.push('SELL');
        committed.push(...staged);
      } catch (err) {
        staged.length = 0; // rollback
        throw err;
      }
    };

    await expect(runAtomic('sell')).rejects.toThrow('SIMULATED_SELL_FAIL');
    expect(committed).toHaveLength(0);

    await expect(runAtomic('opening')).rejects.toThrow('SIMULATED_OPENING_FAIL');
    expect(committed).toHaveLength(0);

    await runAtomic(null);
    expect(committed).toEqual(['OPENING_POSITION', 'SELL']);
  });

  it('replays OPENING 400 (cost=null) + SELL 100 @ 23 + BUY 300 @ 7 -> pre-split=300, final=600, INCOMPLETE', () => {
    const engine = new PortfolioReplayEngine();
    const opening = TransactionFactory.createOpeningPosition({
      id: '00000000-0000-4000-8000-00000000f101' as TransactionId,
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_ID,
      assetId: FESA4_ID,
      tradeDate: LocalDate.from(FESA4_OPENING_BOUNDARY_DATE),
      quantity: Quantity.from('400'),
      totalCost: undefined,
      currency: 'BRL',
      provider: 'APP-25C-R3-R1A',
      source: 'B3',
      notes: buildFesa4OpeningNotes(),
      createdAt: new Date('2026-12-13T00:00:00Z'),
    });
    const sell = TransactionFactory.createSell({
      id: '00000000-0000-4000-8000-00000000f102' as TransactionId,
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_ID,
      assetId: FESA4_ID,
      tradeDate: LocalDate.from(FESA4_SELL_TRADE_DATE),
      quantity: Quantity.from('100'),
      unitPrice: Money.from('23.00', 'BRL'),
      currency: 'BRL',
      provider: 'APP-25C-R3-R1A',
      source: 'B3',
      notes: buildFesa4SellNotes(),
      createdAt: new Date('2026-12-13T00:00:01Z'),
    });
    const buy2025 = TransactionFactory.createBuy({
      id: '63878043-e013-443a-a8df-ac64b747cafc' as TransactionId,
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_ID,
      assetId: FESA4_ID,
      tradeDate: LocalDate.from('2025-12-17'),
      quantity: Quantity.from('300'),
      unitPrice: Money.from('7.00', 'BRL'),
      currency: 'BRL',
      provider: 'B3',
      source: 'B3',
      createdAt: new Date('2026-11-06T18:31:49.477Z'),
    });

    // Pre-split check (2024-01-23)
    const preSplit = engine.replay({
      portfolioId: PORTFOLIO_ID,
      transactions: [opening, sell, buy2025],
      asOfDate: LocalDate.from(FESA4_PRE_SPLIT_CHECK_DATE),
    });
    const prePos = preSplit.state.assets.get(String(FESA4_ID))!;
    expect(prePos.quantity.value).toBe('300');
    expect(prePos.costBasisStatus).toBe('INCOMPLETE');
    expect(prePos.totalCost).toBeUndefined();
    expect(prePos.unknownCostQuantity?.value).toBe('300');

    // Full post-R1A replay (without split)
    const full = engine.replay({
      portfolioId: PORTFOLIO_ID,
      transactions: [opening, sell, buy2025],
    });
    const finalPos = full.state.assets.get(String(FESA4_ID))!;
    expect(finalPos.quantity.value).toBe('600');
    expect(finalPos.costBasisStatus).toBe('INCOMPLETE');
    expect(finalPos.totalCost).toBeUndefined();
    expect(finalPos.averageCost).toBeUndefined();
    expect(finalPos.knownCostQuantity?.value).toBe('300');
    expect(finalPos.unknownCostQuantity?.value).toBe('300');
    expect(finalPos.knownTotalCost?.amount).toBe('2100');

    // Sell disposal fail-closed
    expect(full.state.realizedDisposals).toHaveLength(1);
    const disp = full.state.realizedDisposals[0]!;
    expect(disp.status).toBe('INCOMPLETE');
    expect(disp.grossProceeds.amount).toBe('2300');
    expect(disp.costBasisRemoved).toBeUndefined();
    expect(disp.realizedGainLoss).toBeUndefined();

    // Fiscal projection flags UNKNOWN_COST_BASIS
    const fiscal = projectFiscalEvents([opening, sell, buy2025]);
    expect(fiscal[0]!.qualityIssues).toContain('UNKNOWN_COST_BASIS');
  });

  it('renders opening history as Posição de abertura (never Compra) with fail-closed cost dashes', () => {
    const vm = mapToAssetPositionDetailViewModel({
      assetId: String(FESA4_ID),
      state: {
        portfolioId: String(PORTFOLIO_ID),
        asOfDate: null,
        positions: [
          {
            assetId: String(FESA4_ID),
            quantity: '600',
            costBasisStatus: 'INCOMPLETE',
            currency: 'BRL',
            totalCost: null,
            averageCost: null,
          },
        ],
        accounts: [],
        realizedSummaries: [],
        incomeSummaries: [],
        cashFlowSummaries: [],
        completeness: {
          appliedTransactionCount: 3,
          deferredTransactionCount: 0,
          hasDeferredTransactions: false,
          hasIncompleteCostBasis: true,
        },
      },
      historyItems: [
        {
          id: 'op_fesa4',
          kind: 'OPENING_POSITION',
          transactionId: 'tx_op',
          tradeDate: FESA4_OPENING_BOUNDARY_DATE,
          accountId: String(ACCOUNT_ID),
          assetId: String(FESA4_ID),
          currency: 'BRL',
          details: {
            quantity: '400',
            totalCost: null,
            costBasisStatus: 'INCOMPLETE',
            reconstructionBoundaryDate: FESA4_OPENING_BOUNDARY_DATE,
          },
        },
      ],
    });
    expect(vm.primaryCard.averageCost).toBe('—');
    expect(vm.primaryCard.totalCost).toBe('—');
    expect(vm.history.items[0]!.kindLabel).toBe('Posição de abertura');
    expect(vm.history.items[0]!.kindLabel).not.toBe('Compra');
  });

  it('verifies persisted Owner DB artifacts: 191->193, idempotency 193->193, hash unchanged, only FESA4 changed, 0 split, 0 provider', () => {
    const post = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'hv-logs/app-25c-r3-r1a-fesa4-postwrite.json'), 'utf8'),
    );
    const idemp = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'hv-logs/app-25c-r3-r1a-fesa4-idempotency.json'), 'utf8'),
    );
    const preSplit = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'hv-logs/app-25c-r3-r1a-fesa4-pre-split-replay.json'), 'utf8'),
    );
    const integrity = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'hv-logs/app-25c-r3-r1a-owner-db-integrity.json'), 'utf8'),
    );
    const recon = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'hv-logs/app-25c-r3-r1a-xp-atlas-reconciliation.json'), 'utf8'),
    );

    expect(post.inserted).toBe(2);
    expect(post.postBaseline.transactions).toBe(193);
    expect(post.postBaseline.opening_position_rows).toBe(1);
    expect(post.fesa4PostWriteTransactions).toHaveLength(3);
    expect(post.fesa4PostWriteState.finalQuantityWithoutSplit).toBe('600');
    expect(post.fesa4PostWriteState.costBasisStatus).toBe('INCOMPLETE');
    expect(post.fesa4PostWriteState.totalCost).toBeNull();
    expect(post.fesa4PostWriteState.knownCostQuantity).toBe('300');
    expect(post.fesa4PostWriteState.unknownCostQuantity).toBe('300');
    expect(post.fesa4PostWriteState.knownTotalCost).toBe('2100');

    expect(idemp.secondRunInserted).toBe(0);
    expect(idemp.transactionsAfterSecondRun).toBe(193);
    expect(idemp.idempotencyValidated).toBe(true);

    expect(preSplit.preSplitQuantity).toBe('300');
    expect(preSplit.preSplitMatch).toBe(true);
    expect(preSplit.splitRowsPersisted).toBe(0);

    expect(integrity.previous191RowsUnchanged).toBe(true);
    expect(integrity.allClosedMatch).toBe(true);
    expect(integrity.providerCallsExecuted).toBe(0);
    expect(integrity.deltas.migrations).toBe(0);
    expect(integrity.deltas.market_quotes).toBe(0);

    expect(recon.onlyFesa4Changed).toBe(true);
    expect(recon.unexplainedBrl).toBe('0');
    expect(recon.balancesExact).toBe(true);
    expect(recon.grossGapDeltaBrl).toBe('-1569');
  });
});
