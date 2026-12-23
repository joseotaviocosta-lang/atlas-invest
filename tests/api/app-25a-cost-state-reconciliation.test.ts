import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { Money, Transaction, TransactionFactory } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import type { CostBasisEvidenceRow } from '@atlas/database';
import { PortfolioLedgerService } from '../../apps/api/src/application/portfolios/portfolio-ledger.service';
import { PortfolioReadModelMapper } from '../../apps/api/src/application/portfolios/mappers/portfolio-read-model.mapper';
import { buildCostEvidenceReconstructions } from '../../apps/api/src/application/portfolios/cost-evidence-ledger-overlay';

/**
 * APP-25A-A — cost-state reconciliation.
 *
 * Reproduces the real owner baseline (JHSF3/SAPR4/ITSA4): a historical
 * TRANSFER_IN with unknown cost, a verified cost evidence pool, and one
 * historical sale. Fiscal coverage is complete from the evidence rows; these
 * tests prove the portfolio read model now derives the same known cost without
 * any database write, new evidence, new reconstruction or ledger mutation.
 */

const PORTFOLIO = '00000000-0000-4000-8000-000000000002';
const ACCOUNT = '00000000-0000-4000-8000-000000000005';
const ASSETS = {
  ITSA4: '45fdffad-c00e-4ee0-a35f-447cac367a9d',
  JHSF3: '531dfa89-6af2-4b82-b58a-c40846293e21',
  SAPR4: 'b7b2c97c-d98d-46c0-a8a7-f612e9afec6e',
} as const;

function transactionLedger(): Transaction[] {
  return [
    TransactionFactory.createTransfer({
      id: 'a994483b-f884-4d17-86cf-4e9b58b2038e',
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSETS.ITSA4,
      type: 'TRANSFER_IN',
      quantity: '1200.54',
      currency: 'BRL',
      tradeDate: '2025-12-31',
      source: 'B3',
      provider: 'B3',
    }),
    TransactionFactory.createSell({
      id: 'b5097c50-7040-4b9f-963a-543b9ed4164b',
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSETS.ITSA4,
      quantity: '200',
      unitPrice: '16.10',
      currency: 'BRL',
      tradeDate: '2026-10-08',
      source: 'B3',
      provider: 'B3',
    }),
    TransactionFactory.createTransfer({
      id: '04dd37d7-d41a-46c5-800b-314a4a690bbb',
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSETS.JHSF3,
      type: 'TRANSFER_IN',
      quantity: '600',
      currency: 'BRL',
      tradeDate: '2025-12-31',
      source: 'B3',
      provider: 'B3',
    }),
    TransactionFactory.createSell({
      id: 'ef2b73f4-5014-4aaf-bdab-bc0fa4c05cc8',
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSETS.JHSF3,
      quantity: '200',
      unitPrice: '13.22',
      currency: 'BRL',
      tradeDate: '2026-10-08',
      source: 'B3',
      provider: 'B3',
    }),
    TransactionFactory.createTransfer({
      id: 'aa9fae27-92e3-4503-a0af-bd900843d396',
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSETS.SAPR4,
      type: 'TRANSFER_IN',
      quantity: '3300',
      currency: 'BRL',
      tradeDate: '2025-12-31',
      source: 'B3',
      provider: 'B3',
    }),
    TransactionFactory.createSell({
      id: '7792187f-6be5-4d69-8d69-7e473ff15fb8',
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSETS.SAPR4,
      quantity: '800',
      unitPrice: '8.05',
      currency: 'BRL',
      tradeDate: '2026-10-07',
      source: 'B3',
      provider: 'B3',
    }),
  ];
}

function evidenceRow(
  overrides: Partial<CostBasisEvidenceRow> & {
    id: string;
    assetId: string;
    quantityCovered: string;
    totalCost: string;
    unitCost: string;
  },
): CostBasisEvidenceRow {
  return {
    portfolioId: PORTFOLIO,
    accountId: ACCOUNT,
    evidenceType: 'BROKERAGE_NOTE',
    source: 'MANUAL_CONFIRMED',
    currency: 'BRL',
    acquisitionDate: '2018-10-10',
    status: 'VERIFIED',
    version: 2,
    supersedesId: null,
    fingerprint: `fp-${overrides.id}`,
    confirmedBy: '00000000-0000-4000-8000-000000000001',
    confirmedAt: new Date('2026-11-18T10:40:00.000Z'),
    rejectedReason: null,
    createdAt: new Date('2026-11-18T10:00:00.000Z'),
    evidenceDate: null,
    sourceReference: `DOC-${overrides.assetId}`,
    notes: null,
    ...overrides,
  };
}

