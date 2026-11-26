import { describe, it, expect } from 'vitest';
import { Transaction, TransactionFactory, LocalDate } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  buildEffectiveLedger,
  computeReconstructionDigest,
  ReconstructionApplicationInput,
  ReconstructionLedgerError,
} from '../../apps/api/src/application/portfolios/transfer-reconstruction-ledger';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_ID = '00000000-0000-4000-8000-000000000005';
const ASSET_ID = '45fdffad-c00e-4ee0-a35f-447cac367a9d';
const TRANSFER_ID = 'a994483b-f884-4d17-86cf-4e9b58b2038e';

function ledgerFixture(): { transfer: Transaction; sell: Transaction } {
  return {
    transfer: TransactionFactory.createTransfer({
      id: TRANSFER_ID,
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_ID,
      assetId: ASSET_ID,
      type: 'TRANSFER_IN',
      quantity: '1200.54',
      currency: 'BRL',
      tradeDate: '2025-12-31',
      source: 'B3',
      provider: 'B3',
      notes: 'relatorio-consolidado-anual-2025.xlsx',
      createdAt: new Date('2026-11-06T17:39:02.394Z'),
    }),
    sell: TransactionFactory.createSell({
      id: 'b5097c50-7040-4b9f-963a-543b9ed4164b',
      portfolioId: PORTFOLIO_ID,
      accountId: ACCOUNT_ID,
      assetId: ASSET_ID,
      quantity: '200',
      unitPrice: '16.10',
      currency: 'BRL',
      tradeDate: '2026-10-08',
      source: 'B3',
      provider: 'B3',
      createdAt: new Date('2026-10-08T12:00:00.000Z'),
    }),
  };
}

function reconstructionFixture(): ReconstructionApplicationInput {
  const lots = [
    { evidenceRecordId: 'it-1', quantityCovered: '1000', unitCost: '8.08', totalCost: '8080' },
    { evidenceRecordId: 'it-2', quantityCovered: '0.54', unitCost: '8.08', totalCost: '4.3632' },
    { evidenceRecordId: 'it-3', quantityCovered: '200', unitCost: '8.08', totalCost: '1616' },
  ];
  return {
    eventId: 'tcr_test_it_sa4',
    portfolioId: PORTFOLIO_ID,
    assetId: ASSET_ID,
    accountId: ACCOUNT_ID,
    sourceTransferTransactionId: TRANSFER_ID,
    quantityCovered: '1200.54',
    declaredTotalCost: '9700.3632',
    currency: 'BRL',
    acquisitionDate: '2018-10-10',
    evidenceStrength: 'OWNER_DECLARATION_ONLY',
    documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
    policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
    recordedAt: '2026-11-25T23:00:00.000Z',
    lots: lots.map((lot) => ({
      ...lot,
      currency: 'BRL',
      acquisitionDate: '2018-10-10',
    })),
  };
}

describe('APP-23D-R3B-R3: effective reconstruction ledger', () => {
  it('turns the historical cost operational without changing quantity or market state', () => {
    const { transfer, sell } = ledgerFixture();
    const raw = [transfer, sell];
    const before = replayPortfolio({ portfolioId: PORTFOLIO_ID, transactions: raw });
    const beforePos = before.state.assets.get(ASSET_ID)!;

    const effective = buildEffectiveLedger({
      portfolioId: PORTFOLIO_ID,
      transactions: raw,
      reconstructions: [reconstructionFixture()],
    });
    const after = replayPortfolio({
      portfolioId: PORTFOLIO_ID,
      transactions: effective.transactions,
    });
    const afterPos = after.state.assets.get(ASSET_ID)!;

    expect(beforePos.costBasisStatus).toBe('INCOMPLETE');
    expect(beforePos.totalCost).toBeUndefined();
    expect(afterPos.costBasisStatus).toBe('KNOWN');
    expect(afterPos.quantity.value).toBe(beforePos.quantity.value);
    expect(afterPos.quantity.value).toBe('1000.54');
    expect(afterPos.totalCost?.amount).toBe('8084.3632');
    expect(afterPos.averageCost?.amount).toBe('8.08');

    const disposal = after.state.realizedDisposals.find(
      (row) => String(row.transactionId) === 'b5097c50-7040-4b9f-963a-543b9ed4164b',
    )!;
    expect(disposal.status).toBe('KNOWN');
    expect(disposal.costBasisRemoved?.amount).toBe('1616');
    expect(disposal.realizedGainLoss?.amount).toBe('1604');

    const appliedTransfer = after.state.appliedTransfers.find(
      (row) => String(row.transactionId) === TRANSFER_ID,
    )!;
    expect(appliedTransfer.status).toBe('MATCHED');
    expect(appliedTransfer.carriedCost?.amount).toBe('9700.3632');

    // Consolidated portfolio quantity is invariant.
    expect(afterPos.quantity.value).toBe('1000.54');
    // The synthetic source account ends at zero and is not a real account.
    expect(effective.syntheticAccountIds.size).toBe(1);
    expect(effective.syntheticTransactionIds.size).toBe(4);
  });

  it('does not apply the reconstruction before the custody date', () => {
    const { transfer, sell } = ledgerFixture();
    const effective = buildEffectiveLedger({
      portfolioId: PORTFOLIO_ID,
      transactions: [transfer, sell],
      reconstructions: [reconstructionFixture()],
      asOfDate: '2025-12-30',
    });
    expect(effective.applied).toHaveLength(0);
    expect(effective.syntheticTransactionIds.size).toBe(0);
    const state = replayPortfolio({
      portfolioId: PORTFOLIO_ID,
      transactions: effective.transactions,
      asOfDate: LocalDate.from('2025-12-30'),
    });
    expect(state.state.assets.get(ASSET_ID)).toBeUndefined();
  });

  it('never mutates the input array or the original transfer object', () => {
    const { transfer, sell } = ledgerFixture();
    const raw = [transfer, sell];
    const snapshot = JSON.stringify(raw);
    buildEffectiveLedger({
      portfolioId: PORTFOLIO_ID,
      transactions: raw,
      reconstructions: [reconstructionFixture()],
    });
    expect(raw).toHaveLength(2);
    expect(JSON.stringify(raw)).toBe(snapshot);
  });

  it('fails closed on coverage or cost-conservation violations', () => {
    const { transfer, sell } = ledgerFixture();
    const coverage = { ...reconstructionFixture(), quantityCovered: '1200' };
    expect(() =>
      buildEffectiveLedger({
        portfolioId: PORTFOLIO_ID,
        transactions: [transfer, sell],
        reconstructions: [coverage],
      }),
    ).toThrow(ReconstructionLedgerError);

    const conservation = {
      ...reconstructionFixture(),
      declaredTotalCost: '9000',
    };
    expect(() =>
      buildEffectiveLedger({
        portfolioId: PORTFOLIO_ID,
        transactions: [transfer, sell],
        reconstructions: [conservation],
      }),
    ).toThrow(ReconstructionLedgerError);
  });

  it('produces a stable digest used for cache invalidation', () => {
    const a = reconstructionFixture();
    const b = { ...reconstructionFixture(), declaredTotalCost: '9700.3633' };
    expect(computeReconstructionDigest([a])).toBe(computeReconstructionDigest([a]));
    expect(computeReconstructionDigest([a])).not.toBe(computeReconstructionDigest([b]));
  });
});
