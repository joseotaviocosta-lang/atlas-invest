import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  DISCOVERY_PATH,
  EVIDENCE_PATH,
  R2_ACCOUNT_ID,
  R2_ASSET_IDS,
  R2_PORTFOLIO_ID,
  REPLAY_PATH,
  buildDomainEvent,
} from '../../scripts/app-25c-r2-corporate-actions-discovery';

const discovery = JSON.parse(readFileSync(DISCOVERY_PATH, 'utf8'));
const replay = JSON.parse(readFileSync(REPLAY_PATH, 'utf8'));
const evidence = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8'));

const byTicker = new Map<string, Record<string, unknown>>(
  replay.replays.map((r: Record<string, unknown>) => [String(r.ticker), r]),
);

describe('APP-25C-R2 — Corporate Actions Discovery & Read-Only Replay', () => {
  it('replays EZTC3 bonus (+271.56 @ R$ 23,53) and fraction auction (-0.56 @ R$ 8,43) to exact target 1471', () => {
    const r = byTicker.get('EZTC3') as {
      exactTargetMatch: boolean;
      residual: string;
      before: { quantity: string };
      after: { quantity: string; costBasisStatus: string };
      writeEligible: boolean;
    };
    expect(r.before.quantity).toBe('1200');
    expect(r.after.quantity).toBe('1471');
    expect(r.exactTargetMatch).toBe(true);
    expect(r.residual).toBe('0');
    expect(r.after.costBasisStatus).toBe('KNOWN');
    expect(r.writeEligible).toBe(true);
  });

  it('replays EGIE3 40% bonus (+80 @ R$ 6,00867880) to exact target 280 with total cost 8580.694304', () => {
    const r = byTicker.get('EGIE3') as {
      exactTargetMatch: boolean;
      residual: string;
      before: { quantity: string; totalCost: string };
      after: { quantity: string; totalCost: string; averageCost: string; realizedGain: string };
      writeEligible: boolean;
    };
    expect(r.before.quantity).toBe('200');
    expect(r.after.quantity).toBe('280');
    expect(r.after.totalCost).toBe('8580.694304');
    expect(r.after.averageCost).toBe('30.6453368');
    expect(r.after.realizedGain).toBe('0');
    expect(r.exactTargetMatch).toBe(true);
    expect(r.residual).toBe('0');
    expect(r.writeEligible).toBe(true);
  });

  it('replays SOJA3 bonus (+43.76 @ R$ 9,92) and fraction auction (-0.76 @ R$ 6,16) to exact target 943', () => {
    const r = byTicker.get('SOJA3') as {
      exactTargetMatch: boolean;
      residual: string;
      before: { quantity: string };
      after: { quantity: string; costBasisStatus: string };
      writeEligible: boolean;
    };
    expect(r.before.quantity).toBe('900');
    expect(r.after.quantity).toBe('943');
    expect(r.exactTargetMatch).toBe(true);
    expect(r.residual).toBe('0');
    expect(r.after.costBasisStatus).toBe('KNOWN');
    expect(r.writeEligible).toBe(true);
  });

  it('replays COGN3 10% bonus (+30 @ R$ 3,34064939431) to exact target 330 with zero realized gain', () => {
    const r = byTicker.get('COGN3') as {
      exactTargetMatch: boolean;
      residual: string;
      before: { quantity: string; totalCost: string };
      after: { quantity: string; totalCost: string; realizedGain: string };
      writeEligible: boolean;
    };
    expect(r.before.quantity).toBe('300');
    expect(r.after.quantity).toBe('330');
    expect(r.after.totalCost).toBe('1270.2194818293');
    expect(r.after.realizedGain).toBe('0');
    expect(r.exactTargetMatch).toBe(true);
    expect(r.residual).toBe('0');
    expect(r.writeEligible).toBe(true);
  });

  it('replays SNID11 1:10 split (2024-08-28) to exact target 310 preserving exact total cost 3108.5', () => {
    const r = byTicker.get('SNID11') as {
      exactTargetMatch: boolean;
      residual: string;
      before: { quantity: string; totalCost: string };
      after: { quantity: string; totalCost: string; realizedGain: string };
      writeEligible: boolean;
    };
    expect(r.before.quantity).toBe('85');
    expect(r.after.quantity).toBe('310');
    expect(r.before.totalCost).toBe('3108.5');
    expect(r.after.totalCost).toBe('3108.5');
    expect(r.after.realizedGain).toBe('0');
    expect(r.exactTargetMatch).toBe(true);
    expect(r.residual).toBe('0');
    expect(r.writeEligible).toBe(true);
  });

  it('replays FLRY3 5% bonus (2023-06-13, +15 @ R$ 6,52429353319) to exact target 315', () => {
    const r = byTicker.get('FLRY3') as {
      exactTargetMatch: boolean;
      residual: string;
      before: { quantity: string };
      after: { quantity: string; totalCost: string; realizedGain: string };
      writeEligible: boolean;
    };
    expect(r.before.quantity).toBe('300');
    expect(r.after.quantity).toBe('315');
    expect(r.after.totalCost).toBe('6645.86440299785');
    expect(r.after.realizedGain).toBe('0');
    expect(r.exactTargetMatch).toBe(true);
    expect(r.residual).toBe('0');
    expect(r.writeEligible).toBe(true);
  });

  it('proves FESA4 1:4 split (2024-01-24) fails closed on empty pre-split ledger and remains writeEligible=false', () => {
    const r = byTicker.get('FESA4') as {
      directReplayBlocked: boolean;
      directReplayError: string;
      conditionalQuantitySimulation: {
        preSplitAnchorQty: string;
        postSplitQty: string;
        finalQtyWithExisting2025Buy: string;
        residual: string;
        exactTargetMatchConditional: boolean;
      };
      writeEligible: boolean;
    };
    expect(r.directReplayBlocked).toBe(true);
    expect(r.directReplayError).toMatch(/EmptyPositionCorporateActionError/);
    expect(r.conditionalQuantitySimulation.finalQtyWithExisting2025Buy).toBe('1500');
    expect(r.conditionalQuantitySimulation.residual).toBe('0');
    expect(r.conditionalQuantitySimulation.exactTargetMatchConditional).toBe(true);
    expect(r.writeEligible).toBe(false);
  });

  it('fails closed when bonus cost is unknown (INCOMPLETE status) or fraction cash price is invalid', () => {
    const baseBuy = TransactionFactory.createBuy({
      id: '11111111-0000-4000-8000-000000000001',
      portfolioId: R2_PORTFOLIO_ID,
      accountId: R2_ACCOUNT_ID,
      assetId: R2_ASSET_IDS.EGIE3,
      currency: 'BRL',
      tradeDate: '2021-06-04',
      quantity: '200',
      unitPrice: '40.50',
      source: 'BROKER_NOTE',
      createdAt: new Date('2021-06-04T15:00:00.000Z'),
    });
    const bonusWithoutCost = TransactionFactory.createBonus({
      id: '11111111-0000-4000-8000-000000000002',
      portfolioId: R2_PORTFOLIO_ID,
      accountId: R2_ACCOUNT_ID,
      assetId: R2_ASSET_IDS.EGIE3,
      currency: 'BRL',
      tradeDate: '2025-11-27',
      quantity: '80',
      // assignedCost intentionally omitted -> engine must mark INCOMPLETE
      source: 'BROKER_NOTE',
      createdAt: new Date('2025-11-27T15:00:00.000Z'),
    });
    const res = replayPortfolio({
      portfolioId: R2_PORTFOLIO_ID,
      transactions: [baseBuy, bonusWithoutCost],
    });
    const pos = res.state.assets.get(R2_ASSET_IDS.EGIE3)!;
    expect(pos.costBasisStatus).toBe('INCOMPLETE');
    expect(pos.totalCost).toBeUndefined();

    // Invalid/missing fraction cash value must fail closed in buildDomainEvent
    expect(() =>
      buildDomainEvent({
        eventKey: 'TEST:INVALID_FRACTION',
        ticker: 'EZTC3',
        assetId: R2_ASSET_IDS.EZTC3,
        type: 'SELL',
        tradeDate: '2026-01-15',
        quantity: '0.56',
        unitPrice: '0',
        notes: 'Unproven fraction cash test',
      }),
    ).toThrow(/APP_25C_R2_FRACTION_CASH_VALUE_FABRICATED/);
  });

  it('guarantees zero Owner DB writes, zero provider calls, intact closed assets smoke, and complete evidence', () => {
    expect(discovery.meta.zeroOwnerDbWrites).toBe(true);
    expect(discovery.meta.zeroProviderCalls).toBe(true);
    expect(discovery.meta.zeroMigrations).toBe(true);
    expect(discovery.meta.persisted).toBe(false);
    expect(discovery.ownerDbUnchanged).toBe(true);
    expect(discovery.ownerDbBaseline).toEqual({
      transactions: 183,
      transferCostReconstructions: 1,
      transferCostReconstructionLots: 3,
      radarSnapshots: 549,
      attentionSignals: 283,
      marketQuotes: 52433,
      sessions: 14,
      migrations: 62,
    });
    expect(discovery.ownerDbPostDiscovery).toEqual(discovery.ownerDbBaseline);

    expect(discovery.closedAssetsSmoke).toEqual({
      IRBR3: '29',
      SNAG11: '1846',
      WIZC3: '1200',
      ITSA4: '1000.54',
      JHSF3: '400',
      SAPR4: '2500',
    });

    expect(evidence.perAssetEvidence).toHaveLength(7);

    const src = readFileSync('scripts/app-25c-r2-corporate-actions-discovery.ts', 'utf8');
    expect(src).not.toMatch(/brapi|stooq|yahoo|market-data-engine/i);
  });
});