/** Only the current VERIFIED revisions the repository would return. */
function currentVerifiedEvidence(): CostBasisEvidenceRow[] {
  return [
    evidenceRow({
      id: 'itsa-1000',
      assetId: ASSETS.ITSA4,
      quantityCovered: '1000',
      unitCost: '8.08',
      totalCost: '8080',
    }),
    evidenceRow({
      id: 'itsa-054',
      assetId: ASSETS.ITSA4,
      quantityCovered: '0.54',
      unitCost: '8.08',
      totalCost: '4.3632',
    }),
    evidenceRow({
      id: 'itsa-200',
      assetId: ASSETS.ITSA4,
      quantityCovered: '200',
      unitCost: '8.08',
      totalCost: '1616',
    }),
    evidenceRow({
      id: 'jhsf-400',
      assetId: ASSETS.JHSF3,
      quantityCovered: '400',
      unitCost: '7.48',
      totalCost: '2992',
    }),
    evidenceRow({
      id: 'jhsf-200',
      assetId: ASSETS.JHSF3,
      quantityCovered: '200',
      unitCost: '7.48',
      totalCost: '1496',
    }),
    evidenceRow({
      id: 'sapr-2500',
      assetId: ASSETS.SAPR4,
      quantityCovered: '2500',
      unitCost: '3.47',
      totalCost: '8675',
    }),
    evidenceRow({
      id: 'sapr-800',
      assetId: ASSETS.SAPR4,
      quantityCovered: '800',
      unitCost: '3.47',
      totalCost: '2776',
    }),
  ];
}

function persistedItsa4Reconstruction() {
  return {
    record: {
      id: '8b9691f4-bc88-4a86-8de0-62189ce3790a',
      eventId: 'tcr_33c6c256c219b1a652862f39',
      portfolioId: PORTFOLIO,
      assetId: ASSETS.ITSA4,
      accountId: ACCOUNT,
      sourceTransferTransactionId: 'a994483b-f884-4d17-86cf-4e9b58b2038e',
      gapId: 'evg_3e4ae2299545c8e8',
      quantityCovered: '1200.54',
      declaredTotalCost: '9700.3632',
      declaredUnitCost: '8.08',
      currency: 'BRL',
      acquisitionDate: '2018-10-10',
      evidenceStrength: 'OWNER_DECLARATION_ONLY',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
      evidenceFingerprint: 'evidence-fp',
      ledgerFingerprint: 'ledger-fp',
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
      policyId: 'C',
      sourceType: 'OWNER_DECLARATION_CONFIRMED',
      sourceReference: 'cost_basis_evidence',
      reason: 'OWNER_DECLARED_HISTORICAL_COST_WITHOUT_PRIMARY_DOCUMENT',
      priorInstitutionStatus: 'UNKNOWN',
      priorInstitutionName: null,
      actorPrincipalId: '00000000-0000-4000-8000-000000000001',
      acknowledgementKey: 'OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1',
      fingerprint: 'tcr_33c6c256c219b1a652862f39',
      status: 'ACTIVE' as const,
      supersedesId: null,
      recordedAt: new Date('2026-11-26T22:47:08.346Z'),
      createdAt: new Date('2026-11-26T22:47:08.365Z'),
    },
    lots: [
      {
        id: 'lot-200',
        reconstructionId: '8b9691f4-bc88-4a86-8de0-62189ce3790a',
        evidenceRecordId: 'itsa-200',
        evidenceVersion: 2,
        quantityCovered: '200',
        unitCost: '8.08',
        totalCost: '1616',
        currency: 'BRL',
        acquisitionDate: '2018-10-10',
        source: 'MANUAL_CONFIRMED',
        sourceReference: 'app',
      },
      {
        id: 'lot-1000',
        reconstructionId: '8b9691f4-bc88-4a86-8de0-62189ce3790a',
        evidenceRecordId: 'itsa-1000',
        evidenceVersion: 2,
        quantityCovered: '1000',
        unitCost: '8.08',
        totalCost: '8080',
        currency: 'BRL',
        acquisitionDate: '2018-10-10',
        source: 'MANUAL_CONFIRMED',
        sourceReference: 'app xp',
      },
      {
        id: 'lot-054',
        reconstructionId: '8b9691f4-bc88-4a86-8de0-62189ce3790a',
        evidenceRecordId: 'itsa-054',
        evidenceVersion: 2,
        quantityCovered: '0.54',
        unitCost: '8.08',
        totalCost: '4.3632',
        currency: 'BRL',
        acquisitionDate: '2018-10-10',
        source: 'MANUAL_CONFIRMED',
        sourceReference: 'app',
      },
    ],
  };
}

