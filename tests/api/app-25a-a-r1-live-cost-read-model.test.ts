import 'reflect-metadata';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Money, Quantity, Transaction, TransactionFactory } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import type { CostBasisEvidenceRow } from '@atlas/database';
import { mapToAssetPositionDetailViewModel } from '../../packages/ui/src/view-models/asset-position-detail.view-model';
import {
  mapToPortfolioOverviewViewModel,
  type PortfolioStateDto,
} from '../../packages/ui/src/view-models/portfolio-overview.view-model';
import { PortfolioLedgerService } from '../../apps/api/src/application/portfolios/portfolio-ledger.service';
import { PortfolioReadModelMapper } from '../../apps/api/src/application/portfolios/mappers/portfolio-read-model.mapper';
import { GetPortfolioStateUseCase } from '../../apps/api/src/application/portfolios/get-portfolio-state.use-case';
import { GetAnnualPositionReportUseCase } from '../../apps/api/src/application/fiscal/get-annual-position-report.use-case';

/**
 * APP-25A-A-R1 — live cost read-model reconciliation.
 *
 * Locks the effective-ledger contract across the service, application use case,
 * API read model and frontend view-model. The observed pilot failure was a
 * stale API entrypoint (`dist/main.js`) that predated the verified cost-evidence
 * overlay; these tests ensure the current source path and the shipped esbuild
 * bundle both carry the overlay and expose KNOWN cost for ITSA4/JHSF3/SAPR4.
 */

const PORTFOLIO = '00000000-0000-4000-8000-000000000002';
const ACCOUNT = '00000000-0000-4000-8000-000000000005';
const OWNER = '00000000-0000-4000-8000-000000000001';
const ASSETS = {
  ITSA4: '45fdffad-c00e-4ee0-a35f-447cac367a9d',
  JHSF3: '531dfa89-6af2-4b82-b58a-c40846293e21',
  SAPR4: 'b7b2c97c-d98d-46c0-a8a7-f612e9afec6e',
} as const;
const TICKERS: Record<string, string> = {
  [ASSETS.ITSA4]: 'ITSA4',
  [ASSETS.JHSF3]: 'JHSF3',
  [ASSETS.SAPR4]: 'SAPR4',
};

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
    confirmedBy: OWNER,
    confirmedAt: new Date('2026-11-18T10:40:00.000Z'),
    rejectedReason: null,
    createdAt: new Date('2026-11-18T10:00:00.000Z'),
    evidenceDate: null,
    sourceReference: `DOC-${overrides.assetId}`,
    notes: null,
    ...overrides,
  };
}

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
      actorPrincipalId: OWNER,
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
  extraTransactions?: Transaction[];
}) {
  const writes = { evidenceCreate: 0, reconstructionCreate: 0, transactionCreate: 0 };
  const transactions = [...transactionLedger(), ...(options?.extraTransactions ?? [])];
  const evidence = options?.evidence ?? currentVerifiedEvidence();
  const reconstructions = options?.reconstructions ?? [persistedItsa4Reconstruction()];
  const ledger = new PortfolioLedgerService(
    {
      findByPortfolioId: async () => transactions,
      create: async () => {
        writes.transactionCreate += 1;
        throw new Error('write forbidden in APP-25A-A-R1');
      },
    } as never,
    {
      listActiveByPortfolio: async () => reconstructions,
      create: async () => {
        writes.reconstructionCreate += 1;
        throw new Error('write forbidden in APP-25A-A-R1');
      },
    } as never,
    {
      listCurrentByScope: async () => evidence,
      create: async () => {
        writes.evidenceCreate += 1;
        throw new Error('write forbidden in APP-25A-A-R1');
      },
    } as never,
  );
  return { ledger, writes, transactions };
}

async function effectiveReplay() {
  const harness = makeLedger();
  const effective = await harness.ledger.load({ portfolioId: PORTFOLIO });
  const replayed = replayPortfolio({
    portfolioId: PORTFOLIO,
    transactions: effective.transactions,
  });
  return { ...harness, effective, replayed };
}

function assertTarget(
  position: { quantity: Quantity; totalCost?: Money; averageCost?: Money; costBasisStatus: string } | undefined,
  expected: { quantity: string; totalCost: string; averageCost: string },
) {
  expect(position).toBeDefined();
  expect(position!.quantity.equals(Quantity.from(expected.quantity))).toBe(true);
  expect(position!.costBasisStatus).toBe('KNOWN');
  expect(position!.totalCost?.equals(Money.from(expected.totalCost, 'BRL'))).toBe(true);
  expect(position!.averageCost?.equals(Money.from(expected.averageCost, 'BRL'))).toBe(true);
}

