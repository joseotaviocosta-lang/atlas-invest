import { Inject, Injectable } from '@nestjs/common';
import {
  ICostBasisEvidenceRepository,
  ITransactionRepository,
  ITransferCostReconstructionRepository,
  TransferCostReconstructionAggregate,
} from '@atlas/database';
import { LocalDate } from '@atlas/domain';
import {
  COST_EVIDENCE_REPOSITORY,
  TRANSACTION_REPOSITORY,
  TRANSFER_COST_RECONSTRUCTION_REPOSITORY,
} from '../../database/tokens';
import {
  buildEffectiveLedger,
  EffectivePortfolioLedger,
  ReconstructionApplicationInput,
} from './transfer-reconstruction-ledger';
import { buildCostEvidenceReconstructions } from './cost-evidence-ledger-overlay';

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
    @Inject(COST_EVIDENCE_REPOSITORY)
    private readonly costEvidenceRepository: ICostBasisEvidenceRepository,
  ) {}

  async load(params: {
    portfolioId: string;
    asOfDate?: string | null;
    /**
     * APP-25A-A: include current VERIFIED cost-basis evidence as an in-memory
     * reconstruction-equivalent input. Read-only and default-on for portfolio
     * read models. Evidence discovery/workbench flows opt out so they keep
     * reporting persisted state (and never show a synthetic reconstruction as
     * if it had been written to the ledger).
     */
    includeCostEvidenceOverlay?: boolean;
  }): Promise<EffectivePortfolioLedger> {
    const asOf = params.asOfDate ? LocalDate.from(params.asOfDate) : null;
    const transactions = await this.transactionRepository.findByPortfolioId(
      params.portfolioId,
      asOf ? { endDate: asOf } : undefined,
    );
    const aggregates = await this.reconstructionRepository.listActiveByPortfolio(
      params.portfolioId,
    );
    const persisted = aggregates.map(toReconstructionApplication);
    const includeCostEvidenceOverlay = params.includeCostEvidenceOverlay !== false;
    const evidenceReconstructions = includeCostEvidenceOverlay
      ? buildCostEvidenceReconstructions({
          portfolioId: params.portfolioId,
          transactions,
          evidence: await this.costEvidenceRepository.listCurrentByScope({
            portfolioId: params.portfolioId,
          }),
          persistedReconstructionTransferIds: new Set(
            persisted.map((item) => item.sourceTransferTransactionId),
          ),
        })
      : [];
    return buildEffectiveLedger({
      portfolioId: params.portfolioId,
      transactions,
      reconstructions: [...persisted, ...evidenceReconstructions],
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
