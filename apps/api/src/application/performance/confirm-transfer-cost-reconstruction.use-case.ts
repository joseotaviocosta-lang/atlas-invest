import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ITransferCostReconstructionRepository,
  TransferCostReconstructionAggregate,
  DuplicateTransferCostReconstructionError,
} from '@atlas/database';
import { Currency, Money, Quantity } from '@atlas/domain';
import { TRANSFER_COST_RECONSTRUCTION_REPOSITORY } from '../../database/tokens';
import { GetTransferEvidenceUseCase } from './get-transfer-evidence.use-case';
import { GetTransferCostPreviewUseCase } from './get-transfer-cost-preview.use-case';
import {
  evaluateTransferCostReconstructionConfirmation,
  ExistingTransferCostReconstruction,
  OWNER_DECLARATION_COST_POLICY_VERSION,
  TransferCostReconstructionConfirmationResult,
} from './performance-transfer-cost-policy';
import { TransferEvidenceRecord } from './performance-transfer-evidence';

export interface ConfirmTransferCostReconstructionParams {
  portfolioId: string;
  userId: string;
  gapId: string;
  expectedLedgerFingerprint: string;
  expectedEvidenceFingerprint: string;
  acknowledgement: boolean;
  acknowledgementKey: string;
  policyVersion: string;
}

export interface TransferCostReconstructionReceipt {
  reconstructionEventId: string;
  sourceTransferId: string;
  assetId: string;
  ticker: string;
  appliedCost: string;
  appliedUnitCost: string;
  appliedAcquisitionDate: string;
  currency: string;
  evidenceStrength: string;
  documentaryStatus: string;
  policyVersion: string;
  recordedAt: string;
  actorPrincipalId: string;
  duplicate: boolean;
  affectedConfidence: {
    costCalculation: 'COMPLETE';
    costBasisBasis: 'OWNER_DECLARATION';
    documentary: 'INCOMPLETE';
    taxEvidence: 'OWNER_DECLARATION_ONLY';
    twr: 'PARTIAL';
    transferCostComponent: 'OPERATIONALLY_RESOLVED';
  };
  fiscalReviewRequired: true;
  automaticTaxRewrite: false;
  primaryDocumentPending: true;
}

@Injectable()
export class ConfirmTransferCostReconstructionUseCase {
  constructor(
    @Inject(GetTransferEvidenceUseCase)
    private readonly getTransferEvidenceUseCase: GetTransferEvidenceUseCase,
    @Inject(GetTransferCostPreviewUseCase)
    private readonly getTransferCostPreviewUseCase: GetTransferCostPreviewUseCase,
    @Inject(TRANSFER_COST_RECONSTRUCTION_REPOSITORY)
    private readonly repository: ITransferCostReconstructionRepository,
  ) {}

