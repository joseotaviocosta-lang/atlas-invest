import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  IAccountRepository,
  IAssetRepository,
  ICostBasisEvidenceRepository,
  IInstitutionRepository,
  IPortfolioRepository,
  ITransactionRepository,
} from '@atlas/database';
import { Currency, Money, Quantity } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  PORTFOLIO_REPOSITORY,
  TRANSACTION_REPOSITORY,
  ASSET_REPOSITORY,
  ACCOUNT_REPOSITORY,
  INSTITUTION_REPOSITORY,
  COST_EVIDENCE_REPOSITORY,
} from '../../database/tokens';
import {
  deriveTransferEvidence,
  summarizeTransferEvidence,
  TransferCostEvidenceInput,
} from './performance-transfer-evidence';
import { PortfolioTransferEvidenceReadModel } from './transfer-evidence-read-models';
import { PortfolioLedgerService } from '../portfolios/portfolio-ledger.service';

const IMPACTED_METRICS = ['TWR', 'SERIES', 'INITIAL_POSITION', 'COST'];
const AFFECTED_PRESETS = ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'];

function todayIso(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(
    now.getUTCDate(),
  ).padStart(2, '0')}`;
}

@Injectable()
export class GetTransferEvidenceUseCase {
  constructor(
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepository: IAssetRepository,
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountRepository: IAccountRepository,
    @Inject(INSTITUTION_REPOSITORY)
    private readonly institutionRepository: IInstitutionRepository,
    @Inject(COST_EVIDENCE_REPOSITORY)
    private readonly costEvidenceRepository: ICostBasisEvidenceRepository,
    @Optional()
    @Inject(PortfolioLedgerService)
    private readonly ledger?: PortfolioLedgerService,
  ) {}

  async execute(params: {
    portfolioId: string;
    userId: string;
  }): Promise<PortfolioTransferEvidenceReadModel> {
    const portfolio = await this.portfolioRepository.findById(params.portfolioId);
    if (!portfolio || portfolio.userId !== params.userId) {
      // Anti-enumeration: inaccessible portfolios are indistinguishable from missing.
      throw new NotFoundException({
        message: `Portfolio with id '${params.portfolioId}' not found`,
        code: 'PORTFOLIO.NOT_FOUND',
      });
    }

    const transactions = await this.transactionRepository.findByPortfolioId(params.portfolioId);
    const transfers = transactions
      .filter((tx) => tx.type === 'TRANSFER_IN')
      .sort((a, b) => a.tradeDate.compare(b.tradeDate));
    if (transfers.length === 0) {
      return {
        portfolioId: params.portfolioId,
        summary: {
          total: 0,
          readyForPreview: 0,
          readyForHumanConfirmation: 0,
          partialEvidence: 0,
          notReady: 0,
          primaryDocumentMissing: 0,
        },
        records: [],
      };
    }

    // Evidence discovery reports persisted state only: a read-model overlay
    // must never look like a canonical reconstruction written to the ledger.
    const effective = this.ledger
      ? await this.ledger.load({
          portfolioId: params.portfolioId,
          includeCostEvidenceOverlay: false,
        })
      : { transactions, applied: [] };
    const reconstructionsByTransfer = new Map(
      effective.applied.map((item) => [item.sourceTransferTransactionId, item] as const),
    );
    const currentReplay = replayPortfolio({
      portfolioId: params.portfolioId,
      transactions: effective.transactions,
    });
    const today = todayIso();

    const records = [];
    for (const tx of transfers) {
      if (tx.type !== 'TRANSFER_IN') continue;
      const asset = await this.assetRepository.findById(String(tx.assetId));
      const account = await this.accountRepository.findById(String(tx.accountId));
      const institution = account
        ? await this.institutionRepository.findById(account.institutionId)
        : null;
      if (!asset || !account || !institution) continue;

      const evidenceRows = await this.costEvidenceRepository.listByScope({
        portfolioId: params.portfolioId,
        assetId: String(tx.assetId),
      });
      const evidence: TransferCostEvidenceInput[] = evidenceRows.map((row) => ({
        id: row.id,
        evidenceType: row.evidenceType,
        source: row.source,
        quantityCovered: row.quantityCovered,
        unitCost: row.unitCost,
        totalCost: row.totalCost,
        currency: row.currency,
        acquisitionDate: row.acquisitionDate,
        evidenceDate: row.evidenceDate,
        status: row.status,
        sourceReference: row.sourceReference,
        notes: row.notes,
        version: row.version,
        confirmedBy: row.confirmedBy,
        confirmedAt: row.confirmedAt ? row.confirmedAt.toISOString() : null,
        supersedesId: row.supersedesId,
      }));

      const acquisitions = transactions.filter((candidate) => {
        if (
          candidate.type !== 'BUY' &&
          candidate.type !== 'SUBSCRIPTION' &&
          candidate.type !== 'TRANSFER_IN'
        ) {
          return false;
        }
        return String(candidate.assetId) === String(tx.assetId);
      });
      const totalAcquisitionQuantity = acquisitions.reduce(
        (acc, candidate) => acc.add((candidate as unknown as { quantity: Quantity }).quantity),
        Quantity.from('0'),
      );
      const transferQuantity = (tx as unknown as { quantity: Quantity }).quantity;
      const transferShare = totalAcquisitionQuantity.isZero()
        ? null
        : transferQuantity.divide(totalAcquisitionQuantity).multiply(Quantity.from('100')).value;

      const accountPosition = currentReplay.state.accounts
        .get(String(tx.accountId))
        ?.assets.get(String(tx.assetId));
      const portfolioPosition = currentReplay.state.assets.get(String(tx.assetId));
      const applied =
        currentReplay.state.appliedTransfers.find(
          (transfer) => String(transfer.transactionId) === String(tx.id),
        ) ?? null;

      const impactedMetrics = tx.tradeDate.toString() <= today ? IMPACTED_METRICS : [];
      const affectedPresets = tx.tradeDate.toString() <= today ? AFFECTED_PRESETS : [];

      records.push(
        deriveTransferEvidence({
          transactionId: String(tx.id),
          portfolioId: params.portfolioId,
          accountId: String(tx.accountId),
          accountName: account.name,
          institutionId: account.institutionId,
          institutionName: institution.name,
          institutionType: institution.type,
          assetId: String(tx.assetId),
          ticker: asset.ticker,
          assetName: asset.name,
          assetType: asset.type,
          exchange: asset.exchange,
          currency: tx.currency as Currency,
          tradeDate: tx.tradeDate.toString(),
          settlementDate: tx.settlementDate ? tx.settlementDate.toString() : null,
          quantity: transferQuantity.value,
          source: tx.source,
          provider: tx.provider ?? null,
          externalId: tx.externalId ?? null,
          notes: tx.notes ?? null,
          createdAt: tx.createdAt.toISOString(),
          currentAccountQuantity: accountPosition?.quantity.value ?? null,
          currentPortfolioQuantity: portfolioPosition?.quantity.value ?? null,
          currentTotalCost: portfolioPosition?.totalCost?.amount ?? null,
          currentAverageCost: portfolioPosition?.averageCost?.amount ?? null,
          currentCostBasisStatus: portfolioPosition?.costBasisStatus ?? null,
          totalAcquisitionQuantity: totalAcquisitionQuantity.value,
          transferAcquisitionSharePercent: transferShare,
          appliedTransferStatus: applied?.status ?? null,
          appliedTransferCarriedCost: applied?.carriedCost?.amount ?? null,
          appliedTransferCostBasisStatus: applied?.costBasisStatus ?? null,
          priorBrokerReference: null,
          reconstruction: (() => {
            const applied = reconstructionsByTransfer.get(String(tx.id));
            if (!applied) return null;
            return {
              eventId: applied.eventId,
              appliedCost: applied.declaredTotalCost,
              appliedUnitCost: Money.from(
                applied.declaredTotalCost,
                applied.currency as Currency,
              ).divide(Quantity.from(applied.quantityCovered)).amount,
              acquisitionDate: applied.acquisitionDate,
              evidenceStrength: applied.evidenceStrength ?? 'OWNER_DECLARATION_ONLY',
              documentaryStatus: applied.documentaryStatus ?? 'PRIMARY_DOCUMENT_ABSENT',
              policyVersion: applied.policyVersion ?? 'OWNER_DECLARATION_COST_POLICY_V1',
              recordedAt: applied.recordedAt ?? '',
            };
          })(),
          evidence,
          impactedMetrics,
          affectedPresets,
        }),
      );
    }

    records.sort((a, b) =>
      a.asset.ticker < b.asset.ticker ? -1 : a.asset.ticker > b.asset.ticker ? 1 : 0,
    );

    return {
      portfolioId: params.portfolioId,
      summary: summarizeTransferEvidence(records),
      records,
    };
  }
}
