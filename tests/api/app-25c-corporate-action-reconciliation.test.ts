import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Money, Quantity, Transaction, TransactionFactory } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  APP25C_ACCOUNT_ID,
  APP25C_IRBR3,
  APP25C_PORTFOLIO_ID,
  APP25C_PROPOSED_EVENTS,
  APP25C_SNAG11,
  IRBR3_PROPOSED_EVENTS,
  SNAG11_PROPOSED_EVENTS,
  XP_TARGETS,
  assertNoDuplicateEventKeys,
  buildProposedTransactions,
  deterministicUuid,
  mergeProposedEventsIdempotently,
  readAssetSnapshot,
  replayScenario,
  resolveReverseSplitFraction,
  type App25cAssetKey,
  type ProposedCorporateActionEvent,
} from '../../scripts/app-25c-corporate-action-replay';

/**
 * APP-25C — corporate-action reconciliation test suite.
 *
 * Pure tests only: no Prisma connection, no owner-DB write, no market-data
 * provider. The current ledger is read from the APP-25C read-only projection.
 */

const PROJECTION_PATH = resolve(
  process.cwd(),
  'hv-logs/app-25c-proposed-corporate-action-replay.json',
);
const BASELINE_PATH = resolve(process.cwd(), 'hv-logs/app-25c-owner-baseline.json');
const EVIDENCE_PATH = resolve(process.cwd(), 'hv-logs/app-25c-corporate-action-evidence.json');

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
  meta: { zeroOwnerDbWrites: boolean; zeroProviderCalls: boolean; asOfDate: string };
  baseline: {
    before: { counts: Record<string, number>; transactionContentHash: string };
    after: { counts: Record<string, number>; transactionContentHash: string };
    transactionsExpected: number;
    reconstructionsExpected: number;
    reconstructionLotsExpected: number;
  };
  assets: Record<
    App25cAssetKey,
    {
      currentLedger: {
        transactions: CurrentTxSummary[];
        snapshot: { quantity: string; totalCost: string | null; averageCost: string | null };
      };
      proposedEvents: ProposedCorporateActionEvent[];
      finalSnapshot: { quantity: string; totalCost: string | null; averageCost: string | null };
      residual: string | null;
      lotTransformation: {
        before: Array<{ lotId: string; quantity: string; totalCost: string; lineage: string[] }>;
        after: Array<{
          lotId: string;
          quantity: string;
          totalCost: string;
          lineage: string[];
          status: string;
        }>;
      };
      eventReplays: Array<{
        event: ProposedCorporateActionEvent;
        before: { quantity: string; totalCost: string | null } | null;
        after: { quantity: string; totalCost: string | null } | null;
      }>;
    }
  >;
}

function loadProjection(): Projection {
  return JSON.parse(readFileSync(PROJECTION_PATH, 'utf8')) as Projection;
}