describe('APP-25A-A-R1: effective ledger service', () => {
  it('reconciles ITSA4 persisted reconstruction', async () => {
    const { replayed } = await effectiveReplay();
    assertTarget(replayed.state.assets.get(ASSETS.ITSA4), {
      quantity: '1000.54',
      totalCost: '8084.3632',
      averageCost: '8.08',
    });
  });

  it('reconciles JHSF3 via verified evidence overlay', async () => {
    const { replayed } = await effectiveReplay();
    assertTarget(replayed.state.assets.get(ASSETS.JHSF3), {
      quantity: '400',
      totalCost: '2992',
      averageCost: '7.48',
    });
  });

  it('reconciles SAPR4 via verified evidence overlay', async () => {
    const { replayed } = await effectiveReplay();
    assertTarget(replayed.state.assets.get(ASSETS.SAPR4), {
      quantity: '2500',
      totalCost: '8675',
      averageCost: '3.47',
    });
  });

  it('fails closed when a BUY/SUBSCRIPTION/BONUS could claim the evidence', async () => {
    const ambiguousBuy = TransactionFactory.createBuy({
      id: '9f1f7c48-8c7a-4d2c-9f7a-4d4f1f0d2c11',
      portfolioId: PORTFOLIO,
      accountId: ACCOUNT,
      assetId: ASSETS.JHSF3,
      quantity: '100',
      unitPrice: '7.48',
      currency: 'BRL',
      tradeDate: '2026-01-10',
      source: 'B3',
      provider: 'B3',
    });
    const harness = makeLedger({ extraTransactions: [ambiguousBuy] });
    const effective = await harness.ledger.load({ portfolioId: PORTFOLIO });
    const replayed = replayPortfolio({
      portfolioId: PORTFOLIO,
      transactions: effective.transactions,
    });
    const jhsf = replayed.state.assets.get(ASSETS.JHSF3);
    expect(jhsf?.quantity.equals(Quantity.from('500'))).toBe(true);
    expect(jhsf?.costBasisStatus).toBe('INCOMPLETE');
    expect(jhsf?.totalCost).toBeUndefined();
    expect(jhsf?.averageCost).toBeUndefined();
    // The ambiguity must never synthesize a completed transfer lot.
    expect(effective.syntheticTransactionIds.has('9f1f7c48-8c7a-4d2c-9f7a-4d4f1f0d2c11')).toBe(false);
  });

  it('does not write financial rows while loading the effective ledger', async () => {
    const { writes } = await effectiveReplay();
    expect(writes.transactionCreate).toBe(0);
    expect(writes.reconstructionCreate).toBe(0);
    expect(writes.evidenceCreate).toBe(0);
  });
});

