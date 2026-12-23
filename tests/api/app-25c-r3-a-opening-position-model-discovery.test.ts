import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildOpeningIdempotencyKey,
  runReferenceOpeningReplay,
  serializeReferenceOpeningEvent,
  type ReferenceOpeningPositionEvent,
} from '../../scripts/app-25c-r3-a-opening-reference-model';

const architecture = JSON.parse(
  readFileSync('hv-logs/app-25c-r3-a-opening-model-architecture.json', 'utf8'),
);
const options = JSON.parse(
  readFileSync('hv-logs/app-25c-r3-a-opening-model-options.json', 'utf8'),
);
const fesa4ReplayArtifact = JSON.parse(
  readFileSync('hv-logs/app-25c-r3-a-fesa4-reference-replay.json', 'utf8'),
);
const contract = JSON.parse(
  readFileSync('hv-logs/app-25c-r3-a-opening-model-contract.json', 'utf8'),
);
const impact = JSON.parse(
  readFileSync('hv-logs/app-25c-r3-a-opening-model-impact.json', 'utf8'),
);

function makeOpening(overrides: Partial<ReferenceOpeningPositionEvent> = {}): ReferenceOpeningPositionEvent {
  const base = {
    type: 'OPENING_POSITION' as const,
    id: 'opn-1',
    portfolioId: '00000000-0000-4000-8000-000000000002',
    accountId: '00000000-0000-4000-8000-000000000005',
    assetId: '1ee41578-ed67-47f6-8721-53cb44f914fa',
    ticker: 'FESA4',
    currency: 'BRL' as const,
    reconstructionBoundaryDate: '2019-12-31',
    quantity: '100',
    totalCost: null as string | null,
    provenance: {
      sourceType: 'B3_ANNUAL_REPORT' as const,
      sourceName: 'B3 Annual Report',
      sourceDocument: 'relatorio-consolidado-anual-2020.xlsx',
      sourceDate: '2020-12-31',
      evidenceReference: 'Posição - Ações R3',
      confidence: 'PROVEN' as const,
      reconstructionReason: 'Pre-horizon position',
      phase: 'APP-25C-R3-A',
      policyVersion: 'HISTORICAL_OPENING_POSITION_V1',
    },
    ...overrides,
  };
  return {
    ...base,
    idempotencyKey:
      overrides.idempotencyKey ??
      buildOpeningIdempotencyKey({
        portfolioId: base.portfolioId,
        accountId: base.accountId,
        assetId: base.assetId,
        reconstructionBoundaryDate: base.reconstructionBoundaryDate,
        sourceDocument: base.provenance.sourceDocument,
        quantity: base.quantity,
      }),
  };
}

