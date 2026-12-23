import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TransactionFactory } from '@atlas/domain';
import {
  APP25B_ACCOUNT_ID,
  APP25B_PORTFOLIO_ID,
  APP25B_WIZC3_ASSET_ID,
  DISCOVERY_OUTPUT_PATH,
  POST_25C_RECONCILIATION_PATH,
  REPLAY_OUTPUT_PATH,
  WIZC3_PROPOSED_EVENTS,
  buildProposedBuyTransactions,
  isDuplicateOfExisting,
  simulateWizc3Replay,
  type GapDiscoveryEntry,
} from '../../scripts/app-25b-quantity-reconciliation-discovery';

const discovery = JSON.parse(readFileSync(DISCOVERY_OUTPUT_PATH, 'utf8'));
const replay = JSON.parse(readFileSync(REPLAY_OUTPUT_PATH, 'utf8'));
const post25cRec = JSON.parse(readFileSync(POST_25C_RECONCILIATION_PATH, 'utf8'));
const hv01ApiEvidence = JSON.parse(
  readFileSync('hv-logs/app-25a-a-r1-hv01-api-evidence.json', 'utf8'),
);

describe('APP-25B — Quantity Reconciliation (Remaining XP × Atlas Domestic Gaps)', () => {
  it('detects all 15 in-scope remaining quantity gaps ordered by BRL impact with exact XP vs Atlas deltas', () => {
    const gaps = discovery.gaps as GapDiscoveryEntry[];
    expect(gaps).toHaveLength(15);

    // Strictly ordered by pureQtyImpactAtXpPrice DESC
    for (let i = 1; i < gaps.length; i += 1) {
      expect(Number(gaps[i - 1]!.pureQtyImpactAtXpPrice)).toBeGreaterThanOrEqual(
        Number(gaps[i]!.pureQtyImpactAtXpPrice),
      );
    }

    const byTicker = new Map(gaps.map((g) => [g.ticker, g]));
    expect(byTicker.get('MXRF11')).toMatchObject({ xpQty: '1571', atlasQty: '620', delta: '951' });
    expect(byTicker.get('WIZC3')).toMatchObject({ xpQty: '1200', atlasQty: '200', delta: '1000' });
    expect(byTicker.get('FESA4')).toMatchObject({ xpQty: '1500', atlasQty: '300', delta: '1200' });
    expect(byTicker.get('VGIP11')).toMatchObject({ xpQty: '210', atlasQty: '125', delta: '85' });
    expect(byTicker.get('HYPE3')).toMatchObject({ xpQty: '400', atlasQty: '200', delta: '200' });
    expect(byTicker.get('HGLG11')).toMatchObject({ xpQty: '58', atlasQty: '27', delta: '31' });
    expect(byTicker.get('SNEL11')).toMatchObject({ xpQty: '3023', atlasQty: '2540', delta: '483' });
    expect(byTicker.get('KNRI11')).toMatchObject({ xpQty: '30', atlasQty: '9', delta: '21' });
    expect(byTicker.get('EZTC3')).toMatchObject({ xpQty: '1471', atlasQty: '1200', delta: '271' });
    expect(byTicker.get('SNID11')).toMatchObject({ xpQty: '310', atlasQty: '85', delta: '225' });
    expect(byTicker.get('SNCI11')).toMatchObject({ xpQty: '150', atlasQty: '123', delta: '27' });
    expect(byTicker.get('EGIE3')).toMatchObject({ xpQty: '280', atlasQty: '200', delta: '80' });
    expect(byTicker.get('FLRY3')).toMatchObject({ xpQty: '315', atlasQty: '300', delta: '15' });
    expect(byTicker.get('SOJA3')).toMatchObject({ xpQty: '943', atlasQty: '900', delta: '43' });
    expect(byTicker.get('COGN3')).toMatchObject({ xpQty: '330', atlasQty: '300', delta: '30' });
  });

  it('confirms IRBR3 and SNAG11 (APP-25C-R1) do not reappear as quantity or corporate-action gaps', () => {
    const tickers = new Set((discovery.gaps as GapDiscoveryEntry[]).map((g) => g.ticker));
    expect(tickers.has('IRBR3')).toBe(false);
    expect(tickers.has('SNAG11')).toBe(false);
    expect(post25cRec.waterfall.components.corporateActionGaps.count).toBe(0);

    // Out-of-scope XP-only and mapping gaps must never contaminate APP-25B
    expect(tickers.has('ISAE4')).toBe(false);
    expect(tickers.has('MBRF3')).toBe(false);
    expect(tickers.has('MRFG3')).toBe(false);
    expect(tickers.has('PMLL11')).toBe(false);
    expect(tickers.has('MALL11')).toBe(false);
  });

  it('confirms ITSA4, JHSF3, and SAPR4 (APP-25A-A-R1) remain COMPLETE and excluded from APP-25B writes', () => {
    const tickers = new Set((discovery.gaps as GapDiscoveryEntry[]).map((g) => g.ticker));
    expect(tickers.has('ITSA4')).toBe(false);
    expect(tickers.has('JHSF3')).toBe(false);
    expect(tickers.has('SAPR4')).toBe(false);

    const positions = new Map<string, { quantity: string; costBasisStatus: string }>(
      hv01ApiEvidence.positionsAssets.map((p: { ticker: string; quantity: string; costBasisStatus: string }) => [
        p.ticker,
        p,
      ]),
    );
    expect(positions.get('ITSA4')).toMatchObject({ quantity: '1000.54', costBasisStatus: 'KNOWN' });
    expect(positions.get('JHSF3')).toMatchObject({ quantity: '400', costBasisStatus: 'KNOWN' });
    expect(positions.get('SAPR4')).toMatchObject({ quantity: '2500', costBasisStatus: 'KNOWN' });
  });

  it('simulates WIZC3 proposed B3 WIZS3->WIZC3 buys to close exact XP target 1200 with full cost lineage and zero artificial realized gain', () => {
    const existingWizc3Buy = TransactionFactory.createBuy({
      id: 'c226bcd4-b9f6-488a-a390-0792e899fb42',
      portfolioId: APP25B_PORTFOLIO_ID,
      accountId: APP25B_ACCOUNT_ID,
      assetId: APP25B_WIZC3_ASSET_ID,
      currency: 'BRL',
      tradeDate: '2024-06-13',
      quantity: '200',
      unitPrice: '5.85',
      source: 'BROKER_NOTE',
      provider: 'B3',
      notes: 'Existing WIZC3 buy',
      createdAt: new Date('2024-06-13T15:00:00.000Z'),
    });

    const sim = simulateWizc3Replay([existingWizc3Buy]);
    expect(sim.exactTargetMatch).toBe(true);
    expect(sim.before).toMatchObject({
      quantity: '200',
      totalCost: '1170',
      averageCost: '5.85',
      costBasisStatus: 'KNOWN',
      lotCount: 1,
      realizedGain: '0',
    });
    expect(sim.after).toMatchObject({
      quantity: '1200',
      totalCost: '8559',
      averageCost: '7.1325',
      costBasisStatus: 'KNOWN',
      lotCount: 4,
      realizedGain: '0',
    });
    expect(sim.artificialRealizedGain).toBe(false);
    expect(replay.meta.persisted).toBe(false);
    expect(replay.reconciliationProjectionIfR1Applied.projectedGrossGapAfterR1Brl).toBe('82498.2114');
  });

  it('blocks write eligibility whenever cost is unknown or a separate corporate action phase is required', () => {
    const gaps = discovery.gaps as GapDiscoveryEntry[];
    for (const gap of gaps) {
      if (!gap.costKnown) {
        expect(gap.writeEligible).toBe(false);
        expect(gap.proposedEvents).toHaveLength(0);
      }
      if (gap.requiresSeparateCorporateActionPhase) {
        expect(gap.writeEligible).toBe(false);
      }
      if (gap.writeEligible) {
        expect(gap.confidence).toBe('PROVEN');
        expect(gap.costKnown).toBe(true);
        expect(gap.proposedEvents.length).toBeGreaterThan(0);
      }
    }
    expect(discovery.writeEligibleBatchR1).toEqual(['WIZC3']);
  });

  it('rejects duplicate proposed events that already exist in the ledger', () => {
    const proposedTxs = buildProposedBuyTransactions(WIZC3_PROPOSED_EVENTS);
    expect(isDuplicateOfExisting(WIZC3_PROPOSED_EVENTS[0]!, proposedTxs)).toBe(true);
    expect(() => simulateWizc3Replay(proposedTxs)).toThrow(/APP_25B_DUPLICATE_EVENT_PROPOSED/);
  });

  it('guarantees zero Owner DB mutation and zero market-provider calls during discovery', () => {
    expect(discovery.meta.zeroOwnerDbWrites).toBe(true);
    expect(discovery.meta.zeroProviderCalls).toBe(true);
    expect(discovery.meta.zeroMigrations).toBe(true);
    expect(discovery.ownerDbUnchanged).toBe(true);
    expect(discovery.ownerDbBaseline).toEqual({
      transactions: 180,
      transferCostReconstructions: 1,
      transferCostReconstructionLots: 3,
      radarSnapshots: 549,
      attentionSignals: 283,
      marketQuotes: 52433,
      sessions: 14,
      migrations: 62,
    });
    expect(discovery.ownerDbPostDiscovery).toEqual(discovery.ownerDbBaseline);

    // Static guard: discovery script never imports any market-data provider
    const source = readFileSync('scripts/app-25b-quantity-reconciliation-discovery.ts', 'utf8');
    expect(source).not.toMatch(/brapi|stooq|yahoo|market-data-engine/i);
  });
});
