import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Quantity, TransactionFactory } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  R3_FESA4_ASSET_ID,
  R3_PORTFOLIO_ID,
  R3_XP_TARGET_QTY,
  deterministicUuid,
  DISCOVERY_PATH,
  REPLAY_PATH,
  EVIDENCE_PATH,
  MODEL_AUDIT_PATH,
  XP_PROJECTION_PATH,
} from '../../scripts/app-25c-r3-fesa4-opening-discovery';

const discovery = JSON.parse(readFileSync(DISCOVERY_PATH, 'utf8'));
const replay = JSON.parse(readFileSync(REPLAY_PATH, 'utf8'));
const evidence = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8'));
const modelAudit = JSON.parse(readFileSync(MODEL_AUDIT_PATH, 'utf8'));
const xpProjection = JSON.parse(readFileSync(XP_PROJECTION_PATH, 'utf8'));

describe('APP-25C-R3 — FESA4 pre-2020 opening discovery & read-only replay', () => {
  it('keeps Owner DB untouched (pre == post, homologated 191 baseline)', () => {
    expect(discovery.meta.zeroOwnerDbWrites).toBe(true);
    expect(discovery.meta.zeroMigrations).toBe(true);
    expect(discovery.meta.persisted).toBe(false);
    expect(discovery.ownerDbUnchanged).toBe(true);
    expect(discovery.ownerDbBaseline).toEqual(discovery.ownerDbPostDiscovery);
    expect(discovery.ownerDbBaseline).toEqual({
      transactions: 191,
      transferCostReconstructions: 1,
      transferCostReconstructionLots: 3,
      radarSnapshots: 549,
      attentionSignals: 283,
      marketQuotes: 52433,
      sessions: 14,
      migrations: 62,
    });
  });

  it('proves current FESA4 state: single 2025-12-17 BUY 300 @ 7 (no split applied)', () => {
    expect(discovery.currentState.quantity).toBe('300');
    expect(discovery.currentState.totalCost).toBe('2100');
    expect(discovery.currentState.averageCost).toBe('7');
    expect(discovery.currentState.costBasisStatus).toBe('KNOWN');
    expect(discovery.currentState.transactions).toHaveLength(1);
    expect(discovery.currentState.transactions[0].type).toBe('BUY');
    expect(discovery.currentState.transactions[0].tradeDate).toBe('2025-12-17');
    expect(discovery.currentState.corporateActions).toBe(0);
    expect(discovery.currentState.realizedGain).toEqual([]);
  });

  it('makes zero market-provider calls (source boundary scan)', () => {
    expect(discovery.meta.zeroProviderCalls).toBe(true);
    const src = readFileSync('scripts/app-25c-r3-fesa4-opening-discovery.ts', 'utf8');
    expect(src).not.toMatch(/brapi|stooq|yahoo|market-data-engine|coingecko|alpha-?vantage/i);
  });

  it('reproduces the quantity chain deterministically: 400 - 100 -> x4 -> +300 = 1500', () => {
    const q = Quantity.from('400').subtract(Quantity.from('100')).multiply('4').add(Quantity.from('300'));
    expect(q.value).toBe('1500');
    expect(replay.projectedFinalQty).toBe('1500');
    expect(replay.residual).toBe('0');
    expect(replay.exactTargetMatch).toBe(true);
    expect(replay.historicalChain.map((s: { event: string }) => s.event)).toEqual([
      'OPENING_BOUNDARY',
      'SELL',
      'SPLIT',
      'BUY',
    ]);
  });

  it('preserves EmptyPositionCorporateActionError on direct split (fail-closed)', () => {
    expect(replay.directSplitReplay.blocked).toBe(true);
    expect(replay.directSplitReplay.error).toMatch(/EmptyPositionCorporateActionError/);
  });

  it('proves SPLIT 1:4 preserves totalCost exactly (engine property)', () => {
    expect(replay.engineProperties.splitCostNeutral.beforeTotalCost).toBe('2100');
    expect(replay.engineProperties.splitCostNeutral.afterTotalCost).toBe('2100');
    expect(replay.engineProperties.splitCostNeutral.afterAvg).toBe('1.75');
    expect(replay.engineProperties.splitCostNeutral.quantity).toBe('1200');
  });

  it('never defaults unknown opening cost to zero (INCOMPLETE fail-closed)', () => {
    const p = replay.engineProperties.unknownCostNeverZero;
    expect(p.positionStatus).toBe('INCOMPLETE');
    expect(p.positionTotalCost).toBeNull();
    expect(p.disposalStatus).toBe('INCOMPLETE');
    expect(p.disposalGain).toBeNull();
    // Cost columns across the whole historical chain stay null (never "0").
    for (const step of replay.historicalChain as Array<{ totalCostAfter: string | null; averageCost: string | null }>) {
      expect(step.totalCostAfter).toBeNull();
      expect(step.averageCost).toBeNull();
    }
  });

  it('emits no fake BUY for the opening (boundary is not a purchase)', () => {
    const buySteps = (replay.historicalChain as Array<{ event: string; date: string }>).filter(
      (s) => s.event === 'BUY',
    );
    expect(buySteps).toHaveLength(1);
    expect(buySteps[0]!.date).toBe('2025-12-17');
    expect(discovery.verdicts.quantity).toBe('FESA4_OPENING_QUANTITY_PROVEN');
    expect(discovery.verdicts.cost).toBe('FESA4_OPENING_COST_NOT_PROVEN');
  });

  it('keeps a deterministic duplicate-guard strategy for any future write', () => {
    expect(deterministicUuid('APP-25C-R3:FESA4:SPLIT:2024-01-24:4:DIRECT')).toBe(
      deterministicUuid('APP-25C-R3:FESA4:SPLIT:2024-01-24:4:DIRECT'),
    );
    expect(modelAudit.duplicateGuardStrategy).toMatch(/dedupKey/);
    expect(modelAudit.verdict).toBe('FESA4_OPENING_POSITION_MODEL_GAP');
  });

  it('closes the XP gap in projection: 1500 with residual 0 and no fabricated values', () => {
    expect(xpProjection.projected.projectedAtlasQty).toBe(R3_XP_TARGET_QTY);
    expect(xpProjection.projected.residual).toBe('0');
    expect(xpProjection.projected.exactTargetMatch).toBe(true);
    expect(xpProjection.current.xpQty).toBe('1500');
    expect(xpProjection.current.atlasQty).toBe('300');
    expect(xpProjection.current.qtyDelta).toBe('1200');
  });

  it('classifies the case honestly: quantity proven, cost not proven, model gap, overall partial', () => {
    expect(discovery.verdicts.quantity).toBe('FESA4_OPENING_QUANTITY_PROVEN');
    expect(discovery.verdicts.cost).toBe('FESA4_OPENING_COST_NOT_PROVEN');
    expect(discovery.verdicts.split).toBe('FESA4_SPLIT_1_4_PROVEN');
    expect(discovery.verdicts.replay).toBe('FESA4_FULL_READ_ONLY_REPLAY_VALIDATED');
    expect(discovery.verdicts.model).toBe('FESA4_OPENING_POSITION_MODEL_GAP');
    expect(discovery.verdicts.overall).toBe('APP_25C_R3_FESA4_PARTIALLY_PROVEN');
    expect(discovery.criticalReplayQuestion).toMatch(/^C/);
    // No write-ready verdicts may be emitted in this phase.
    expect(JSON.stringify(discovery.verdicts)).not.toMatch(/READY_FOR_EXPLICIT_WRITE_DECISION/);
  });

  it('leaves closed-asset smoke intact across all reconciled tickers', () => {
    expect(discovery.closedAssetsSmoke).toEqual({
      IRBR3: '29',
      SNAG11: '1846',
      WIZC3: '1200',
      SNID11: '310',
      EGIE3: '280',
      COGN3: '330',
      FLRY3: '315',
      EZTC3: '1471',
      SOJA3: '943',
      ITSA4: '1000.54',
      JHSF3: '400',
      SAPR4: '2500',
    });
  });

  it('documents cost evidence as NOT_PROVEN with examined primary sources', () => {
    const cost = (evidence as { costProof: { verdict: string; examined: string[] } }).costProof;
    expect(cost.verdict).toBe('NOT_PROVEN');
    expect(cost.examined.length).toBeGreaterThan(0);
  });

  it('reaches 1500 in-engine on the quantity-anchored chain without touching the ledger', () => {
    expect(replay.engineProperties.fullChainInEngine.quantity).toBe('1500');
    expect(replay.engineProperties.fullChainInEngine.residual).toBe('0');
    expect(replay.engineProperties.fullChainInEngine.exactTargetMatch).toBe(true);
    // Engine determinism: same inputs replay identically.
    const anchor = TransactionFactory.createBuy({
      id: deterministicUuid('APP-25C-R3:P3:ANCHOR:400'),
      portfolioId: R3_PORTFOLIO_ID,
      accountId: '00000000-0000-4000-8000-000000000005',
      assetId: R3_FESA4_ASSET_ID,
      currency: 'BRL',
      tradeDate: '2019-12-31',
      quantity: '400',
      unitPrice: '1',
      source: 'MANUAL',
      provider: 'APP-25C-R3-QUANTITY-SIMULATION',
      notes: 'determinism check',
      createdAt: new Date('2019-12-31T15:00:00.000Z'),
    });
    const r1 = replayPortfolio({ portfolioId: R3_PORTFOLIO_ID, transactions: [anchor] });
    const r2 = replayPortfolio({ portfolioId: R3_PORTFOLIO_ID, transactions: [anchor] });
    expect(r1.state.assets.get(R3_FESA4_ASSET_ID)!.quantity.value).toBe(
      r2.state.assets.get(R3_FESA4_ASSET_ID)!.quantity.value,
    );
  });
});
