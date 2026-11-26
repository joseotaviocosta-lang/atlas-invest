import {
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  IMarketQuoteRepository,
  ITransactionRepository,
} from '@atlas/database';
import { Currency, Money, Quantity } from '@atlas/domain';
import { replayPortfolio, PortfolioReplayError } from '@atlas/portfolio-engine';
import { classifyEodQuoteFreshness } from '@atlas/market-data';
import {
  PositionValuationInput,
  valuePortfolio,
  ValuationQuote,
} from '@atlas/valuation-engine';
import {
  MARKET_QUOTE_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from '../../database/tokens';
import { GetTransferEvidenceUseCase } from './get-transfer-evidence.use-case';
import { GetPerformanceEvidenceGapsUseCase } from './get-performance-evidence-gaps.use-case';
import { PortfolioLedgerService } from '../portfolios/portfolio-ledger.service';
import {
  buildProjectedTransferLedger,
  buildTransferCostPreview,
  computePreviewLedgerFingerprint,
  PreviewPositionState,
  PreviewQuote,
  PreviewRealizedDisposal,
  TransferCostPreviewFailure,
  TransferCostPreviewResponse,
} from './performance-transfer-cost-preview';
import { TransferEvidenceRecord } from './performance-transfer-evidence';

@Injectable()
export class GetTransferCostPreviewUseCase {
  constructor(
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(MARKET_QUOTE_REPOSITORY)
    private readonly marketQuoteRepository: IMarketQuoteRepository,
    @Inject(GetTransferEvidenceUseCase)
    private readonly getTransferEvidenceUseCase: GetTransferEvidenceUseCase,
    @Inject(GetPerformanceEvidenceGapsUseCase)
    private readonly getPerformanceEvidenceGapsUseCase: GetPerformanceEvidenceGapsUseCase,
    @Inject(PortfolioLedgerService)
    private readonly ledger: PortfolioLedgerService,
  ) {}

  async execute(params: {
    portfolioId: string;
    userId: string;
    gapId: string;
  }): Promise<TransferCostPreviewResponse> {
    const evidenceResult = await this.getTransferEvidenceUseCase.execute({
      portfolioId: params.portfolioId,
      userId: params.userId,
    });
    const record =
      evidenceResult.records.find(
        (candidate) =>
          candidate.gapId === params.gapId ||
          candidate.traceIds.includes(params.gapId),
      ) ?? null;
    if (!record) {
      throw new NotFoundException({
        message: `Transfer evidence gap '${params.gapId}' not found`,
        code: 'TRANSFER_PREVIEW.GAP_NOT_FOUND',
      });
    }

    if (
      record.readiness !== 'READY_FOR_HUMAN_CONFIRMATION' &&
      record.readiness !== 'READY_FOR_PREVIEW'
    ) {
      throw new UnprocessableEntityException({
        message: `Transfer evidence is not ready for preview (${record.readiness})`,
        code: 'TRANSFER_PREVIEW.NOT_READY',
      });
    }

    const transactions = await this.transactionRepository.findByPortfolioId(
      params.portfolioId,
    );
    const transfer = transactions.find(
      (tx) =>
        String(tx.id) === record.transactionId && tx.type === 'TRANSFER_IN',
    );
    if (!transfer || transfer.type !== 'TRANSFER_IN') {
      throw new UnprocessableEntityException({
        message: 'Transfer transaction not found in the current ledger',
        code: 'TRANSFER_PREVIEW.TRANSFER_NOT_FOUND',
      });
    }

    const activeReconstruction = await this.ledger.findActiveByTransfer(
      params.portfolioId,
      record.transactionId,
    );

    let before;
    let projected;
    try {
      if (activeReconstruction) {
        // Already applied: compare the effective state with itself, never
        // double-apply the historical cost.
        const effective = await this.ledger.load({ portfolioId: params.portfolioId });
        before = replayPortfolio({
          portfolioId: params.portfolioId,
          transactions: effective.transactions,
        });
        projected = before;
      } else {
        before = replayPortfolio({
          portfolioId: params.portfolioId,
          transactions,
        });
        const projectedLedger = buildProjectedTransferLedger({
          portfolioId: params.portfolioId,
          transfer,
          evidence: record.evidence.verifiedRecords,
          transactions,
        });
        projected = replayPortfolio({
          portfolioId: params.portfolioId,
          transactions: projectedLedger.transactions,
        });
      }
    } catch (error: unknown) {
      if (error instanceof TransferCostPreviewFailure) {
        throw this.toPreviewException(error);
      }
      if (error instanceof PortfolioReplayError) {
        throw new UnprocessableEntityException({
          message: error.message,
          code: 'TRANSFER_PREVIEW.PROJECTION_FAILED',
        });
      }
      throw error;
    }

    const beforeState = this.toPositionState(
      before.state,
      record.asset.id,
      record.transactionId,
    );
    const projectedState = this.toPositionState(
      projected.state,
      record.asset.id,
      record.transactionId,
    );

    if (!Quantity.from(beforeState.quantity).equals(Quantity.from(projectedState.quantity))) {
      throw new UnprocessableEntityException({
        message: 'Preview projection changed the current quantity',
        code: 'TRANSFER_PREVIEW.UNAUTHORIZED_QUANTITY_CHANGE',
      });
    }

    const evaluation = await this.getPerformanceEvidenceGapsUseCase.execute({
      portfolioId: params.portfolioId,
      userId: params.userId,
    });
    const resolvedGaps = evaluation.gaps.filter(
      (gap) =>
        gap.id === record.gapId ||
        (gap.code === 'TRANSFER_IN_COST_INCOMPLETE' &&
          (gap.affectedAssetIds.includes(record.asset.id) ||
            gap.affectedTickers.includes(record.asset.ticker))),
    );
    if (resolvedGaps.length === 0) {
      throw new NotFoundException({
        message: `Transfer gap '${record.gapId}' is not present in the current confidence model`,
        code: 'TRANSFER_PREVIEW.GAP_NOT_FOUND',
      });
    }

    const quote = await this.loadPreviewQuote(record);
    const valuationBefore = this.valuePosition(record, beforeState, quote);
    const valuationAfter = this.valuePosition(record, projectedState, quote);
    if (
      !this.sameMoney(valuationBefore.marketValue, valuationAfter.marketValue)
    ) {
      throw new UnprocessableEntityException({
        message: 'Preview projection changed the market value',
        code: 'TRANSFER_PREVIEW.UNAUTHORIZED_MARKET_VALUE_CHANGE',
      });
    }

    const relevantTransactions = transactions.filter((tx) => {
      const assetId = (tx as unknown as { assetId?: unknown }).assetId;
      return assetId !== undefined && String(assetId) === record.asset.id;
    });

    const fingerprint = computePreviewLedgerFingerprint({
      portfolioId: params.portfolioId,
      gapId: record.gapId,
      assetId: record.asset.id,
      transferId: record.transactionId,
      transactions: relevantTransactions,
      evidence: record.evidence.verifiedRecords,
      before: beforeState,
      quote,
      gaps: evaluation.gaps,
    });

    try {
      return buildTransferCostPreview({
        generatedAt: new Date().toISOString(),
        record,
        verifiedEvidence: record.evidence.verifiedRecords,
        before: beforeState,
        projected: projectedState,
        valuationBefore,
        valuationAfter,
        quote,
        gaps: evaluation.gaps,
        expectedLedgerFingerprint: fingerprint,
        reconstruction: activeReconstruction
          ? {
              exists: true,
              eventId: activeReconstruction.record.eventId,
              appliedCost: activeReconstruction.record.declaredTotalCost,
              appliedUnitCost: activeReconstruction.record.declaredUnitCost,
              appliedAcquisitionDate: activeReconstruction.record.acquisitionDate,
              evidenceStrength: activeReconstruction.record.evidenceStrength,
              documentaryStatus: activeReconstruction.record.documentaryStatus,
              policyVersion: activeReconstruction.record.policyVersion,
              recordedAt: activeReconstruction.record.recordedAt.toISOString(),
              status: 'ACTIVE',
            }
          : null,
      });
    } catch (error: unknown) {
      if (error instanceof TransferCostPreviewFailure) {
        throw this.toPreviewException(error);
      }
      throw error;
    }
  }

  private toPreviewException(
    error: TransferCostPreviewFailure,
  ): UnprocessableEntityException {
    return new UnprocessableEntityException({
      message: error.message,
      code: `TRANSFER_PREVIEW.${error.code.replace(/^PREVIEW\./, '')}`,
      ...(error.details ? { details: error.details } : {}),
    });
  }

  private toPositionState(
    state: {
      assets: ReadonlyMap<
        string,
        {
          quantity: Quantity;
          totalCost?: Money;
          averageCost?: Money;
          costBasisStatus: 'KNOWN' | 'INCOMPLETE';
        }
      >;
      appliedTransfers: readonly {
        transactionId: unknown;
        status: string;
        carriedCost?: Money;
      }[];
      realizedDisposals: readonly {
        transactionId: unknown;
        accountId: unknown;
        assetId: unknown;
        tradeDate: { toString(): string };
        quantity: Quantity;
        unitPrice: Money;
        status: string;
        costBasisRemoved?: Money;
        realizedGainLoss?: Money;
        realizedReturnPercentage?: { value: string };
      }[];
    },
    assetId: string,
    transferId: string,
  ): PreviewPositionState {
    const position = state.assets.get(assetId);
    if (!position) {
      throw new UnprocessableEntityException({
        message: `Asset '${assetId}' is not present in the projected state`,
        code: 'TRANSFER_PREVIEW.ASSET_NOT_FOUND',
      });
    }
    const applied =
      state.appliedTransfers.find(
        (candidate) => String(candidate.transactionId) === transferId,
      ) ?? null;
    const realizedDisposals: PreviewRealizedDisposal[] = state.realizedDisposals
      .filter((disposal) => String(disposal.assetId) === assetId)
      .map((disposal) => ({
        transactionId: String(disposal.transactionId),
        tradeDate: disposal.tradeDate.toString(),
        quantity: disposal.quantity.value,
        unitPrice: disposal.unitPrice.amount,
        status: disposal.status,
        costBasisRemoved: disposal.costBasisRemoved?.amount ?? null,
        realizedGainLoss: disposal.realizedGainLoss?.amount ?? null,
        realizedReturnPercentage: disposal.realizedReturnPercentage?.value ?? null,
      }));

    return {
      quantity: position.quantity.value,
      totalCost: position.totalCost?.amount ?? null,
      averageCost: position.averageCost?.amount ?? null,
      costBasisStatus: position.costBasisStatus,
      appliedTransferStatus: applied?.status ?? null,
      carriedCost: applied?.carriedCost?.amount ?? null,
      realizedDisposals,
    };
  }

  private async loadPreviewQuote(
    record: TransferEvidenceRecord,
  ): Promise<PreviewQuote | null> {
    const quotes = await this.marketQuoteRepository.findLatestByAssets([
      record.asset.id,
    ]);
    const persisted = quotes.get(record.asset.id);
    if (!persisted) return null;
    const freshnessStatus = classifyEodQuoteFreshness({
      quote: { tradingDate: persisted.tradingDate },
    });
    const freshness = freshnessStatus === 'FRESH' ? 'FRESH' : 'STALE';
    return {
      assetId: record.asset.id,
      price: persisted.close,
      currency: persisted.currency,
      asOf: persisted.tradingDate.toString(),
      receivedAt: persisted.lastFetchedAt.toISOString(),
      source: persisted.provider,
      status: freshness === 'FRESH' ? 'EOD' : 'STALE',
      freshness,
      providerSymbol: persisted.providerSymbol,
    };
  }

  private valuePosition(
    record: TransferEvidenceRecord,
    state: PreviewPositionState,
    quote: PreviewQuote | null,
  ) {
    const valuationQuote: ValuationQuote | null = quote
      ? {
          assetId: quote.assetId,
          price: quote.price,
          currency: quote.currency as Currency,
          asOf: quote.asOf,
          receivedAt: quote.receivedAt,
          source: quote.source,
          status: quote.status as ValuationQuote['status'],
          freshness: quote.freshness as ValuationQuote['freshness'],
          providerSymbol: quote.providerSymbol,
        }
      : null;
    const position: PositionValuationInput = {
      assetId: record.asset.id,
      accountId: null,
      ticker: record.asset.ticker,
      assetType: record.asset.type,
      quantity: state.quantity,
      currency: record.currency as Currency,
      totalCost: state.totalCost,
      averageCost: state.averageCost,
      costBasisStatus: state.costBasisStatus,
    };
    const valuation = valuePortfolio({
      portfolioId: record.portfolioId,
      positions: [position],
      accountPositions: new Map(),
      quotes: valuationQuote
        ? new Map([[record.asset.id, valuationQuote]])
        : new Map(),
    });
    const valued = valuation.positions[0];
    if (!valued) {
      throw new UnprocessableEntityException({
        message: 'Valuation engine did not return the preview position',
        code: 'TRANSFER_PREVIEW.VALUATION_FAILED',
      });
    }
    return valued;
  }

  private sameMoney(
    left: { amount: string; currency: string } | null,
    right: { amount: string; currency: string } | null,
  ): boolean {
    if (!left && !right) return true;
    if (!left || !right) return false;
    return left.amount === right.amount && left.currency === right.currency;
  }
}