describe('APP-25C-R3-A — Historical Opening Position Model Discovery (Read-Only Reference Contract)', () => {
  it('known-cost opening (100 @ 1000) produces COMPLETE status with exact totalCost and averageCost', () => {
    const res = runReferenceOpeningReplay(
      [makeOpening({ quantity: '100', totalCost: '1000' })],
      { close: '12', currency: 'BRL' },
    );
    expect(res.quantity).toBe('100');
    expect(res.totalCost).toBe('1000');
    expect(res.averageCost).toBe('10');
    expect(res.costBasisStatus).toBe('KNOWN');
    expect(res.overallComplete).toBe(true);
    expect(res.fiscalStatus).toBe('COMPLETE');
    expect(res.valuationMarketValue).toBe('1200');
  });

  it('unknown-cost opening (100 @ null) keeps valid quantity & valuation, INCOMPLETE cost, and NEVER defaults to 0', () => {
    const opening = makeOpening({ quantity: '100', totalCost: null });
    const serialized = serializeReferenceOpeningEvent(opening);
    expect(serialized.type).toBe('OPENING_POSITION');
    expect(serialized.type).not.toBe('BUY');
    expect(serialized.totalCost).toBeNull();
    expect(serialized.totalCost).not.toBe('0');
    expect(serialized.costBasisStatus).toBe('INCOMPLETE');

    const res = runReferenceOpeningReplay([opening], { close: '5.23', currency: 'BRL' });
    expect(res.quantity).toBe('100');
    expect(res.totalCost).toBeNull();
    expect(res.averageCost).toBeNull();
    expect(res.costBasisStatus).toBe('INCOMPLETE');
    expect(res.overallComplete).toBe(false);
    expect(res.fiscalStatus).toBe('BLOCKED_INCOMPLETE_COST');
    expect(res.performanceCostBasisReady).toBe(false);
    expect(res.valuationMarketValue).toBe('523');
  });

  it('SPLIT 1:4 on unknown-cost opening transforms 100 -> 400 and propagates UNKNOWN -> UNKNOWN', () => {
    const res = runReferenceOpeningReplay([
      makeOpening({ quantity: '100', totalCost: null }),
      { type: 'SPLIT', id: 'split-1', tradeDate: '2024-01-24', factor: '4' },
    ]);
    expect(res.quantity).toBe('400');
    expect(res.unknownCostQuantity).toBe('400');
    expect(res.totalCost).toBeNull();
    expect(res.averageCost).toBeNull();
    expect(res.costBasisStatus).toBe('INCOMPLETE');
  });

  it('SELL from unknown-cost opening reduces quantity (100 -> 80) and records INCOMPLETE disposal with null realized gain (no fake gain)', () => {
    const res = runReferenceOpeningReplay([
      makeOpening({ quantity: '100', totalCost: null }),
      { type: 'SELL', id: 'sell-1', tradeDate: '2021-02-08', quantity: '20', unitPrice: '23', currency: 'BRL' },
    ]);
    expect(res.quantity).toBe('80');
    expect(res.realizedDisposals).toHaveLength(1);
    expect(res.realizedDisposals[0]!.netProceeds).toBe('460');
    expect(res.realizedDisposals[0]!.costBasisRemoved).toBeNull();
    expect(res.realizedDisposals[0]!.realizedGainLoss).toBeNull();
    expect(res.realizedDisposals[0]!.status).toBe('INCOMPLETE');
    expect(res.costBasisStatus).toBe('INCOMPLETE');
  });

  it('mixed known + unknown (100 unknown + BUY 50 @ 10) tracks known component and keeps overallComplete = false without inventing aggregate avg', () => {
    const res = runReferenceOpeningReplay([
      makeOpening({ quantity: '100', totalCost: null }),
      { type: 'BUY', id: 'buy-1', tradeDate: '2025-12-17', quantity: '50', unitPrice: '10', currency: 'BRL' },
    ]);
    expect(res.quantity).toBe('150');
    expect(res.knownCostQuantity).toBe('50');
    expect(res.unknownCostQuantity).toBe('100');
    expect(res.knownTotalCost).toBe('500');
    expect(res.totalCost).toBeNull();
    expect(res.averageCost).toBeNull();
    expect(res.overallComplete).toBe(false);
    expect(res.costBasisStatus).toBe('INCOMPLETE');
  });

  it('FESA4 full reference replay (400 - 100 -> 300 x 4 -> 1200 + 300 -> 1500) closes at XP 1500 with residual 0 and INCOMPLETE fiscal fail-closed', () => {
    expect(fesa4ReplayArtifact.persisted).toBe(false);
    expect(fesa4ReplayArtifact.ownerDbFesa4CurrentQty).toBe('300');
    expect(fesa4ReplayArtifact.simulatedFinalQty).toBe('1500');
    expect(fesa4ReplayArtifact.xpResidual).toBe('0');
    expect(fesa4ReplayArtifact.replayResult.knownCostQuantity).toBe('300');
    expect(fesa4ReplayArtifact.replayResult.unknownCostQuantity).toBe('1200');
    expect(fesa4ReplayArtifact.replayResult.knownTotalCost).toBe('2100');
    expect(fesa4ReplayArtifact.replayResult.totalCost).toBeNull();
    expect(fesa4ReplayArtifact.replayResult.costBasisStatus).toBe('INCOMPLETE');
    expect(fesa4ReplayArtifact.replayResult.fiscalStatus).toBe('BLOCKED_INCOMPLETE_COST');
    expect(fesa4ReplayArtifact.replayResult.realizedDisposals[0].status).toBe('INCOMPLETE');
  });

  it('enforces deterministic idempotency: duplicate opening with same identity is rejected', () => {
    const op1 = makeOpening({ id: 'opn-a', quantity: '400', totalCost: null });
    const op2 = makeOpening({ id: 'opn-b', quantity: '400', totalCost: null });
    expect(op1.idempotencyKey).toBe(op2.idempotencyKey);
    expect(() => runReferenceOpeningReplay([op1, op2])).toThrow(/DUPLICATE_OPENING_POSITION/);
  });

  it('verifies all 5 discovery artifacts, recommended Option A, and 12 closed assets unchanged', () => {
    expect(architecture.recommendedOption).toBe('OPTION_A_CANONICAL_LEDGER_OPENING_POSITION_TYPE');
    expect(architecture.singleSourceOfTruthPreserved).toBe(true);
    expect(options.selectedOption).toBe('A');
    expect(options.options).toHaveLength(4);
    expect(contract.transactionType).toBe('OPENING_POSITION');
    expect(impact.layers.databaseSchema.migrationCreatedInR3A).toBe(false);

    expect(architecture.closedAssetsSmoke).toEqual({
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
      FESA4_CURRENT_UNMODIFIED: '300',
    });
  });
});
