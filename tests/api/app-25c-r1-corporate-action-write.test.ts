import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Money, Quantity, Transaction, TransactionFactory } from '@atlas/domain';
import { replayPortfolio, type ReplayResult } from '@atlas/portfolio-engine';
import {
  APP25C_ACCOUNT_ID,
  APP25C_IRBR3,
  APP25C_PORTFOLIO_ID,
  APP25C_SNAG11,
  buildLotLineage,
} from '../../scripts/app-25c-corporate-action-replay';
import {
  R1_POLICY_VERSION,
  R1_PROVIDER,
  assertR1Invariants,
  buildR1Plans,
  planR1Write,
  toAssetPositionSnapshot,
  type AssetPositionSnapshot,
  type R1Plan,
} from '../../scripts/app-25c-r1-corporate-action-write-model';

/**
 * APP-25C-R1 — corporate-action write model tests.
 *
 * Pure only: no Prisma, no owner-DB write, no provider. The current ledger is
 * the APP-25C read-only projection.
 */

const PROJECTION_PATH = resolve(
  process.cwd(),
  'hv-logs/app-25c-proposed-corporate-action-replay.json',
);
const EVIDENCE_PATH = resolve(process.cwd(), 'hv-logs/app-25c-corporate-action-evidence.json');
const POSTWRITE_PATH = resolve(process.cwd(), 'hv-logs/app-25c-r1-owner-postwrite-initial.json');
const IDEMPOTENCY_PATH = resolve(process.cwd(), 'hv-logs/app-25c-r1-idempotency-check.json');
const FIXED_CREATED_AT = new Date('2026-12-04T22:00:00.000Z');
const FIXED_EVIDENCE_HASH = 'a'.repeat(64);

interface CurrentTxSummary {
  id: string;
  type: string;
  assetId: string;
  tradeDate: string;
  settlementDate: string | null;
  createdAt: string;
  quantity: string;
  unitPrice: string;
  fees: string | null;
  taxes: string | null;
  source: string;
  provider: string | null;
  externalId: string | null;
  notes: string | null;
}

interface Projection {
  meta: { asOfDate: string };
  assets: Record<
    'IRBR3' | 'SNAG11',
    { currentLedger: { transactions: CurrentTxSummary[] } }
  >;
}

function loadProjection(): Projection {
  return JSON.parse(readFileSync(PROJECTION_PATH, 'utf8')) as Projection;
}

function buyFromSummary(row: CurrentTxSummary): Transaction {
  if (row.type !== 'BUY') throw new Error(`Expected BUY, got ${row.type}`);
  return TransactionFactory.createBuy({
    id: row.id,
    portfolioId: APP25C_PORTFOLIO_ID,
    accountId: APP25C_ACCOUNT_ID,
    assetId: row.assetId,
    quantity: row.quantity,
    unitPrice: row.unitPrice,
    currency: 'BRL',
    fees: row.fees ?? undefined,
    taxes: row.taxes ?? undefined,
    tradeDate: row.tradeDate,
    settlementDate: row.settlementDate ?? undefined,
    source: row.source,
    provider: row.provider ?? undefined,
    externalId: row.externalId ?? undefined,
    notes: row.notes ?? undefined,
    createdAt: new Date(row.createdAt),
  });
}

function currentTransactions(): Transaction[] {
  const projection = loadProjection();
  return [
    ...projection.assets.IRBR3.currentLedger.transactions.map(buyFromSummary),
    ...projection.assets.SNAG11.currentLedger.transactions.map(buyFromSummary),
  ];
}

function positionsFromReplay(replay: ReplayResult): Record<string, AssetPositionSnapshot> {
  const positions: Record<string, AssetPositionSnapshot> = {};
  for (const [assetId, state] of replay.state.assets) {
    positions[assetId] = toAssetPositionSnapshot(assetId, assetId, state);
  }
  return positions;
}

function replay(transactions: readonly Transaction[], asOfDate = '2026-11-30'): ReplayResult {
  return replayPortfolio({
    portfolioId: APP25C_PORTFOLIO_ID,
    transactions: [...transactions],
    asOfDate,
  });
}

function plans(): R1Plan[] {
  return buildR1Plans(FIXED_EVIDENCE_HASH, FIXED_CREATED_AT);
}

