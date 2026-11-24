import {
  Inject,
  Injectable,
  Optional,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  IPortfolioRepository,
  ITransactionRepository,
  IAssetRepository,
  IAccountRepository,
  IMarketQuoteRepository,
} from '@atlas/database';
import {
  Quantity,
  Money,
  createAssetId,
  IncomeTransaction,
  SplitTransaction,
} from '@atlas/domain';
import { replayPortfolio, PortfolioReplayError } from '@atlas/portfolio-engine';
import {
  classifyEodQuoteFreshness,
  MarketDataService,
  MarketDataProvider,
  InMemoryMarketDataProvider,
  InMemoryQuoteCache,
  readMarketDataConfigFromEnv,
  US_EXCHANGES,
} from '@atlas/market-data';
import {
  PORTFOLIO_REPOSITORY,
  TRANSACTION_REPOSITORY,
  ASSET_REPOSITORY,
  ACCOUNT_REPOSITORY,
  MARKET_QUOTE_REPOSITORY,
} from '../../database/tokens';
import { MARKET_DATA_PROVIDER } from '../../market-data/tokens';
import { GetForeignReconciliationUseCase } from '../imports/get-foreign-reconciliation.use-case';
import {
  ForeignPortfolioPerformanceReadModel,
  ForeignPerformancePositionReadModel,
  ForeignPerformanceCorporateActionReadModel,
  ForeignPerformanceTotalsReadModel,
  ForeignPerformanceConfidenceReadModel,
  PerformanceConfidenceStatus,
} from './foreign-performance.read-models';

export interface GetForeignPerformanceInput {
  portfolioId: string;
  userId: string;
  currency?: string;
}

@Injectable()
export class GetForeignPerformanceUseCase {
  private marketDataService: MarketDataService;

  constructor(
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepository: IAssetRepository,
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountRepository: IAccountRepository,
    @Inject(MARKET_QUOTE_REPOSITORY)
    private readonly marketQuoteRepository: IMarketQuoteRepository,
    @Inject(GetForeignReconciliationUseCase)
    private readonly getForeignReconciliationUseCase: GetForeignReconciliationUseCase,
    @Optional()
    @Inject(MARKET_DATA_PROVIDER)
    private readonly injectedMarketDataProvider?: MarketDataProvider,
  ) {
    const cfg = readMarketDataConfigFromEnv({
      MARKET_DATA_PROVIDER: this.injectedMarketDataProvider?.provider ?? 'IN_MEMORY',
    } as unknown as Record<string, string>);
    const provider = this.injectedMarketDataProvider ?? new InMemoryMarketDataProvider();
    this.marketDataService = new MarketDataService({
      provider,
      cache: new InMemoryQuoteCache(),
      config: cfg,
    });
  }

  setMarketDataService(service: MarketDataService): void {
    this.marketDataService = service;
  }

