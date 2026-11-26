import { Inject, Injectable } from '@nestjs/common';
import {
  ITransactionRepository,
  ITransferCostReconstructionRepository,
  TransferCostReconstructionAggregate,
} from '@atlas/database';
import { LocalDate } from '@atlas/domain';
import {
  TRANSACTION_REPOSITORY,
  TRANSFER_COST_RECONSTRUCTION_REPOSITORY,
} from '../../database/tokens';
import {
  buildEffectiveLedger,
  EffectivePortfolioLedger,
  ReconstructionApplicationInput,
} from './transfer-reconstruction-ledger';

export function toReconstructionApplication(
  aggregate: TransferCostReconstructionAggregate,
): ReconstructionApplicationInput {
  const { record, lots } = aggregate;
  return {
    eventId: record.eventId,
    portfolioId: record.portfolioId,
    assetId: record.assetId,
    accountId: record.accountId,
    sourceTransferTransactionId: record.sourceTransferTransactionId,
    quantityCovered: record.quantityCovered,
    declaredTotalCost: record.declaredTotalCost,
    currency: record.currency,
    acquisitionDate: record.acquisitionDate,
    evidenceStrength: record.evidenceStrength,
    documentaryStatus: record.documentaryStatus,
    policyVersion: record.policyVersion,
    recordedAt: record.recordedAt.toISOString(),
    lots: lots.map((lot) => ({
      evidenceRecordId: lot.evidenceRecordId,
      quantityCovered: lot.quantityCovered,
      unitCost: lot.unitCost,
      totalCost: lot.totalCost,
      currency: lot.currency,
      acquisitionDate: lot.acquisitionDate,
    })),
  };
}

/**
 * APP-23D-R3B-R3 — effective ledger for replay.
 *
 * Loads the immutable transaction ledger plus the active append-only cost
 * reconstructions and returns the deterministic replay input. Callers that must
 * expose the raw ledger (transaction listing, imports, fiscal review) keep
 * using `ITransactionRepository` directly.
 */
@Injectable()
export class PortfolioLedgerService {
  constructor(
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(TRANSFER_COST_RECONSTRUCTION_REPOSITORY)
    private readonly reconstructionRepository: ITransferCostReconstructionRepository,
  ) {}

  async load(params: {
    portfolioId: string;
    asOfDate?: string | null;
  }): Promise<EffectivePortfolioLedger> {
    const asOf = params.asOfDate ? LocalDate.from(params.asOfDate) : null;
    const transactions = await this.transactionRepository.findByPortfolioId(
      params.portfolioId,
      asOf ? { endDate: asOf } : undefined,
    );
    const aggregates = await this.reconstructionRepository.listActiveByPortfolio(
      params.portfolioId,
    );
    return buildEffectiveLedger({
      portfolioId: params.portfolioId,
      transactions,
      reconstructions: aggregates.map(toReconstructionApplication),
      asOfDate: params.asOfDate ?? null,
    });
  }

  async listActive(portfolioId: string): Promise<TransferCostReconstructionAggregate[]> {
    return this.reconstructionRepository.listActiveByPortfolio(portfolioId);
  }

  async findActiveByTransfer(
    portfolioId: string,
    sourceTransferTransactionId: string,
  ): Promise<TransferCostReconstructionAggregate | null> {
    return this.reconstructionRepository.findActiveBySourceTransfer(
      portfolioId,
      sourceTransferTransactionId,
    );
  }
}