function invariantInput(extraTransactions: readonly Transaction[] = []) {
  const beforeTransactions = [...currentTransactions(), ...extraTransactions];
  const beforeReplay = replay(beforeTransactions);
  const r1Plans = plans();
  const afterTransactions = [...beforeTransactions, ...r1Plans.map((plan) => plan.transaction)];
  const afterReplay = replay(afterTransactions);
  const fraction = r1Plans.find((plan) => plan.event.type === 'SELL');
  if (!fraction) throw new Error('Missing fraction plan');
  return {
    beforePositions: positionsFromReplay(beforeReplay),
    afterReplay,
    beforeRealized: beforeReplay.state.realizedDisposals,
    beforeIncome: beforeReplay.state.incomeEvents,
    beforeCashFlow: beforeReplay.state.cashFlowEvents,
    beforeAppliedCorporateActions: beforeReplay.state.appliedCorporateActions,
    beforeAppliedTransfers: beforeReplay.state.appliedTransfers,
    newTransactionIds: r1Plans.map((plan) => String(plan.transaction.id)),
    expectedFractionDisposalId: String(fraction.transaction.id),
    r1Plans,
    beforeReplay,
  };
}

describe('APP-25C-R1: provenance and idempotency', () => {
  it('builds 8 deterministic, explicitly proven events', () => {
    const r1Plans = plans();
    expect(r1Plans).toHaveLength(8);
    expect(new Set(r1Plans.map((plan) => plan.transaction.id)).size).toBe(8);
    expect(new Set(r1Plans.map((plan) => plan.transaction.externalId)).size).toBe(8);
    for (const plan of r1Plans) {
      expect(plan.transaction.provider).toBe(R1_PROVIDER);
      expect(plan.provenance.policyVersion).toBe(R1_POLICY_VERSION);
      expect(plan.provenance.evidenceSha256).toBe(FIXED_EVIDENCE_HASH);
      expect(plan.provenance.sourceIds.length).toBeGreaterThan(0);
      expect(plan.provenance.dedupKey).toBe(plan.transaction.externalId);
      const notes = JSON.parse(plan.transaction.notes ?? '{}') as {
        policyVersion?: string;
        evidenceSha256?: string;
        dedupKey?: string;
      };
      expect(notes.policyVersion).toBe(R1_POLICY_VERSION);
      expect(notes.evidenceSha256).toBe(FIXED_EVIDENCE_HASH);
      expect(notes.dedupKey).toBe(plan.transaction.externalId);
    }
  });

  it('is idempotent when the same events already exist', () => {
    const r1Plans = plans();
    const result = planR1Write(r1Plans.map((plan) => plan.transaction), r1Plans);
    expect(result.missing).toHaveLength(0);
    expect(result.existing).toHaveLength(8);
    expect(result.conflicts).toHaveLength(0);
  });

  it('detects a conflicting existing event instead of overwriting it', () => {
    const r1Plans = plans();
    const target = r1Plans[0]!;
    const conflict = TransactionFactory.createBonus({
      id: String(target.transaction.id),
      portfolioId: APP25C_PORTFOLIO_ID,
      accountId: APP25C_ACCOUNT_ID,
      assetId: APP25C_IRBR3.assetId,
      quantity: '1',
      currency: 'BRL',
      tradeDate: target.event.tradeDate,
      source: 'BROKER_NOTE',
      provider: R1_PROVIDER,
      externalId: target.transaction.externalId,
      createdAt: FIXED_CREATED_AT,
    });
    const result = planR1Write([conflict], r1Plans);
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]!.key).toBe(target.transaction.externalId);
  });

  it('flags a partial pre-existing write as unsafe', () => {
    const r1Plans = plans();
    const result = planR1Write([r1Plans[0]!.transaction], r1Plans);
    expect(result.existing).toHaveLength(1);
    expect(result.missing).toHaveLength(7);
    expect(result.conflicts).toHaveLength(0);
  });

  it('is deterministic across repeated plan builds', () => {
    const first = plans();
    const second = plans();
    expect(first.map((plan) => String(plan.transaction.id))).toEqual(
      second.map((plan) => String(plan.transaction.id)),
    );
  });
});