  async execute(
    params: ConfirmTransferCostReconstructionParams,
  ): Promise<TransferCostReconstructionReceipt> {
    const evidence = await this.getTransferEvidenceUseCase.execute({
      portfolioId: params.portfolioId,
      userId: params.userId,
    });
    const record =
      evidence.records.find(
        (candidate) =>
          candidate.gapId === params.gapId || candidate.traceIds.includes(params.gapId),
      ) ?? null;
    if (!record) {
      throw new NotFoundException({
        message: `Transfer evidence gap '${params.gapId}' not found`,
        code: 'TRANSFER_RECONSTRUCTION.GAP_NOT_FOUND',
      });
    }
    if (record.evidence.strength !== 'OWNER_DECLARATION_ONLY') {
      throw new UnprocessableEntityException({
        message:
          'Only OWNER_DECLARATION_ONLY evidence may use the owner-declaration cost policy.',
        code: 'TRANSFER_RECONSTRUCTION.OWNER_DECLARATION_REQUIRED',
      });
    }

    // Fresh preview (never a cached result): recomputes ledger + evidence
    // fingerprints from the current immutable state.
    const preview = await this.getTransferCostPreviewUseCase.execute({
      portfolioId: params.portfolioId,
      userId: params.userId,
      gapId: record.gapId,
    });

    const existing = await this.repository.findActiveBySourceTransfer(
      params.portfolioId,
      record.transactionId,
    );

    const soldAfterTransfer = preview.before.realizedDisposals
      .filter((row) => row.tradeDate >= record.tradeDate)
      .reduce((acc, row) => acc.add(Quantity.from(row.quantity)), Quantity.from('0'));

    const result = evaluateTransferCostReconstructionConfirmation({
      request: {
        portfolioId: params.portfolioId,
        gapId: record.gapId,
        expectedLedgerFingerprint: params.expectedLedgerFingerprint,
        expectedEvidenceFingerprint: params.expectedEvidenceFingerprint,
        acknowledgement: params.acknowledgement,
        acknowledgementKey: params.acknowledgementKey,
        policyVersion: params.policyVersion,
      },
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy: preview.policy,
      currentLedgerFingerprint: preview.expectedLedgerFingerprint,
      impact: {
        declaredHistoricalCost: preview.costProjection.declaredHistoricalCost,
        projectedCostConsumedBySales: preview.costProjection.projectedCostConsumedBySales,
        projectedRemainingCost: preview.costProjection.projectedRemainingCost,
        soldAfterTransferQuantity: soldAfterTransfer.value,
        currentQuantity: preview.before.quantity,
      },
      existingReconstructions: existing
        ? [toExisting(record, existing)]
        : ([] as ExistingTransferCostReconstruction[]),
      principalId: params.userId,
      confirmedAt: new Date().toISOString(),
    });

    if (result.outcome === 'EXACT_DUPLICATE') {
      if (!existing) {
        throw new ConflictException({
          message: 'Reconstruction duplicate detected without an active record.',
          code: 'TRANSFER_RECONSTRUCTION.CONFLICTING_RECONSTRUCTION',
        });
      }
      return this.toReceipt(record, existing, true);
    }

    if (result.outcome !== 'ELIGIBLE' || !result.event) {
      throw this.toException(result);
    }

    const event = result.event;
    try {
      const created = await this.repository.createWithLots({
        eventId: event.eventId,
        portfolioId: event.portfolioId,
        assetId: event.assetId,
        accountId: event.destinationAccountId,
        sourceTransferTransactionId: event.sourceTransferTransactionId,
        gapId: record.gapId,
        quantityCovered: event.quantityCovered,
        declaredTotalCost: event.declaredHistoricalCost,
        declaredUnitCost: Money.from(
          event.declaredHistoricalCost,
          event.currency as Currency,
        )
          .divide(Quantity.from(event.quantityCovered))
          .amount,
        currency: event.currency,
        acquisitionDate: event.sourceLot.effectiveAcquisitionDate,
        evidenceStrength: event.evidenceStrength,
        documentaryStatus: event.documentaryStatus,
        evidenceFingerprint: event.evidenceFingerprint,
        ledgerFingerprint: params.expectedLedgerFingerprint,
        policyVersion: event.policyVersion,
        policyId: event.policyId,
        sourceType: event.sourceType,
        sourceReference: event.sourceReference,
        reason: event.reason,
        priorInstitutionStatus: event.sourceLot.priorInstitution.status,
        priorInstitutionName: event.sourceLot.priorInstitution.name,
        actorPrincipalId: params.userId,
        acknowledgementKey: event.humanActor.acknowledgementKey,
        fingerprint: event.eventId,
        recordedAt: new Date(event.confirmedAt),
        lots: event.sourceLot.lots.map((lot) => ({
          evidenceRecordId: lot.evidenceRecordId,
          evidenceVersion: lot.evidenceVersion,
          quantityCovered: lot.quantity,
          unitCost: lot.unitCost,
          totalCost: lot.totalCost,
          currency: lot.currency,
          acquisitionDate: lot.acquisitionDate,
          source: lot.source,
          sourceReference: lot.sourceReference,
        })),
      });
      return this.toReceipt(record, created, false);
    } catch (error) {
      if (error instanceof DuplicateTransferCostReconstructionError) {
        const active = await this.repository.findActiveBySourceTransfer(
          params.portfolioId,
          record.transactionId,
        );
        if (
          active &&
          active.record.declaredTotalCost === preview.costProjection.declaredHistoricalCost &&
          active.record.evidenceFingerprint === preview.expectedEvidenceFingerprint &&
          active.record.policyVersion === OWNER_DECLARATION_COST_POLICY_VERSION
        ) {
          return this.toReceipt(record, active, true);
        }
        throw new ConflictException({
          message: 'A different reconstruction already exists for this transfer.',
          code: 'TRANSFER_RECONSTRUCTION.CONFLICTING_RECONSTRUCTION',
        });
      }
      throw error;
    }
  }

  private toReceipt(
    record: TransferEvidenceRecord,
    aggregate: TransferCostReconstructionAggregate,
    duplicate: boolean,
  ): TransferCostReconstructionReceipt {
    const { record: row } = aggregate;
    return {
      reconstructionEventId: row.eventId,
      sourceTransferId: row.sourceTransferTransactionId,
      assetId: row.assetId,
      ticker: record.asset.ticker,
      appliedCost: row.declaredTotalCost,
      appliedUnitCost: row.declaredUnitCost,
      appliedAcquisitionDate: row.acquisitionDate,
      currency: row.currency,
      evidenceStrength: row.evidenceStrength,
      documentaryStatus: row.documentaryStatus,
      policyVersion: row.policyVersion,
      recordedAt: row.recordedAt.toISOString(),
      actorPrincipalId: row.actorPrincipalId,
      duplicate,
      affectedConfidence: {
        costCalculation: 'COMPLETE',
        costBasisBasis: 'OWNER_DECLARATION',
        documentary: 'INCOMPLETE',
        taxEvidence: 'OWNER_DECLARATION_ONLY',
        twr: 'PARTIAL',
        transferCostComponent: 'OPERATIONALLY_RESOLVED',
      },
      fiscalReviewRequired: true,
      automaticTaxRewrite: false,
      primaryDocumentPending: true,
    };
  }

  private toException(result: TransferCostReconstructionConfirmationResult): Error {
    const details = { message: result.reasons.join(' '), code: result.code };
    switch (result.httpStatus) {
      case 400:
        return new BadRequestException(details);
      case 409:
        return new ConflictException(details);
      case 422:
        return new UnprocessableEntityException(details);
      default:
        return new ConflictException(details);
    }
  }
}

function toExisting(
  record: TransferEvidenceRecord,
  aggregate: TransferCostReconstructionAggregate,
): ExistingTransferCostReconstruction {
  const { record: row } = aggregate;
  return {
    eventId: row.eventId,
    sourceTransferTransactionId: record.transactionId,
    appliedCost: row.declaredTotalCost,
    appliedAcquisitionDate: row.acquisitionDate,
    policyVersion: row.policyVersion,
    evidenceFingerprint: row.evidenceFingerprint,
    status: 'ACTIVE',
  };
}