describe('APP-25A-A-R1: application read model and API use case', () => {
  it('serializes state/positions as KNOWN/COMPLETE, never COST_INCOMPLETE', async () => {
    const { replayed } = await effectiveReplay();
    const state = PortfolioReadModelMapper.toStateReadModel(replayed, PORTFOLIO);
    expect(state.completeness.costBasis).toBe('COMPLETE');
    expect(state.replayMetadata.hasIncompleteCostBasis).toBe(false);

    for (const [assetId, expected] of Object.entries({
      [ASSETS.ITSA4]: { quantity: '1000.54', totalCost: '8084.3632', averageCost: '8.08' },
      [ASSETS.JHSF3]: { quantity: '400', totalCost: '2992', averageCost: '7.48' },
      [ASSETS.SAPR4]: { quantity: '2500', totalCost: '8675', averageCost: '3.47' },
    })) {
      const position = state.positions.find((item) => item.assetId === assetId);
      expect(position).toBeDefined();
      expect(position!.costBasisStatus).toBe('KNOWN');
      expect(position!.quantity).toBe(expected.quantity);
      expect(position!.totalCost?.amount).toBe(expected.totalCost);
      expect(position!.averageCost?.amount).toBe(expected.averageCost);
    }

    const positions = PortfolioReadModelMapper.toPositionsReadModel(replayed, PORTFOLIO);
    for (const assetId of Object.values(ASSETS)) {
      const position = positions.positions.find((item) => item.assetId === assetId);
      expect(position?.costBasisStatus).toBe('KNOWN');
    }
  });

  it('GetPortfolioStateUseCase uses the effective ledger, not the raw transaction repo', async () => {
    const { ledger } = makeLedger();
    const rawTransactionRepo = {
      findByPortfolioId: async () => {
        throw new Error('raw transaction repository must not be used for the live position read model');
      },
    };
    const useCase = new GetPortfolioStateUseCase(
      {
        findById: async () => ({
          id: PORTFOLIO,
          userId: OWNER,
          name: 'Carteira Principal',
          baseCurrency: 'BRL',
          type: 'PERSONAL',
          status: 'ACTIVE',
        }),
      } as never,
      rawTransactionRepo as never,
      undefined,
      undefined,
      ledger,
    );
    const state = await useCase.execute({ portfolioId: PORTFOLIO, userId: OWNER });
    expect(state.completeness.costBasis).toBe('COMPLETE');
    for (const assetId of Object.values(ASSETS)) {
      expect(state.positions.find((item) => item.assetId === assetId)?.costBasisStatus).toBe(
        'KNOWN',
      );
    }
  });

  it('annual fiscal positions use the effective ledger and stay COMPLETE', async () => {
    const { ledger } = makeLedger();
    const useCase = new GetAnnualPositionReportUseCase(
      {
        findByIdAndUserId: async () => ({
          id: PORTFOLIO,
          userId: OWNER,
          name: 'Carteira Principal',
          baseCurrency: 'BRL',
          type: 'PERSONAL',
          status: 'ACTIVE',
        }),
      } as never,
      {
        listByPortfolio: async () => [],
      } as never,
      {
        findByIds: async (ids: string[]) =>
          ids.map((id) => ({
            id,
            ticker: TICKERS[id] ?? id,
            type: 'STOCK',
            exchange: 'BVMF',
            currency: 'BRL',
          })),
      } as never,
      ledger,
    );
    const report = await useCase.execute({
      taxSubjectId: OWNER,
      portfolioId: PORTFOLIO,
      calendarYear: 2026,
    });
    for (const [assetId, expected] of Object.entries({
      [ASSETS.ITSA4]: { quantity: '1000.54', cost: '8084.3632' },
      [ASSETS.JHSF3]: { quantity: '400', cost: '2992' },
      [ASSETS.SAPR4]: { quantity: '2500', cost: '8675' },
    })) {
      const position = report.positions.find((item) => item.assetId === assetId);
      expect(position).toBeDefined();
      expect(position!.quantity).toBe(expected.quantity);
      expect(position!.costBasisStatus).toBe('KNOWN');
      expect(position!.completenessStatus).toBe('COMPLETE');
      expect(position!.totalHistoricalCost).toBe(expected.cost);
    }
  });

  it('frontend overview/detail mappers render known cost, not Custo incompleto', async () => {
    const { replayed } = await effectiveReplay();
    const state = PortfolioReadModelMapper.toStateReadModel(replayed, PORTFOLIO);
    const overview = mapToPortfolioOverviewViewModel(
      state as unknown as PortfolioStateDto,
      { id: PORTFOLIO, name: 'Carteira Principal', type: 'PERSONAL', baseCurrency: 'BRL' } as never,
      [{ id: ACCOUNT, name: 'Custódia Principal' }] as never,
      Object.entries(TICKERS).map(([id, ticker]) => ({ id, ticker, name: ticker })) as never,
    );
    expect(overview.header.hasIncompleteCostBasis).toBe(false);
    expect(overview.completenessNotice.hasIncompletePositions).toBe(false);
    expect(overview.completenessNotice.message).toBeNull();
    for (const ticker of ['ITSA4', 'JHSF3', 'SAPR4']) {
      const item = overview.positions.find((position) => position.ticker === ticker);
      expect(item).toBeDefined();
      expect(item!.costBasisStatus).toBe('KNOWN');
      expect(item!.totalCost).not.toBe('—');
      expect(item!.averageCost).not.toBe('—');
    }

    for (const assetId of Object.values(ASSETS)) {
      const detail = mapToAssetPositionDetailViewModel({
        assetId,
        state: state as unknown as PortfolioStateDto,
        assetMeta: { id: assetId, ticker: TICKERS[assetId], name: TICKERS[assetId], type: 'STOCK' } as never,
        accountsMeta: [{ id: ACCOUNT, name: 'Custódia Principal' }] as never,
      });
      expect(detail.primaryCard.isCostBasisIncomplete).toBe(false);
      expect(detail.header.isCostBasisIncomplete).toBe(false);
      expect(detail.header.completenessBadgeLabel).toBeNull();
      expect(detail.primaryCard.averageCost).not.toBe('—');
      expect(detail.primaryCard.totalCost).not.toBe('—');
      expect(detail.primaryCard.totalCostLabel).toBe('Custo total');
    }
  });
});

describe('APP-25A-A-R1: pilot bundle provenance', () => {
  const bundlePath = resolve(process.cwd(), 'apps/api/dist/bundle.cjs');

  it.skipIf(!existsSync(bundlePath))(
    'contains the verified cost-evidence overlay markers',
    () => {
      const bundle = readFileSync(bundlePath, 'utf8');
      expect(bundle).toContain('buildCostEvidenceReconstructions');
      expect(bundle).toContain('PORTFOLIO_COST_EVIDENCE_OVERLAY_V1');
    },
  );
});