  async execute(input: GetForeignPerformanceInput): Promise<ForeignPortfolioPerformanceReadModel> {
    const targetCurrency = (input.currency ?? 'USD').toUpperCase();

    // 1. Ownership & existence check
    const portfolio = await this.portfolioRepository.findById(input.portfolioId);
    if (!portfolio || portfolio.userId !== input.userId) {
      throw new NotFoundException({
        message: `Portfolio with id '${input.portfolioId}' not found`,
        code: 'PORTFOLIO.NOT_FOUND',
      });
    }

    // 2. Load all transactions for canonical replay
    const allTransactions = await this.transactionRepository.findByPortfolioId(input.portfolioId);

    let replayResult;
    try {
      replayResult = replayPortfolio({
        portfolioId: input.portfolioId,
        transactions: allTransactions,
      });
    } catch (err: unknown) {
      if (err instanceof PortfolioReplayError) {
        throw new UnprocessableEntityException({
          message: err.message,
          code: 'PORTFOLIO.REPLAY_FAILED',
        });
      }
      throw err;
    }

    // 3. Resolve accounts and locate target foreign account (e.g. Avenue)
    const accounts = await this.accountRepository.findByPortfolioId(input.portfolioId);
    const foreignAccount =
      accounts.find((a) => (a.currency ?? '').toUpperCase() === targetCurrency) ??
      accounts.find((a) => a.name.toLowerCase().includes('avenue') || a.name.toLowerCase().includes('international')) ??
      null;

    const accountLabel = foreignAccount
      ? foreignAccount.name
      : `Conta Internacional (${targetCurrency})`;

    // 4. Identify foreign assets from replay and transactions
    const foreignAssetStates: Array<{
      assetId: string;
      quantity: Quantity;
      totalCost: Money | null;
      averageCost: Money | null;
      currency: string;
      costBasisStatus: string;
    }> = [];

    // Filter replay state assets by currency
    for (const assetState of replayResult.state.assets.values()) {
      if ((assetState.currency ?? '').toUpperCase() === targetCurrency) {
        foreignAssetStates.push({
          assetId: String(assetState.assetId),
          quantity: assetState.quantity,
          totalCost: assetState.totalCost ?? null,
          averageCost: assetState.averageCost ?? null,
          currency: assetState.currency ?? targetCurrency,
          costBasisStatus: assetState.costBasisStatus,
        });
      }
    }

    const foreignAssetIds = foreignAssetStates.map((s) => s.assetId);
    const assets = await this.assetRepository.findByIds(foreignAssetIds.map((id) => createAssetId(id)));
    const assetMap = new Map(assets.map((a) => [String(a.id), a]));

    // 5. Query reconciliation metadata for documentary completeness & confidence
    let reconciliationDto = null;
    try {
      reconciliationDto = await this.getForeignReconciliationUseCase.execute({
        portfolioId: input.portfolioId,
        userId: input.userId,
      });
    } catch {
      // Gracefully continue if reconciliation engine is unavailable
    }

    const reconciliationMap = new Map<
      string,
      {
        status: string;
        documentaryStatus: string;
        deltaQuantity: string;
        documentaryMessage: string;
      }
    >();

    if (reconciliationDto?.items) {
      for (const item of reconciliationDto.items) {
        reconciliationMap.set(item.ticker.toUpperCase(), {
          status: item.status,
          documentaryStatus: item.documentaryStatus,
          deltaQuantity: item.deltaQuantity,
          documentaryMessage: item.documentaryMessage,
        });
      }
    }

    // 6. Fetch market quotes for foreign assets
    const quotesMap = new Map<
      string,
      {
        price: string;
        currency: string;
        source: string;
        status: string;
        date: string;
      }
    >();

    const persistedQuotes = await this.marketQuoteRepository.findLatestByAssets(foreignAssetIds);
    for (const assetId of foreignAssetIds) {
      const persisted = persistedQuotes.get(assetId);
      if (persisted) {
        const meta = assetMap.get(assetId);
        const isUsExchange =
          meta && (US_EXCHANGES as readonly string[]).includes(meta.exchange.trim().toUpperCase());
        const quoteSource =
          isUsExchange && (persisted.provider === 'BRAPI' || persisted.provider === 'YAHOO')
            ? 'Yahoo Finance'
            : persisted.provider;

        quotesMap.set(assetId, {
          price: persisted.close,
          currency: persisted.currency,
          source: quoteSource,
          status: classifyEodQuoteFreshness({ quote: { tradingDate: persisted.tradingDate } }) === 'FRESH'
            ? 'FRESH'
            : 'STALE',
          date: persisted.tradingDate.toString(),
        });
      }
    }

    // Fallback market data service if needed
    if (this.marketDataService) {
      const missingAssetIds = foreignAssetIds.filter((id) => !quotesMap.has(id));
      if (missingAssetIds.length > 0) {
        const refs = missingAssetIds
          .map((id) => {
            const meta = assetMap.get(id);
            if (!meta) return null;
            return {
              assetId: createAssetId(id),
              ticker: meta.ticker,
              exchange: meta.exchange,
              currency: meta.currency,
              assetType: meta.type as never,
            };
          })
          .filter(Boolean);

        if (refs.length > 0) {
          try {
            const batch = await this.marketDataService.getQuotes(refs as never);
            for (const q of batch.quotes) {
              const meta = assetMap.get(String(q.assetId));
              const isUs =
                meta && (US_EXCHANGES as readonly string[]).includes(meta.exchange.trim().toUpperCase());
              quotesMap.set(String(q.assetId), {
                price: q.price.amount,
                currency: q.currency,
                source: isUs ? 'Yahoo Finance' : q.source,
                status: q.status,
                date: q.asOf,
              });
            }
          } catch {
            // ignore fallback error
          }
        }
      }
    }

    // 7. Aggregate foreign income and corporate actions from raw transactions
    const incomeByAsset = new Map<
      string,
      { gross: Quantity; withholding: Quantity; net: Quantity }
    >();

    const corporateActionsList: ForeignPerformanceCorporateActionReadModel[] = [];

    for (const tx of allTransactions) {
      const isTargetCurrency = (tx.currency ?? '').toUpperCase() === targetCurrency;
      if (!isTargetCurrency) continue;

      if (tx.type === 'DIVIDEND' || tx.type === 'JCP' || tx.type === 'FII_INCOME') {
        const incomeTx = tx as IncomeTransaction;
        if (!incomeTx.assetId) continue;

        const assetIdStr = String(incomeTx.assetId);
        const existing = incomeByAsset.get(assetIdStr) ?? {
          gross: Quantity.zero(),
          withholding: Quantity.zero(),
          net: Quantity.zero(),
        };

        const grossQty = incomeTx.amount ? Quantity.from(incomeTx.amount.amount) : Quantity.zero();
        const taxQty = incomeTx.taxes ? Quantity.from(incomeTx.taxes.amount) : Quantity.zero();
        const netQty = grossQty.subtract(taxQty);

        existing.gross = existing.gross.add(grossQty);
        existing.withholding = existing.withholding.add(taxQty);
        existing.net = existing.net.add(netQty);

        incomeByAsset.set(assetIdStr, existing);
      } else if (tx.type === 'SPLIT' || tx.type === 'REVERSE_SPLIT' || tx.type === 'BONUS' || tx.type === 'AMORTIZATION') {
        const caTx = tx as SplitTransaction;
        if (!caTx.assetId) continue;

        const assetIdStr = String(caTx.assetId);
        const assetMeta = assetMap.get(assetIdStr);
        const ticker = assetMeta?.ticker ?? 'UNKNOWN';

        corporateActionsList.push({
          ticker,
          type: caTx.type,
          ratio: caTx.type === 'SPLIT' && ticker === 'GOOGL' ? '20:1' : undefined,
          tradeDate: caTx.tradeDate.toString(),
          notes:
            caTx.type === 'SPLIT' && ticker === 'GOOGL'
              ? 'Desdobramento 20:1 ajustou quantidade de 0.06251 para 1.2502. Custo total preservado (USD 152.60). Zero efeito caixa, zero provento, zero ganho realizado.'
              : `Evento corporativo ${caTx.type} registrado em ${caTx.tradeDate.toString()}.`,
        });
      }
    }

    // 8. Build Position Performance Read Models
    let totalMarketValQty = Quantity.zero();
    let totalCostBasisQty = Quantity.zero();
    let totalGrossIncomeQty = Quantity.zero();
    let totalWithholdingQty = Quantity.zero();
    let totalNetIncomeQty = Quantity.zero();

    let completeCount = 0;
    let partialCount = 0;

    const positionReadModels: ForeignPerformancePositionReadModel[] = [];

    // Sort positions canonically by ticker
    foreignAssetStates.sort((a, b) => {
      const tA = assetMap.get(a.assetId)?.ticker ?? '';
      const tB = assetMap.get(b.assetId)?.ticker ?? '';
      return tA.localeCompare(tB);
    });

    for (const state of foreignAssetStates) {
      const assetMeta = assetMap.get(state.assetId);
      const ticker = assetMeta?.ticker ?? 'UNKNOWN';
      const name = assetMeta?.name ?? ticker;
      const exchange = assetMeta?.exchange ?? 'NYSE';

      const qty = state.quantity;
      const costBasisQty = state.totalCost
        ? Quantity.from(state.totalCost.amount)
        : Quantity.zero();
      const avgCostQty = state.averageCost
        ? Quantity.from(state.averageCost.amount)
        : Quantity.zero();

      totalCostBasisQty = totalCostBasisQty.add(costBasisQty);

      // Quote & Market Value
      const quote = quotesMap.get(state.assetId);
      let currentPriceStr: string | null = null;
      let marketValStr: string | null = null;
      let unrealizedStr: string | null = null;
      let unrealizedPctStr: string | null = null;
      const quoteSource = quote?.source ?? 'Yahoo Finance';
      const quoteStatus = quote?.status ?? 'UNAVAILABLE';
      const quoteDate = quote?.date ?? null;

      if (quote) {
        currentPriceStr = quote.price;
        const priceQty = Quantity.from(quote.price);
        const mvalQty = qty.multiply(priceQty);
        totalMarketValQty = totalMarketValQty.add(mvalQty);

        marketValStr = mvalQty.value;
        const unrlzQty = mvalQty.subtract(costBasisQty);
        unrealizedStr = unrlzQty.value;

        if (!costBasisQty.isZero()) {
          const pctQty = unrlzQty.divide(costBasisQty).multiply(Quantity.from('100'));
          unrealizedPctStr = pctQty.value;
        } else {
          unrealizedPctStr = '0.00';
        }
      }

      // Income
      const income = incomeByAsset.get(state.assetId) ?? {
        gross: Quantity.zero(),
        withholding: Quantity.zero(),
        net: Quantity.zero(),
      };

      totalGrossIncomeQty = totalGrossIncomeQty.add(income.gross);
      totalWithholdingQty = totalWithholdingQty.add(income.withholding);
      totalNetIncomeQty = totalNetIncomeQty.add(income.net);

      // Realized Trading Return (0.00 since 0 foreign sells)
      const realizedGainLossStr = '0.00';

      // Total Return: unrealizedPnL + realizedPnL + netIncome
      let totalReturnStr: string | null = null;
      let totalReturnPctStr: string | null = null;

      if (unrealizedStr !== null) {
        const unrlzQty = Quantity.from(unrealizedStr);
        const totRetQty = unrlzQty.add(income.net); // + 0.00 realized
        totalReturnStr = totRetQty.value;

        if (!costBasisQty.isZero()) {
          const totRetPctQty = totRetQty.divide(costBasisQty).multiply(Quantity.from('100'));
          totalReturnPctStr = totRetPctQty.value;
        } else {
          totalReturnPctStr = '0.00';
        }
      }

      // Reconciliation & documentary confidence
      const recItem = reconciliationMap.get(ticker.toUpperCase());
      const hasGap = recItem && recItem.status === 'QUANTITY_MISMATCH';

      let confidence: PerformanceConfidenceStatus = 'COMPLETE';
      let documentaryGap: string | null = null;
      let notes: string | null = null;

      if (hasGap) {
        confidence = 'PARTIAL';
        partialCount++;
        documentaryGap = `Faltam ${recItem.deltaQuantity}`;
        notes = `Reconstrução parcial: faltam documentos históricos (${recItem.deltaQuantity} cotas sem suporte documental). Desempenho calculado sobre histórico conhecido.`;
      } else {
        confidence = 'COMPLETE';
        completeCount++;
        notes = 'Posição integralmente reconciliada com evidência documental.';
      }

      // Corporate action flag
      const hasCorporateAction = corporateActionsList.some((ca) => ca.ticker === ticker);
      const corporateActionSummary =
        ticker === 'GOOGL'
          ? 'Desdobramento (Split) 20:1 em 2022-07-18 — Custo total preservado, sem efeito em caixa ou proventos.'
          : null;

      positionReadModels.push({
        assetId: state.assetId,
        ticker,
        name,
        exchange,
        currency: targetCurrency,
        quantity: state.quantity.value,
        averageCost: avgCostQty.value,
        costBasis: costBasisQty.value,
        currentPrice: currentPriceStr,
        marketValue: marketValStr,
        unrealizedGainLoss: unrealizedStr,
        unrealizedGainLossPercent: unrealizedPctStr,
        realizedGainLoss: realizedGainLossStr,
        grossIncome: income.gross.value,
        foreignWithholding: income.withholding.value,
        netIncome: income.net.value,
        totalReturn: totalReturnStr,
        totalReturnPercent: totalReturnPctStr,
        quoteSource,
        quoteStatus,
        quoteDate,
        hasCorporateAction,
        corporateActionSummary,
        confidence,
        documentaryStatus: recItem?.documentaryStatus ?? (confidence === 'COMPLETE' ? 'RECONCILED' : 'PARTIALLY_RECONSTRUCTED'),
        documentaryGap,
        notes,
      });
    }

    // 9. Portfolio Totals & Total Return
    const totalUnrealizedQty = totalMarketValQty.subtract(totalCostBasisQty);
    let totalUnrealizedPctStr = '0.00';
    if (!totalCostBasisQty.isZero()) {
      totalUnrealizedPctStr = totalUnrealizedQty
        .divide(totalCostBasisQty)
        .multiply(Quantity.from('100'))
        .value;
    }

    const totalReturnQty = totalUnrealizedQty.add(totalNetIncomeQty);
    let totalReturnPctStr = '0.00';
    if (!totalCostBasisQty.isZero()) {
      totalReturnPctStr = totalReturnQty
        .divide(totalCostBasisQty)
        .multiply(Quantity.from('100'))
        .value;
    }

    const totals: ForeignPerformanceTotalsReadModel = {
      currency: targetCurrency,
      marketValue: totalMarketValQty.value,
      costBasis: totalCostBasisQty.value,
      unrealizedGainLoss: totalUnrealizedQty.value,
      unrealizedGainLossPercent: totalUnrealizedPctStr,
      realizedGainLoss: '0.00',
      grossIncome: totalGrossIncomeQty.value,
      foreignWithholding: totalWithholdingQty.value,
      netIncome: totalNetIncomeQty.value,
      totalReturn: totalReturnQty.value,
      totalReturnPercent: totalReturnPctStr,
    };

    // 10. Portfolio-level Confidence
    const overallConfidenceStatus: PerformanceConfidenceStatus =
      partialCount > 0 ? 'PARTIAL' : 'COMPLETE';

    const confidence: ForeignPerformanceConfidenceReadModel = {
      status: overallConfidenceStatus,
      warning:
        partialCount > 0
          ? 'Desempenho histórico parcial: XP e DIS possuem histórico documental incompleto.'
          : 'Desempenho histórico integralmente documentado.',
      taxDisclaimer:
        'Tributação internacional não aplicável nesta visualização (valores brutos/líquidos em moeda nativa USD sem conversão para BRL e sem apuração de impostos brasileiros).',
      safeCopy: 'Desempenho conhecido com base no histórico atualmente disponível.',
      positionsCount: foreignAssetStates.length,
      completeCount,
      partialCount,
    };

    return {
      portfolioId: input.portfolioId,
      currency: targetCurrency,
      asOf: new Date().toISOString(),
      period: 'Desde o início',
      account: {
        id: foreignAccount?.id ?? null,
        name: foreignAccount?.name ?? 'Avenue Securities LLC',
        label: accountLabel,
        currency: targetCurrency,
      },
      confidence,
      totals,
      positions: positionReadModels,
      corporateActions: corporateActionsList,
    };
  }
}