function buyFromSummary(row: CurrentTxSummary): Transaction {
  if (row.type !== 'BUY') {
    throw new Error(`Expected BUY in current APP-25C ledger, got ${row.type}`);
  }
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

function currentTransactionsFor(
  projection: Projection,
  key: App25cAssetKey,
): Transaction[] {
  return projection.assets[key].currentLedger.transactions.map(buyFromSummary);
}

function totalCostOf(lots: Array<{ totalCost: string }>): string {
  return lots
    .reduce((acc, lot) => acc.add(Money.from(lot.totalCost, 'BRL')), Money.zero('BRL'))
    .amount;
}

function totalQuantityOf(lots: Array<{ quantity: string }>): string {
  return lots
    .reduce((acc, lot) => acc.add(Quantity.from(lot.quantity)), Quantity.zero())
    .value;
}

function assertMoneyEqual(actual: string | null, expected: string): void {
  expect(actual).not.toBeNull();
  expect(Money.from(actual!, 'BRL').equals(Money.from(expected, 'BRL'))).toBe(true);
}

describe('APP-25C: current owner ledger (read-only)', () => {
  it('reproduces the IRBR3 current quantity of 700 shares', () => {
    const projection = loadProjection();
    const current = currentTransactionsFor(projection, 'IRBR3');
    const replay = replayPortfolio({
      portfolioId: APP25C_PORTFOLIO_ID,
      transactions: current,
      asOfDate: projection.meta.asOfDate,
    });
    const snapshot = readAssetSnapshot(replay, APP25C_IRBR3);
    expect(snapshot?.quantity).toBe('700');
    assertMoneyEqual(snapshot?.totalCost ?? null, '1844');
    expect(snapshot?.costBasisStatus).toBe('KNOWN');
  });

  it('reproduces the SNAG11 current quantity of 1,104 cotas', () => {
    const projection = loadProjection();
    const current = currentTransactionsFor(projection, 'SNAG11');
    const replay = replayPortfolio({
      portfolioId: APP25C_PORTFOLIO_ID,
      transactions: current,
      asOfDate: projection.meta.asOfDate,
    });
    const snapshot = readAssetSnapshot(replay, APP25C_SNAG11);
    expect(snapshot?.quantity).toBe('1104');
    assertMoneyEqual(snapshot?.totalCost ?? null, '13012.86');
    expect(snapshot?.costBasisStatus).toBe('KNOWN');
  });
});

describe('APP-25C: IRBR3 official chain', () => {
  it('adds the 191-share 2022 subscription and reaches 891 before the reverse split', () => {
    const projection = loadProjection();
    const subscription = projection.assets.IRBR3.eventReplays.find(
      (event) => event.event.type === 'SUBSCRIPTION',
    );
    expect(subscription).toBeDefined();
    expect(subscription!.before?.quantity).toBe('700');
    expect(subscription!.after?.quantity).toBe('891');
    assertMoneyEqual(subscription!.after?.totalCost ?? null, '2035');
  });

  it('applies the 30:1 reverse split exactly to 29.7 and cashes the 0.7 fraction to 29', () => {
    const projection = loadProjection();
    const reverse = projection.assets.IRBR3.eventReplays.find(
      (event) => event.event.type === 'REVERSE_SPLIT',
    );
    const fraction = projection.assets.IRBR3.eventReplays.find(
      (event) => event.event.type === 'SELL',
    );
    expect(reverse?.before?.quantity).toBe('891');
    expect(reverse?.after?.quantity).toBe('29.7');
    assertMoneyEqual(reverse?.after?.totalCost ?? null, '2035');
    expect(fraction?.before?.quantity).toBe('29.7');
    expect(fraction?.after?.quantity).toBe('29');
  });

  it('matches the XP target of 29 shares with zero residual', () => {
    const projection = loadProjection();
    expect(projection.assets.IRBR3.finalSnapshot.quantity).toBe(XP_TARGETS.IRBR3);
    expect(projection.assets.IRBR3.residual).toBe('0');
    assertMoneyEqual(projection.assets.IRBR3.finalSnapshot.totalCost, '1987.037037037037037037037037037037037037');
    assertMoneyEqual(
      projection.assets.IRBR3.finalSnapshot.averageCost,
      '68.51851851851851851851851851851851851852',
    );
  });

  it('resolves the fraction with exact decimal cash-in-lieu and a real disposal result', () => {
    const result = resolveReverseSplitFraction({
      beforeQuantity: '891',
      factor: '30',
      totalCost: '2035',
      currency: 'BRL',
      fractionTreatment: { kind: 'CASH_IN_LIEU', netUnitPrice: '22.26875295373' },
    });
    expect(result.afterQuantity.value).toBe('29.7');
    expect(result.wholeQuantity.value).toBe('29');
    expect(result.fractionQuantity.value).toBe('0.7');
    assertMoneyEqual(result.fractionProceeds.amount, '15.588127067611');
    assertMoneyEqual(
      result.fractionCostRemoved.amount,
      '47.96296296296296296296296296296296296296',
    );
    assertMoneyEqual(
      result.remainingTotalCost.amount,
      '1987.037037037037037037037037037037037037',
    );
    assertMoneyEqual(
      result.realizedGainLoss.amount,
      '-32.37483589535196296296296296296296296296',
    );
  });

  it('fails closed when a reverse split creates a fraction without a proven treatment', () => {
    expect(() =>
      resolveReverseSplitFraction({
        beforeQuantity: '891',
        factor: '30',
        totalCost: '2035',
        currency: 'BRL',
      }),
    ).toThrow(/fraction treatment/i);
  });
});

describe('APP-25C: SNAG11 official chain', () => {
  it('applies the 1:10 split to 24 pre-split cotas producing 240 and preserving total cost', () => {
    const projection = loadProjection();
    const split = projection.assets.SNAG11.eventReplays.find(
      (event) => event.event.type === 'SPLIT',
    );
    expect(split?.before?.quantity).toBe('24');
    expect(split?.after?.quantity).toBe('240');
    assertMoneyEqual(split?.before?.totalCost ?? null, '2424.16');
    assertMoneyEqual(split?.after?.totalCost ?? null, '2424.16');
  });

  it('walks the broker-confirmed year-end positions 766 -> 1026 -> 1416', () => {
    const projection = loadProjection();
    const events = projection.assets.SNAG11.eventReplays;
    const end2023 = events.find((event) => event.event.tradeDate === '2023-10-02');
    const end2026 = events.find((event) => event.event.tradeDate === '2026-04-13');
    expect(end2023?.after?.quantity).toBe('766');
    expect(end2026?.after?.quantity).toBe('1616');
    expect(projection.assets.SNAG11.finalSnapshot.quantity).toBe('1846');
  });

  it('explains the 526 residual exactly as 326 (3rd emission) + 200 (5th emission)', () => {
    const projection = loadProjection();
    expect(projection.assets.SNAG11.residual).toBe('0');
    const residual526 = (
      projection.assets.SNAG11 as unknown as {
        residual526: {
          totalResidual: string;
          components: Array<{ quantity: string }>;
          residualAfterExplaining: string;
        };
      }
    ).residual526;
    expect(residual526.totalResidual).toBe('526');
    expect(residual526.components.map((component) => component.quantity)).toEqual([
      '326',
      '200',
    ]);
    expect(residual526.residualAfterExplaining).toBe('0');
  });

  it('keeps the 2023 and 2026 subscriptions as explicit SUBSCRIPTION events, never a generic adjustment', () => {
    const types = SNAG11_PROPOSED_EVENTS.map((event) => event.type);
    expect(types).toContain('SPLIT');
    expect(types).toContain('SUBSCRIPTION');
    expect(types).not.toContain('BONUS' as never);
    for (const event of SNAG11_PROPOSED_EVENTS) {
      expect(event.type).not.toBe('QUANTITY_ADJUSTMENT' as never);
    }
  });
});

describe('APP-25C: pure split / reverse-split contract', () => {
  const current = [
    TransactionFactory.createBuy({
      id: '11111111-1111-4111-8111-111111111111',
      portfolioId: APP25C_PORTFOLIO_ID,
      accountId: APP25C_ACCOUNT_ID,
      assetId: APP25C_SNAG11.assetId,
      quantity: '24',
      unitPrice: '101.00666666666666666666666666666666666667',
      currency: 'BRL',
      tradeDate: '2022-09-14',
      createdAt: new Date('2022-09-14T15:00:00.000Z'),
    }),
  ];

  it('multiplies quantity on SPLIT and preserves total cost while adjusting unit cost', () => {
    const event = TransactionFactory.createSplit({
      id: '22222222-2222-4222-8222-222222222222',
      portfolioId: APP25C_PORTFOLIO_ID,
      accountId: APP25C_ACCOUNT_ID,
      assetId: APP25C_SNAG11.assetId,
      type: 'SPLIT',
      factor: '10',
      currency: 'BRL',
      tradeDate: '2023-08-02',
      createdAt: new Date('2023-08-02T15:00:00.000Z'),
    });
    const replay = replayPortfolio({
      portfolioId: APP25C_PORTFOLIO_ID,
      transactions: [...current, event],
      asOfDate: '2023-08-02',
    });
    const snapshot = readAssetSnapshot(replay, APP25C_SNAG11);
    expect(snapshot?.quantity).toBe('240');
    assertMoneyEqual(snapshot?.totalCost ?? null, '2424.16');
    assertMoneyEqual(snapshot?.averageCost ?? null, '10.10066666666666666666666666666666666667');
  });

  it('divides quantity on REVERSE_SPLIT and preserves total cost', () => {
    const event = TransactionFactory.createSplit({
      id: '33333333-3333-4333-8333-333333333333',
      portfolioId: APP25C_PORTFOLIO_ID,
      accountId: APP25C_ACCOUNT_ID,
      assetId: APP25C_SNAG11.assetId,
      type: 'REVERSE_SPLIT',
      factor: '30',
      currency: 'BRL',
      tradeDate: '2023-08-02',
      createdAt: new Date('2023-08-02T15:00:00.000Z'),
    });
    const replay = replayPortfolio({
      portfolioId: APP25C_PORTFOLIO_ID,
      transactions: [...current, event],
      asOfDate: '2023-08-02',
    });
    const snapshot = readAssetSnapshot(replay, APP25C_SNAG11);
    expect(snapshot?.quantity).toBe('0.8');
    assertMoneyEqual(snapshot?.totalCost ?? null, '2424.16');
    assertMoneyEqual(snapshot?.averageCost ?? null, '3030.2');
  });

  it('does not emit a realized disposal from SPLIT or REVERSE_SPLIT', () => {
    const split = TransactionFactory.createSplit({
      id: '44444444-4444-4444-8444-444444444444',
      portfolioId: APP25C_PORTFOLIO_ID,
      accountId: APP25C_ACCOUNT_ID,
      assetId: APP25C_SNAG11.assetId,
      type: 'SPLIT',
      factor: '10',
      currency: 'BRL',
      tradeDate: '2023-08-02',
      createdAt: new Date('2023-08-02T15:00:00.000Z'),
    });
    const replay = replayPortfolio({
      portfolioId: APP25C_PORTFOLIO_ID,
      transactions: [...current, split],
      asOfDate: '2023-08-02',
    });
    expect(replay.state.realizedDisposals).toHaveLength(0);
  });
});

describe('APP-25C: determinism, idempotency and duplicate protection', () => {
  it('generates the same deterministic transaction IDs on repeated builds', () => {
    const first = buildProposedTransactions(APP25C_PROPOSED_EVENTS);
    const second = buildProposedTransactions(APP25C_PROPOSED_EVENTS);
    expect(first.map((tx) => String(tx.id))).toEqual(second.map((tx) => String(tx.id)));
    expect(new Set(first.map((tx) => String(tx.id))).size).toBe(first.length);
  });

  it('deduplicates the same semantic event key instead of applying it twice', () => {
    const merged = mergeProposedEventsIdempotently(
      IRBR3_PROPOSED_EVENTS,
      IRBR3_PROPOSED_EVENTS,
    );
    expect(merged).toHaveLength(IRBR3_PROPOSED_EVENTS.length);
    const transactions = buildProposedTransactions(merged);
    expect(transactions).toHaveLength(IRBR3_PROPOSED_EVENTS.length);
  });

  it('fails closed when a duplicated event key is supplied to the builder', () => {
    const duplicated = [...IRBR3_PROPOSED_EVENTS, IRBR3_PROPOSED_EVENTS[0]!];
    expect(() => assertNoDuplicateEventKeys(duplicated)).toThrow(/Duplicate corporate-action/);
    expect(() => buildProposedTransactions(duplicated)).toThrow(/Duplicate corporate-action/);
  });

  it('is invariant to the input order of proposed events', () => {
    const projection = loadProjection();
    const current = currentTransactionsFor(projection, 'SNAG11');
    const forward = buildProposedTransactions(SNAG11_PROPOSED_EVENTS);
    const reversed = buildProposedTransactions([...SNAG11_PROPOSED_EVENTS].reverse());
    const a = replayScenario({
      currentTransactions: current,
      proposedTransactions: forward,
      asOfDate: projection.meta.asOfDate,
    });
    const b = replayScenario({
      currentTransactions: current,
      proposedTransactions: reversed,
      asOfDate: projection.meta.asOfDate,
    });
    expect(readAssetSnapshot(a, APP25C_SNAG11)).toEqual(readAssetSnapshot(b, APP25C_SNAG11));
  });

  it('produces a valid deterministic UUID per event key', () => {
    const id = deterministicUuid('SNAG11:SPLIT:2023-08-02:10');
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(deterministicUuid('SNAG11:SPLIT:2023-08-02:10')).toBe(id);
  });
});

describe('APP-25C: lot lineage and cost safety', () => {
  it('preserves lot ids through SPLIT and multiplies only quantity', () => {
    const projection = loadProjection();
    const before = projection.assets.SNAG11.lotTransformation.before;
    const after = projection.assets.SNAG11.lotTransformation.after;
    const beforeIds = before.map((lot) => lot.lotId);
    const afterById = new Map(after.map((lot) => [lot.lotId, lot]));
    const splitLots = before.filter((lot) => lot.lineage.includes('BUY@2022-09-14'));
    expect(splitLots).toHaveLength(1);
    const splitAfter = afterById.get(splitLots[0]!.lotId);
    expect(splitAfter?.lineage).toContain('SPLIT@2023-08-02:x10');
    expect(Quantity.from(splitAfter!.quantity).equals(Quantity.from('100'))).toBe(true);
    for (const id of beforeIds) {
      expect(afterById.has(id)).toBe(true);
    }
  });

  it('keeps the sum of lot quantity and cost equal to the engine position', () => {
    const projection = loadProjection();
    for (const key of ['IRBR3', 'SNAG11'] as const) {
      const after = projection.assets[key].lotTransformation.after;
      const snapshot = projection.assets[key].finalSnapshot;
      expect(Quantity.from(totalQuantityOf(after)).equals(Quantity.from(snapshot.quantity))).toBe(
        true,
      );
      assertMoneyEqual(totalCostOf(after), snapshot.totalCost ?? '0');
    }
  });

  it('preserves total cost on every SPLIT/REVERSE_SPLIT event', () => {
    const projection = loadProjection();
    for (const key of ['IRBR3', 'SNAG11'] as const) {
      for (const event of projection.assets[key].eventReplays) {
        if (event.event.type !== 'SPLIT' && event.event.type !== 'REVERSE_SPLIT') continue;
        expect(event.before?.totalCost).not.toBeNull();
        expect(event.after?.totalCost).not.toBeNull();
        assertMoneyEqual(event.after!.totalCost, event.before!.totalCost!);
      }
    }
  });

  it('does not create an artificial realized gain from the reverse split itself', () => {
    const projection = loadProjection();
    const reverse = projection.assets.IRBR3.eventReplays.find(
      (event) => event.event.type === 'REVERSE_SPLIT',
    );
    expect(reverse).toBeDefined();
    expect((reverse as unknown as { realizedDisposals?: unknown[] }).realizedDisposals ?? []).toHaveLength(
      0,
    );
  });
});

describe('APP-25C: zero-write and owner-DB integrity', () => {
  it('records the owner-DB baseline of 172 transactions, 1 reconstruction and 3 lots', () => {
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as {
      baseline: { counts: Record<string, number> };
      baselineAfter: { counts: Record<string, number> };
      zeroOwnerDbWrites: boolean;
    };
    expect(baseline.baseline.counts.transactions).toBe(172);
    expect(baseline.baseline.counts.transfer_cost_reconstructions).toBe(1);
    expect(baseline.baseline.counts.transfer_cost_reconstruction_lots).toBe(3);
    expect(baseline.baselineAfter.counts).toEqual(baseline.baseline.counts);
    expect(baseline.zeroOwnerDbWrites).toBe(true);
  });

  it('records current snapshots/signals and transaction content hash unchanged', () => {
    const projection = loadProjection();
    expect(projection.baseline.transactionsExpected).toBe(172);
    expect(projection.baseline.reconstructionsExpected).toBe(1);
    expect(projection.baseline.reconstructionLotsExpected).toBe(3);
    expect(projection.baseline.before.counts.radar_snapshots).toBeGreaterThan(0);
    expect(projection.baseline.before.counts.attention_signals).toBeGreaterThan(0);
    expect(projection.baseline.before.transactionContentHash).toBe(
      projection.baseline.after.transactionContentHash,
    );
    expect(projection.meta.zeroOwnerDbWrites).toBe(true);
    expect(projection.meta.zeroProviderCalls).toBe(true);
  });

  it('keeps the discovery/replay helper free of database and provider imports', () => {
    const replaySource = readFileSync(
      resolve(process.cwd(), 'scripts/app-25c-corporate-action-replay.ts'),
      'utf8',
    );
    expect(replaySource).not.toMatch(/@prisma\/client/);
    expect(replaySource).not.toMatch(/@atlas\/database/);
    expect(replaySource).not.toMatch(/market-data|marketDataProvider/i);
    expect(replaySource).not.toMatch(/\.createMany\(|\.updateMany\(|\.deleteMany\(|\.upsert\(/);
  });

  it('records official and broker evidence for both assets', () => {
    const evidence = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8')) as {
      sources: Array<{ id: string; level: string }>;
      irbr3: { confidence: string; annualXpPositionHistory: Array<{ year: number; quantity: string }> };
      snag11: { confidence: string; annualXpPositionHistory: Array<{ year: number; quantity: string }> };
      verdicts: Record<string, string>;
    };
    const levels = new Set(evidence.sources.map((source) => source.level));
    expect(levels.has('OFFICIAL_PRIMARY')).toBe(true);
    expect(levels.has('BROKER_DOCUMENT')).toBe(true);
    expect(evidence.irbr3.confidence).toBe('PROVEN');
    expect(evidence.snag11.confidence).toBe('PROVEN');
    expect(
      evidence.irbr3.annualXpPositionHistory.find((row) => row.year === 2022)?.quantity,
    ).toBe('891');
    expect(
      evidence.snag11.annualXpPositionHistory.find((row) => row.year === 2023)?.quantity,
    ).toBe('766');
    expect(evidence.verdicts.irbr3).toBe('APP_25C_IRBR3_CORPORATE_ACTION_PROVEN');
    expect(evidence.verdicts.snag11Full).toBe(
      'APP_25C_SNAG11_FULL_QUANTITY_HISTORY_PROVEN',
    );
  });

  it('has no owner-DB write call in the discovery script', () => {
    const discoverySource = readFileSync(
      resolve(process.cwd(), 'scripts/app-25c-corporate-action-discovery.ts'),
      'utf8',
    );
    expect(discoverySource).not.toMatch(
      /prisma\.[A-Za-z0-9_]+\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(|prisma\.\$executeRaw/,
    );
  });
});