function makeLedger(options?: {
  evidence?: CostBasisEvidenceRow[];
  reconstructions?: ReturnType<typeof persistedItsa4Reconstruction>[];
}) {
  const writes = { evidenceCreate: 0, reconstructionCreate: 0, transactionCreate: 0 };
  const transactions = transactionLedger();
  const evidence = options?.evidence ?? currentVerifiedEvidence();
  const reconstructions = options?.reconstructions ?? [persistedItsa4Reconstruction()];
  const ledger = new PortfolioLedgerService(
    {
      findByPortfolioId: async () => transactions,
      create: async () => {
        writes.transactionCreate += 1;
        throw new Error('write forbidden in APP-25A-A');
      },
    } as never,
    {
      listActiveByPortfolio: async () => reconstructions,
      create: async () => {
        writes.reconstructionCreate += 1;
        throw new Error('write forbidden in APP-25A-A');
      },
    } as never,
    {
      listCurrentByScope: async () => evidence,
      create: async () => {
        writes.evidenceCreate += 1;
        throw new Error('write forbidden in APP-25A-A');
      },
    } as never,
  );
  return { ledger, writes, transactions, evidence, reconstructions };
}

async function statePositions(options?: {
  evidence?: CostBasisEvidenceRow[];
  reconstructions?: ReturnType<typeof persistedItsa4Reconstruction>[];
}) {
  const harness = makeLedger(options);
  const effective = await harness.ledger.load({ portfolioId: PORTFOLIO });
  const replayed = replayPortfolio({
    portfolioId: PORTFOLIO,
    transactions: effective.transactions,
  });
  return { ...harness, effective, replayed };
}