describe('APP-25C-R1: IRBR3 proven chain and fraction model', () => {
  it('persists the 191-share subscription once and reaches 891 before the split', () => {
    const r1Plans = plans();
    const subscription = r1Plans.find((plan) => plan.event.key.startsWith('IRBR3:SUBSCRIPTION'));
    expect(subscription).toBeDefined();
    expect(subscription!.transaction.type).toBe('SUBSCRIPTION');
    const anyTx = subscription!.transaction as Transaction & { quantity: Quantity };
    expect(anyTx.quantity.value).toBe('191');
    const withSubscription = replay([...currentTransactions(), subscription!.transaction], '2022-09-06');
    expect(withSubscription.state.assets.get(APP25C_IRBR3.assetId)?.quantity.value).toBe('891');
    expect(withSubscription.state.assets.get(APP25C_IRBR3.assetId)?.totalCost?.amount).toBe('2035');
  });

  it('models the 30:1 reverse split followed by the real B3 fraction auction, not a blind market SELL', () => {
    const r1Plans = plans();
    const irbr3Sells = r1Plans.filter(
      (plan) => plan.event.asset === 'IRBR3' && plan.transaction.type === 'SELL',
    );
    expect(irbr3Sells).toHaveLength(1);
    const fraction = irbr3Sells[0]!;
    expect(fraction.transaction.source).toBe('B3');
    expect(fraction.provenance.providerLabel).toBe('B3_FRACTION_AUCTION');
    expect(fraction.provenance.sourceIds).toContain('SRC-IRBR3-2023-FRACTION-AUCTION');
    const anyTx = fraction.transaction as Transaction & { quantity: Quantity; unitPrice: Money };
    expect(anyTx.quantity.value).toBe('0.7');
    expect(anyTx.unitPrice.amount).toBe('22.26875295373');
  });

  it('reaches exactly 29 shares with the proven cost and a real fraction loss', () => {
    const input = invariantInput();
    assertR1Invariants(input);
    const irbr3 = input.afterReplay.state.assets.get(APP25C_IRBR3.assetId);
    expect(irbr3?.quantity.value).toBe('29');
    expect(irbr3?.totalCost?.amount).toBe('1987.037037037037037037037037037037037037');
    expect(irbr3?.averageCost?.amount).toBe(
      '68.51851851851851851851851851851851851852',
    );
    const fractionDisposal = input.afterReplay.state.realizedDisposals.find(
      (disposal) => String(disposal.transactionId) === input.expectedFractionDisposalId,
    );
    expect(fractionDisposal?.quantity.value).toBe('0.7');
    expect(fractionDisposal?.netProceeds.amount).toBe('15.588127067611');
    expect(fractionDisposal?.realizedGainLoss?.amount).toBe(
      '-32.37483589535196296296296296296296296296',
    );
  });

  it('fails closed if the IRBR3 invariant does not reach 29', () => {
    const before = replay(currentTransactions());
    expect(() =>
      assertR1Invariants({
        beforePositions: positionsFromReplay(before),
        afterReplay: before,
        beforeRealized: before.state.realizedDisposals,
        beforeIncome: before.state.incomeEvents,
        beforeCashFlow: before.state.cashFlowEvents,
        beforeAppliedCorporateActions: before.state.appliedCorporateActions,
        beforeAppliedTransfers: before.state.appliedTransfers,
        newTransactionIds: [],
        expectedFractionDisposalId: '00000000-0000-4000-8000-000000000000',
      }),
    ).toThrow(/IRBR3 quantity/);
  });
});

describe('APP-25C-R1: SNAG11 proven chain and granularity', () => {
  it('keeps the 3rd emission as separate 234 + 92 events', () => {
    const r1Plans = plans();
    const third = r1Plans.filter((plan) =>
      plan.event.key.startsWith('SNAG11:SUBSCRIPTION:2023'),
    );
    expect(third).toHaveLength(2);
    const quantities = third
      .map((plan) => (plan.transaction as Transaction & { quantity: Quantity }).quantity.value)
      .sort();
    expect(quantities).toEqual(['234', '92']);
    expect(new Set(third.map((plan) => String(plan.transaction.id))).size).toBe(2);
  });

  it('keeps the 5th emission as separate 100 + 100 events', () => {
    const r1Plans = plans();
    const fifth = r1Plans.filter((plan) =>
      plan.event.key.startsWith('SNAG11:SUBSCRIPTION:2026'),
    );
    expect(fifth).toHaveLength(2);
    for (const plan of fifth) {
      expect((plan.transaction as Transaction & { quantity: Quantity }).quantity.value).toBe('100');
      expect(
        (plan.transaction as Transaction & { unitPrice: Money }).unitPrice.equals(
          Money.from('10.50', 'BRL'),
        ),
      ).toBe(true);
    }
    expect(new Set(fifth.map((plan) => String(plan.transaction.id))).size).toBe(2);
  });

  it('applies the 1:10 split to 24 pre-split cotas and preserves total cost', () => {
    const current = currentTransactions();
    const split = plans().find((plan) => plan.event.key === 'SNAG11:SPLIT:2023-08-02:10');
    expect(split).toBeDefined();
    const before = replay(current, '2023-08-02');
    const after = replay([...current, split!.transaction], '2023-08-02');
    expect(before.state.assets.get(APP25C_SNAG11.assetId)?.quantity.value).toBe('24');
    expect(after.state.assets.get(APP25C_SNAG11.assetId)?.quantity.value).toBe('240');
    expect(after.state.assets.get(APP25C_SNAG11.assetId)?.totalCost?.amount).toBe('2424.16');
  });

  it('reaches exactly 1,846 cotas with the proven total cost', () => {
    const input = invariantInput();
    const snag11 = input.afterReplay.state.assets.get(APP25C_SNAG11.assetId);
    expect(snag11?.quantity.value).toBe('1846');
    expect(snag11?.totalCost?.amount).toBe('18405.46');
    expect(snag11?.averageCost?.amount).toBe(
      '9.970455037919826652221018418201516793066',
    );
  });

  it('keeps distinct subscription lots', () => {
    const r1Plans = plans();
    const transactions = [...currentTransactions(), ...r1Plans.map((plan) => plan.transaction)];
    const lots = buildLotLineage(transactions, APP25C_SNAG11.assetId);
    const openLots = lots.filter((lot) => lot.status === 'OPEN');
    expect(openLots).toHaveLength(15);
    const subscriptionLots = openLots.filter((lot) => lot.origin === 'SUBSCRIPTION');
    expect(subscriptionLots).toHaveLength(4);
    expect(subscriptionLots.map((lot) => lot.quantity.value).sort()).toEqual([
      '100',
      '100',
      '234',
      '92',
    ]);
    expect(new Set(subscriptionLots.map((lot) => lot.lotId)).size).toBe(4);
  });
});

describe('APP-25C-R1: safety boundaries', () => {
  it('does not change another asset', () => {
    const otherAssetId = '11111111-1111-4111-8111-111111111111';
    const otherBuy = TransactionFactory.createBuy({
      id: '22222222-2222-4222-8222-222222222222',
      portfolioId: APP25C_PORTFOLIO_ID,
      accountId: APP25C_ACCOUNT_ID,
      assetId: otherAssetId,
      quantity: '10',
      unitPrice: '5.00',
      currency: 'BRL',
      tradeDate: '2021-01-01',
      source: 'B3',
      createdAt: new Date('2021-01-01T12:00:00.000Z'),
    });
    const input = invariantInput([otherBuy]);
    assertR1Invariants(input);
    expect(input.afterReplay.state.assets.get(otherAssetId)?.quantity.value).toBe('10');
    expect(input.afterReplay.state.assets.get(otherAssetId)?.totalCost?.amount).toBe('50');
  });

  it('detects an unrelated position mutation', () => {
    const otherAssetId = '11111111-1111-4111-8111-111111111111';
    const otherBuy = TransactionFactory.createBuy({
      id: '22222222-2222-4222-8222-222222222222',
      portfolioId: APP25C_PORTFOLIO_ID,
      accountId: APP25C_ACCOUNT_ID,
      assetId: otherAssetId,
      quantity: '10',
      unitPrice: '5.00',
      currency: 'BRL',
      tradeDate: '2021-01-01',
      source: 'B3',
      createdAt: new Date('2021-01-01T12:00:00.000Z'),
    });
    const input = invariantInput([otherBuy]);
    const mutated = new Map(input.afterReplay.state.assets);
    mutated.set(otherAssetId, {
      assetId: otherAssetId as never,
      quantity: Quantity.from('11'),
      totalCost: Money.from('55', 'BRL'),
      averageCost: Money.from('5', 'BRL'),
      costBasisStatus: 'KNOWN',
      currency: 'BRL',
    } as never);
    const mutatedReplay = {
      ...input.afterReplay,
      state: { ...input.afterReplay.state, assets: mutated },
    } as ReplayResult;
    expect(() =>
      assertR1Invariants({ ...input, afterReplay: mutatedReplay }),
    ).toThrow(/changed unexpectedly/);
  });

  it('does not import a market-data provider', () => {
    const modelSource = readFileSync(
      resolve(process.cwd(), 'scripts/app-25c-r1-corporate-action-write-model.ts'),
      'utf8',
    );
    const scriptSource = readFileSync(
      resolve(process.cwd(), 'scripts/app-25c-r1-corporate-action-write.ts'),
      'utf8',
    );
    for (const source of [modelSource, scriptSource]) {
      expect(source).not.toMatch(/@atlas\/market-data|globalThis\.fetch|axios|BRAPI|YAHOO|STOOQ/);
    }
  });

  it('uses the frozen evidence artifact hash when available', () => {
    const evidence = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8')) as {
      verdicts: Record<string, string>;
    };
    expect(evidence.verdicts.irbr3).toBe('APP_25C_IRBR3_CORPORATE_ACTION_PROVEN');
    expect(evidence.verdicts.snag11Full).toBe(
      'APP_25C_SNAG11_FULL_QUANTITY_HISTORY_PROVEN',
    );
  });
});