describe('APP-25A-A: JHSF3/SAPR4 fiscal cost state vs portfolio read model', () => {
  it('JHSF3: fiscal-complete verified cost becomes a known portfolio cost', async () => {
    const { replayed } = await statePositions();
    const position = replayed.state.assets.get(ASSETS.JHSF3)!;

    expect(position.quantity.value).toBe('400');
    expect(position.costBasisStatus).toBe('KNOWN');
    expect(position.totalCost?.amount).toBe('2992');
    expect(position.averageCost?.amount).toBe('7.48');
  });

  it('SAPR4: fiscal-complete verified cost becomes a known portfolio cost', async () => {
    const { replayed } = await statePositions();
    const position = replayed.state.assets.get(ASSETS.SAPR4)!;

    expect(position.quantity.value).toBe('2500');
    expect(position.costBasisStatus).toBe('KNOWN');
    expect(position.totalCost?.amount).toBe('8675');
    expect(position.averageCost?.amount).toBe('3.47');
  });

  it('does not change custody quantity versus the raw ledger', async () => {
    const raw = replayPortfolio({ portfolioId: PORTFOLIO, transactions: transactionLedger() });
    const { replayed } = await statePositions();

    for (const assetId of Object.values(ASSETS)) {
      const before = raw.state.assets.get(assetId);
      const after = replayed.state.assets.get(assetId);
      expect(after?.quantity.value).toBe(before?.quantity.value);
    }
  });

  it('does not duplicate the canonical ITSA4 reconstruction already persisted', async () => {
    const { effective } = await statePositions();
    const itsaApplied = effective.applied.filter((item) => item.assetId === ASSETS.ITSA4);
    expect(itsaApplied).toHaveLength(1);
    expect(itsaApplied[0]?.eventId).toBe('tcr_33c6c256c219b1a652862f39');

    const itsaSynthetic = effective.applied
      .filter((item) => item.assetId === ASSETS.ITSA4)
      .flatMap((item) => item.syntheticBuyIds);
    expect(itsaSynthetic).toHaveLength(3);
  });

  it('preserves owner-declaration provenance and never promotes it to a primary document', async () => {
    const { effective } = await statePositions();
    const jhsf = effective.applied.find((item) => item.assetId === ASSETS.JHSF3)!;
    const sapr = effective.applied.find((item) => item.assetId === ASSETS.SAPR4)!;

    for (const applied of [jhsf, sapr]) {
      expect(applied.evidenceStrength).toBe('OWNER_DECLARATION_ONLY');
      expect(applied.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
      expect(applied.policyVersion).toBe('PORTFOLIO_COST_EVIDENCE_OVERLAY_V1');
    }
  });

  it('remaining cost after the historical sale is exact (average-cost consumption)', async () => {
    const { replayed } = await statePositions();

    const jhsfSale = replayed.state.realizedDisposals.find(
      (row) => String(row.transactionId) === 'ef2b73f4-5014-4aaf-bdab-bc0fa4c05cc8',
    )!;
    expect(jhsfSale.status).toBe('KNOWN');
    expect(jhsfSale.costBasisRemoved?.amount).toBe('1496');
    expect(jhsfSale.realizedGainLoss?.amount).toBe('1148');

    const saprSale = replayed.state.realizedDisposals.find(
      (row) => String(row.transactionId) === '7792187f-6be5-4d69-8d69-7e473ff15fb8',
    )!;
    expect(saprSale.status).toBe('KNOWN');
    expect(saprSale.costBasisRemoved?.amount).toBe('2776');
    expect(saprSale.realizedGainLoss?.amount).toBe('3664');
  });

  it('keeps PENDING when evidence does not cover the full transferred quantity', async () => {
    const partial = currentVerifiedEvidence().filter((row) => row.id !== 'jhsf-200');
    const { replayed } = await statePositions({ evidence: partial });

    const jhsf = replayed.state.assets.get(ASSETS.JHSF3)!;
    expect(jhsf.costBasisStatus).toBe('INCOMPLETE');
    expect(jhsf.totalCost).toBeUndefined();
    expect(jhsf.averageCost).toBeUndefined();

    // SAPR4 still reconciles: one partial asset never breaks another.
    const sapr = replayed.state.assets.get(ASSETS.SAPR4)!;
    expect(sapr.costBasisStatus).toBe('KNOWN');
  });

  it('ignores non-VERIFIED / unknown-cost rows (unknown is never zero)', async () => {
    const evidence = currentVerifiedEvidence().map((row) =>
      row.id === 'sapr-2500'
        ? { ...row, status: 'REVIEW_REQUIRED' as const }
        : row.id === 'sapr-800'
          ? { ...row, totalCost: null }
          : row,
    );
    const { replayed } = await statePositions({ evidence });

    const sapr = replayed.state.assets.get(ASSETS.SAPR4)!;
    expect(sapr.costBasisStatus).toBe('INCOMPLETE');
    expect(sapr.totalCost).toBeUndefined();
    expect(sapr.averageCost).toBeUndefined();
  });

  it('read-model mapper exposes the reconciled values as decimal strings', async () => {
    const { replayed } = await statePositions();
    const positions = PortfolioReadModelMapper.toPositionsReadModel(replayed, PORTFOLIO);
    const byId = new Map(positions.positions.map((p) => [p.assetId, p]));

    expect(byId.get(ASSETS.JHSF3)).toMatchObject({
      quantity: '400',
      costBasisStatus: 'KNOWN',
      totalCost: { amount: '2992', currency: 'BRL' },
      averageCost: { amount: '7.48', currency: 'BRL' },
    });
    expect(byId.get(ASSETS.SAPR4)).toMatchObject({
      quantity: '2500',
      costBasisStatus: 'KNOWN',
      totalCost: { amount: '8675', currency: 'BRL' },
      averageCost: { amount: '3.47', currency: 'BRL' },
    });
  });

  it('performs zero financial writes and leaves evidence/transactions untouched', async () => {
    const { writes, transactions, evidence } = await statePositions();
    expect(writes).toEqual({ evidenceCreate: 0, reconstructionCreate: 0, transactionCreate: 0 });
    expect(transactions).toHaveLength(6);
    expect(evidence).toHaveLength(7);
  });

  it('is decimal-exact for fractional lots (no float drift)', () => {
    const fractionalQuantity = '10.000000000000000001';
    const fractionalUnitCost = '3.123456789012345678';
    const fractionalTotal = Money.from(fractionalUnitCost, 'BRL').multiply(
      fractionalQuantity,
    ).amount;
    const fractional = evidenceRow({
      id: 'fractional',
      assetId: ASSETS.JHSF3,
      quantityCovered: fractionalQuantity,
      unitCost: fractionalUnitCost,
      totalCost: fractionalTotal,
    });
    const transfer = TransactionFactory.createTransfer({
      id: '11111111-1111-4111-8111-111111111111',
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSETS.JHSF3,
      type: 'TRANSFER_IN',
      quantity: fractionalQuantity,
      currency: 'BRL',
      tradeDate: '2025-12-31',
      source: 'B3',
      provider: 'B3',
    });
    const overlays = buildCostEvidenceReconstructions({
      portfolioId: PORTFOLIO,
      transactions: [transfer],
      evidence: [fractional],
      persistedReconstructionTransferIds: new Set(),
    });
    expect(overlays).toHaveLength(1);
    expect(overlays[0]?.quantityCovered).toBe(fractionalQuantity);
    expect(overlays[0]?.declaredTotalCost).toBe(fractionalTotal);
  });

  it('evidence discovery can opt out of the read-model overlay', async () => {
    const harness = makeLedger();
    const effective = await harness.ledger.load({
      portfolioId: PORTFOLIO,
      includeCostEvidenceOverlay: false,
    });
    expect(effective.applied.map((item) => item.assetId)).toEqual([ASSETS.ITSA4]);

    const replayed = replayPortfolio({
      portfolioId: PORTFOLIO,
      transactions: effective.transactions,
    });
    expect(replayed.state.assets.get(ASSETS.JHSF3)?.costBasisStatus).toBe('INCOMPLETE');
  });
});