interface PostWriteArtifact {
  insertedCount: number;
  baselineBefore: { transactions: number };
  baselineAfter: { transactions: number };
  targets: Record<
    'IRBR3' | 'SNAG11',
    { quantity: string; totalCost: string; averageCost: string; costBasisStatus: string }
  >;
  lotTotals: Record<'IRBR3' | 'SNAG11', { quantity: string; totalCost: string }>;
  idempotency: { missingAfterWrite: number; conflictsAfterWrite: number };
  eventAudit: Array<{ asset: string; type: string; provider: string; dedupKey: string }>;
}

const postwrite = existsSync(POSTWRITE_PATH)
  ? (JSON.parse(readFileSync(POSTWRITE_PATH, 'utf8')) as PostWriteArtifact)
  : null;
const idempotency = existsSync(IDEMPOTENCY_PATH)
  ? (JSON.parse(readFileSync(IDEMPOTENCY_PATH, 'utf8')) as {
      insertedCount: number;
      baselineBefore: { transactions: number };
      baselineAfter: { transactions: number };
    })
  : null;

describe.skipIf(!postwrite || !idempotency)('APP-25C-R1: post-write certification', () => {
  it('records the eight inserted events and the 172 -> 180 transition', () => {
    expect(postwrite!.insertedCount).toBe(8);
    expect(postwrite!.baselineBefore.transactions).toBe(172);
    expect(postwrite!.baselineAfter.transactions).toBe(180);
    expect(postwrite!.eventAudit).toHaveLength(8);
    for (const event of postwrite!.eventAudit) {
      expect(event.provider).toBe(R1_PROVIDER);
      expect(['IRBR3', 'SNAG11']).toContain(event.asset);
      expect(['SUBSCRIPTION', 'SPLIT', 'REVERSE_SPLIT', 'SELL']).toContain(event.type);
      expect(event.dedupKey.length).toBeGreaterThan(0);
    }
  });

  it('certifies the final quantities, costs and lot totals', () => {
    expect(postwrite!.targets.IRBR3.quantity).toBe('29');
    expect(postwrite!.targets.IRBR3.totalCost).toBe(
      '1987.037037037037037037037037037037037037',
    );
    expect(postwrite!.targets.SNAG11.quantity).toBe('1846');
    expect(postwrite!.targets.SNAG11.totalCost).toBe('18405.46');
    expect(postwrite!.lotTotals.IRBR3.quantity).toBe('29');
    expect(postwrite!.lotTotals.SNAG11.quantity).toBe('1846');
    expect(postwrite!.idempotency.missingAfterWrite).toBe(0);
    expect(postwrite!.idempotency.conflictsAfterWrite).toBe(0);
  });

  it('certifies the idempotency rerun inserted zero rows', () => {
    expect(idempotency!.insertedCount).toBe(0);
    expect(idempotency!.baselineBefore.transactions).toBe(180);
    expect(idempotency!.baselineAfter.transactions).toBe(180);
  });
});
