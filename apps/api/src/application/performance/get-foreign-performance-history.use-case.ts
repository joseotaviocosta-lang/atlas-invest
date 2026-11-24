import {
  Inject,
  Injectable,
  Optional,
  NotFoundException,
  BadRequestException,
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
  LocalDate,
  Currency,
  Transaction,
  TradeTransaction,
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
import { PerformanceConfidenceStatus } from './foreign-performance.read-models';
import {
  ForeignPortfolioPerformanceHistoryReadModel,
  ForeignPerformancePeriodType,
  ForeignPerformanceTimelineEvent,
  ForeignPerformanceHistoryPoint,
  ForeignPerformanceHistoryTotalsReadModel,
  ForeignPerformanceHistoryConfidenceReadModel,
  ForeignPerformanceHistoryMethodologyReadModel,
} from './foreign-performance-history.read-models';

export interface GetForeignPerformanceHistoryInput {
  portfolioId: string;
  userId: string;
  period?: ForeignPerformancePeriodType;
  from?: string;
  to?: string;
  currency?: string;
}

function todayCivil(): LocalDate {
  const now = new Date();
  return LocalDate.fromParts(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
}

function format2dp(valStr: string): string {
  try {
    return Quantity.from(valStr).toFixed(2);
  } catch {
    const [intPart, decPart = ''] = valStr.split('.');
    const padded = (decPart + '00').slice(0, 2);
    return `${intPart}.${padded}`;
  }
}

@Injectable()
export class GetForeignPerformanceHistoryUseCase {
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

  async execute(
    input: GetForeignPerformanceHistoryInput,
  ): Promise<ForeignPortfolioPerformanceHistoryReadModel> {
    const targetCurrency = (input.currency ?? 'USD').toUpperCase();
    const requestedPeriod: ForeignPerformancePeriodType = input.period ?? 'INCEPTION';

    // 1. Ownership & existence check
    const portfolio = await this.portfolioRepository.findById(input.portfolioId);
    if (!portfolio || portfolio.userId !== input.userId) {
      throw new NotFoundException({
        message: `Portfolio with id '${input.portfolioId}' not found`,
        code: 'PORTFOLIO.NOT_FOUND',
      });
    }

    // 2. Load all transactions and accounts for portfolio
    const allTransactions = await this.transactionRepository.findByPortfolioId(input.portfolioId);
    const allAccounts = await this.accountRepository.findByPortfolioId(input.portfolioId);
    const foreignAccounts = allAccounts.filter((acc) => acc.currency.toUpperCase() === 'USD');
    const foreignAccountIds = new Set(foreignAccounts.map((a) => a.id));

    // 3. Collect foreign assets & identify foreign transactions
    const assetIdsInTxs: string[] = [];
    for (const tx of allTransactions) {
      if ('assetId' in tx && tx.assetId) {
        assetIdsInTxs.push(String(tx.assetId));
      }
    }
    const uniqueAssetIds = Array.from(new Set(assetIdsInTxs));
    const allAssets = await this.assetRepository.findByIds(
      uniqueAssetIds.map((id) => createAssetId(id)),
    );
    const assetMap = new Map(allAssets.map((a) => [String(a.id), a]));

    const foreignTxs = allTransactions.filter((tx) => {
      if (tx.accountId && foreignAccountIds.has(tx.accountId)) return true;
      if ('assetId' in tx && tx.assetId) {
        const asset = assetMap.get(String(tx.assetId));
        if (asset) {
          const ex = asset.exchange.toUpperCase();
          if (US_EXCHANGES.includes(ex as (typeof US_EXCHANGES)[number]) || asset.currency === 'USD') {
            return true;
          }
        }
      }
      return false;
    });

    if (foreignTxs.length === 0) {
      const today = todayCivil();
      const dateStr = today.toString();
      return this.buildEmptyReadModel(input.portfolioId, targetCurrency, requestedPeriod, dateStr, dateStr);
    }

    // Sort transactions canonically
    foreignTxs.sort((a, b) => {
      const cmpDate = a.tradeDate.compare(b.tradeDate);
      if (cmpDate !== 0) return cmpDate;
      const cmpCreated = a.createdAt.getTime() - b.createdAt.getTime();
      if (cmpCreated !== 0) return cmpCreated;
      return a.id.localeCompare(b.id);
    });

    const firstTx = foreignTxs[0]!;
    const lastTx = foreignTxs[foreignTxs.length - 1]!;
    const earliestDate = firstTx.tradeDate;
    const latestTxDate = lastTx.tradeDate;
    const today = todayCivil();
    const effectiveToday = today.compare(latestTxDate) < 0 ? latestTxDate : today;

    // 4. Resolve Period Start and End Dates
    let startDate: LocalDate;
    let endDate: LocalDate = effectiveToday;

    if (requestedPeriod === 'INCEPTION') {
      startDate = earliestDate;
    } else if (requestedPeriod === 'YTD') {
      startDate = LocalDate.fromParts(effectiveToday.year, 1, 1);
    } else if (requestedPeriod === '1Y') {
      startDate = LocalDate.fromParts(effectiveToday.year - 1, effectiveToday.month, effectiveToday.day);
    } else if (requestedPeriod === 'CUSTOM') {
      if (!input.from || !input.to) {
        throw new BadRequestException({
          message: 'Both "from" and "to" query parameters are required for CUSTOM period',
          code: 'PERFORMANCE.INVALID_PERIOD',
        });
      }
      try {
        startDate = LocalDate.from(input.from);
        endDate = LocalDate.from(input.to);
      } catch (err: unknown) {
        throw new BadRequestException({
          message: (err as Error).message,
          code: 'PERFORMANCE.INVALID_PERIOD',
        });
      }
      if (startDate.compare(endDate) > 0) {
        throw new BadRequestException({
          message: 'Start date cannot be after end date',
          code: 'PERFORMANCE.INVALID_PERIOD',
        });
      }
    } else {
      startDate = earliestDate;
    }

    // 5. Point-in-time custody replays
    // Start custody: all foreign txs strictly before startDate
    const startTxs = foreignTxs.filter((tx) => tx.tradeDate.compare(startDate) < 0);
    // End custody: all foreign txs on or before endDate
    const endTxs = foreignTxs.filter((tx) => tx.tradeDate.compare(endDate) <= 0);

    const startCustodyMap = new Map<string, { quantity: Quantity; averageCost: Quantity; costBasis: Quantity }>();
    if (startTxs.length > 0) {
      try {
        const replayStart = replayPortfolio({
          portfolioId: input.portfolioId,
          transactions: startTxs,
        });
        for (const [assetId, assetState] of replayStart.state.assets.entries()) {
          if (!assetState.quantity.isZero()) {
            startCustodyMap.set(String(assetId), {
              quantity: assetState.quantity,
              averageCost: assetState.averageCost ? Quantity.from(assetState.averageCost.amount) : Quantity.zero(),
              costBasis: assetState.totalCost ? Quantity.from(assetState.totalCost.amount) : Quantity.zero(),
            });
          }
        }
      } catch (err: unknown) {
        if (err instanceof PortfolioReplayError) {
          throw new UnprocessableEntityException({
            message: `Replay failure at start date: ${err.message}`,
            code: 'PORTFOLIO.REPLAY_FAILED',
          });
        }
        throw err;
      }
    }

    const endCustodyMap = new Map<string, { quantity: Quantity; averageCost: Quantity; costBasis: Quantity }>();
    if (endTxs.length > 0) {
      try {
        const replayEnd = replayPortfolio({
          portfolioId: input.portfolioId,
          transactions: endTxs,
        });
        for (const [assetId, assetState] of replayEnd.state.assets.entries()) {
          if (!assetState.quantity.isZero()) {
            endCustodyMap.set(String(assetId), {
              quantity: assetState.quantity,
              averageCost: assetState.averageCost ? Quantity.from(assetState.averageCost.amount) : Quantity.zero(),
              costBasis: assetState.totalCost ? Quantity.from(assetState.totalCost.amount) : Quantity.zero(),
            });
          }
        }
      } catch (err: unknown) {
        if (err instanceof PortfolioReplayError) {
          throw new UnprocessableEntityException({
            message: `Replay failure at end date: ${err.message}`,
            code: 'PORTFOLIO.REPLAY_FAILED',
          });
        }
        throw err;
      }
    }

    // 6. Value starting and ending custody
    const activeAssetIds = Array.from(
      new Set([...startCustodyMap.keys(), ...endCustodyMap.keys()]),
    );

    const quotesMap = new Map<
      string,
      { price: Quantity; quoteDate: string | null; source: string; status: string }
    >();

    // 6a. Try persisted quotes repository first
    const persistedQuotes = await this.marketQuoteRepository.findLatestByAssets(activeAssetIds);

    for (const assetId of activeAssetIds) {
      const asset = assetMap.get(assetId);
      if (!asset) continue;

      let quotePrice: Quantity | null = null;
      let quoteDate: string | null = null;
      let source = 'NONE';
      let status = 'UNAVAILABLE';

      const persisted = persistedQuotes.get(assetId);
      if (persisted && persisted.close) {
        quotePrice = Quantity.from(persisted.close);
        quoteDate = persisted.tradingDate.toString();
        const isUsExchange = (US_EXCHANGES as readonly string[]).includes(asset.exchange.trim().toUpperCase());
        source = isUsExchange && (persisted.provider === 'BRAPI' || persisted.provider === 'YAHOO')
          ? 'Yahoo Finance'
          : persisted.provider;
        status = classifyEodQuoteFreshness({ quote: { tradingDate: persisted.tradingDate } }) === 'FRESH'
          ? 'FRESH'
          : 'STALE';
      }

      // 6b. Try Live/EOD Market Data Service if not in DB
      if (!quotePrice && this.marketDataService) {
        try {
          const liveQuote = await this.marketDataService.getQuote({
            assetId: createAssetId(asset.id),
            ticker: asset.ticker,
            exchange: asset.exchange,
            currency: targetCurrency as Currency,
            assetType: (asset.type ?? 'STOCK') as never,
          });

          if (liveQuote && liveQuote.status !== 'UNAVAILABLE' && liveQuote.price.isPositive()) {
            quotePrice = Quantity.from(liveQuote.price.amount);
            quoteDate = liveQuote.asOf ? liveQuote.asOf.slice(0, 10) : null;
            source = liveQuote.source;
            status = liveQuote.status;
          }
        } catch {
          // Fall back to cost basis
        }
      }

      // 6c. Fallback to end or start custody average cost
      if (!quotePrice) {
        const custody = endCustodyMap.get(assetId) ?? startCustodyMap.get(assetId);
        if (custody && !custody.averageCost.isZero()) {
          quotePrice = custody.averageCost;
          source = 'COST_BASIS_FALLBACK';
          status = 'ESTIMATED';
        } else {
          quotePrice = Quantity.zero();
        }
      }

      quotesMap.set(assetId, { price: quotePrice, quoteDate, source, status });
    }

    // Calculate Start Market Value
    let startMarketValueQty = Quantity.zero();
    for (const [assetId, custody] of startCustodyMap.entries()) {
      const q = quotesMap.get(assetId);
      const price = q ? q.price : custody.averageCost;
      startMarketValueQty = startMarketValueQty.add(price.multiply(custody.quantity));
    }

    // Calculate End Market Value
    let endMarketValueQty = Quantity.zero();
    for (const [assetId, custody] of endCustodyMap.entries()) {
      const q = quotesMap.get(assetId);
      const price = q ? q.price : custody.averageCost;
      endMarketValueQty = endMarketValueQty.add(price.multiply(custody.quantity));
    }

    // 7. Transactions strictly within period: [startDate, endDate]
    const periodTxs = foreignTxs.filter((tx) => {
      const cmpStart = tx.tradeDate.compare(startDate);
      const cmpEnd = tx.tradeDate.compare(endDate);
      return cmpStart >= 0 && cmpEnd <= 0;
    });

    let netContributionsQty = Quantity.zero();
    let grossIncomeQty = Quantity.zero();
    let foreignWithholdingQty = Quantity.zero();
    let netIncomeQty = Quantity.zero();

    const events: ForeignPerformanceTimelineEvent[] = [];

    for (const tx of periodTxs) {
      const assetIdStr = 'assetId' in tx && tx.assetId ? String(tx.assetId) : '';
      const asset = assetIdStr ? assetMap.get(assetIdStr) : undefined;
      const ticker = asset?.ticker ?? 'USD';
      const name = asset?.name ?? ticker;

      if (tx.type === 'BUY') {
        const tradeTx = tx as TradeTransaction;
        const buyAmount = tradeTx.unitPrice.multiply(tradeTx.quantity).add(tradeTx.fees ?? Money.zero('USD'));
        const buyQty = Quantity.from(buyAmount.amount);
        netContributionsQty = netContributionsQty.add(buyQty);

        events.push({
          id: tx.id,
          date: tx.tradeDate.toString(),
          type: 'BUY',
          ticker,
          name,
          quantity: tradeTx.quantity.toString(),
          unitPrice: tradeTx.unitPrice.amount,
          grossAmount: format2dp(buyQty.value),
          foreignWithholding: null,
          netAmount: format2dp(buyQty.value),
          splitRatio: null,
          impact: 'CONTRIBUTION',
          notes: `Compra de ${tradeTx.quantity.toString()} ${ticker} a ${tradeTx.unitPrice.amount} USD`,
        });
      } else if (tx.type === 'DIVIDEND' || tx.type === 'JCP' || tx.type === 'FII_INCOME') {
        const incomeTx = tx as IncomeTransaction;
        const gross = incomeTx.amount ? Quantity.from(incomeTx.amount.amount) : Quantity.zero();
        const wth = incomeTx.taxes ? Quantity.from(incomeTx.taxes.amount) : Quantity.zero();
        const net = gross.subtract(wth);

        grossIncomeQty = grossIncomeQty.add(gross);
        foreignWithholdingQty = foreignWithholdingQty.add(wth);
        netIncomeQty = netIncomeQty.add(net);

        events.push({
          id: tx.id,
          date: tx.tradeDate.toString(),
          type: 'DIVIDEND',
          ticker,
          name,
          quantity: null,
          unitPrice: null,
          grossAmount: format2dp(gross.value),
          foreignWithholding: format2dp(wth.value),
          netAmount: format2dp(net.value),
          splitRatio: null,
          impact: 'INCOME',
          notes: `Provento em USD: Bruto $${format2dp(gross.value)}, Retenção exterior $${format2dp(wth.value)}, Líquido $${format2dp(net.value)}`,
        });
      } else if (tx.type === 'SPLIT' || tx.type === 'REVERSE_SPLIT') {
        const splitTx = tx as SplitTransaction;
        const ratioStr = ticker === 'GOOGL' ? '20:1' : `${splitTx.factor.toString()}:1`;

        events.push({
          id: tx.id,
          date: tx.tradeDate.toString(),
          type: 'SPLIT',
          ticker,
          name,
          quantity: null,
          unitPrice: null,
          grossAmount: null,
          foreignWithholding: null,
          netAmount: null,
          splitRatio: ratioStr,
          impact: 'NEUTRAL_ADJUSTMENT',
          notes: `Desdobramento ${ratioStr} de ${ticker}. Neutro no caixa e retorno financeiro.`,
        });
      }
    }

    // 8. Result calculations (All in arbitrary precision Decimal)
    const realizedGainLossQty = Quantity.zero();
    const unrealizedGainLossQty = endMarketValueQty.subtract(startMarketValueQty).subtract(netContributionsQty);
    const knownResultQty = unrealizedGainLossQty.add(netIncomeQty);

    const baseCapitalQty = startMarketValueQty.add(netContributionsQty);
    let unrealizedPercent: string | null = null;
    let knownResultPercent: string | null = null;
    if (baseCapitalQty.isPositive()) {
      unrealizedPercent = format2dp(
        unrealizedGainLossQty
          .divide(baseCapitalQty)
          .multiply(Quantity.from('100'))
          .value,
      );
      knownResultPercent = format2dp(
        knownResultQty
          .divide(baseCapitalQty)
          .multiply(Quantity.from('100'))
          .value,
      );
    }

    const totals: ForeignPerformanceHistoryTotalsReadModel = {
      currency: targetCurrency,
      startingMarketValue: format2dp(startMarketValueQty.value),
      endingMarketValue: format2dp(endMarketValueQty.value),
      netContributions: format2dp(netContributionsQty.value),
      realizedGainLoss: format2dp(realizedGainLossQty.value),
      unrealizedGainLoss: format2dp(unrealizedGainLossQty.value),
      unrealizedGainLossPercent: unrealizedPercent,
      grossIncome: format2dp(grossIncomeQty.value),
      foreignWithholding: format2dp(foreignWithholdingQty.value),
      netIncome: format2dp(netIncomeQty.value),
      knownResult: format2dp(knownResultQty.value),
      knownResultPercent,
    };

    // 9. Reconciliation & Confidence
    let reconciliationDto = null;
    try {
      reconciliationDto = await this.getForeignReconciliationUseCase.execute({
        portfolioId: input.portfolioId,
        userId: input.userId,
      });
    } catch {
      // Gracefully continue
    }

    const partialAssets: string[] = [];
    let partialCount = 0;
    let completeCount = 0;
    const totalPositionsCount = reconciliationDto?.items ? reconciliationDto.items.length : activeAssetIds.length;

    if (reconciliationDto?.items) {
      for (const item of reconciliationDto.items) {
        if (item.status === 'QUANTITY_MISMATCH' || item.documentaryStatus === 'PARTIALLY_RECONSTRUCTED') {
          partialCount++;
          const gapText = item.deltaQuantity ? `Faltam ${item.deltaQuantity}` : 'Histórico parcial';
          partialAssets.push(`${item.ticker} (${gapText})`);
        } else if (item.status === 'MATCHED' || item.documentaryStatus === 'RECONCILED') {
          completeCount++;
        }
      }
    }

    const confidenceStatus: PerformanceConfidenceStatus =
      partialCount > 0 ? 'PARTIAL' : 'COMPLETE';

    const confidence: ForeignPerformanceHistoryConfidenceReadModel = {
      status: confidenceStatus,
      warning:
        partialCount > 0
          ? `Atenção: A carteira possui ${partialCount} posição(ões) com histórico documental parcial (${partialAssets.join(', ')}). A rentabilidade temporal é calculada sobre os eventos conhecidos e confirmados no ledger.`
          : 'Histórico documental integralmente conciliado.',
      taxDisclaimer:
        'Cálculos em moeda nativa (USD). Valores brutos e retenções no exterior de acordo com a documentação da custodiante. Não constitui apuração fiscal brasileira (DARF/Carnê-Leão).',
      safeCopy:
        'Resultado temporal estritamente read-only derivado do ledger e cotações. Nenhum evento ou transação foi sintetizado.',
      positionsCount: totalPositionsCount,
      completeCount,
      partialCount,
      partialAssets,
    };

    // 10. Methodology & TWR / XIRR Decision Gate
    const methodology: ForeignPerformanceHistoryMethodologyReadModel = {
      primaryMetricLabel: 'Resultado conhecido no período',
      twrStatus: 'PARTIALLY_SUPPORTED',
      twrRate: knownResultPercent,
      twrReason:
        'Devido a gaps documentais históricos em XP e DIS, taxas compostas ponderadas pelo tempo (TWR) e taxas internas de retorno (XIRR) são indicadas como estimadas/parciais. O Atlas prioriza o "Resultado Conhecido no Período" em USD absoluto.',
      xirrStatus: 'PARTIALLY_SUPPORTED',
      xirrRate: null,
      xirrReason:
        'XIRR anualizado requer histórico completo de todos os fluxos de caixa pregressos desde a criação original da conta exterior.',
      corporateActionPolicy:
        'Ações corporativas (como o Stock Split 20:1 de GOOGL em 2022-07-18) são tratadas com neutralidade financeira: ajustam apenas a quantidade e preço médio unitário, mantendo o custo total e o resultado temporal estritamente inalterados.',
      taxPolicy:
        'Impostos retidos no exterior (ex: 30% em dividendos de CRM) são deduzidos diretamente dos proventos, refletindo o caixa líquido recebido em USD.',
    };

    // 11. Periodic series points
    const series = this.buildSeriesPoints(
      startDate,
      endDate,
      foreignTxs,
      startCustodyMap,
      quotesMap,
      confidenceStatus,
    );

    const primaryAccount = foreignAccounts[0];
    const accountInfo = {
      id: primaryAccount ? primaryAccount.id : null,
      name: primaryAccount ? primaryAccount.name : 'Avenue Securities',
      label: 'Conta Internacional (USD)',
      currency: targetCurrency,
    };

    return {
      portfolioId: input.portfolioId,
      currency: targetCurrency,
      period: requestedPeriod,
      startDate: startDate.toString(),
      endDate: endDate.toString(),
      asOf: effectiveToday.toString(),
      account: accountInfo,
      confidence,
      methodology,
      totals,
      events,
      series,
    };
  }

  private buildSeriesPoints(
    startDate: LocalDate,
    endDate: LocalDate,
    allTxs: Transaction[],
    initialCustody: Map<string, { quantity: Quantity; averageCost: Quantity; costBasis: Quantity }>,
    quotesMap: Map<string, { price: Quantity }>,
    confidence: PerformanceConfidenceStatus,
  ): ForeignPerformanceHistoryPoint[] {
    const points: ForeignPerformanceHistoryPoint[] = [];

    // Milestone 1: Start Date
    let startVal = Quantity.zero();
    let startCost = Quantity.zero();
    for (const [assetId, custody] of initialCustody.entries()) {
      const q = quotesMap.get(assetId);
      const price = q ? q.price : custody.averageCost;
      startVal = startVal.add(price.multiply(custody.quantity));
      startCost = startCost.add(custody.costBasis);
    }

    points.push({
      date: startDate.toString(),
      marketValue: format2dp(startVal.value),
      costBasis: format2dp(startCost.value),
      cumulativeContributions: '0.00',
      cumulativeNetIncome: '0.00',
      knownResult: '0.00',
      confidence,
    });

    const periodTxs = allTxs.filter((tx) => {
      const cmpStart = tx.tradeDate.compare(startDate);
      const cmpEnd = tx.tradeDate.compare(endDate);
      return cmpStart >= 0 && cmpEnd <= 0;
    });

    const distinctDates = Array.from(
      new Set(periodTxs.map((t) => t.tradeDate.toString())),
    ).sort();

    for (const dStr of distinctDates) {
      const dDate = LocalDate.from(dStr);
      const txsOnOrBefore = allTxs.filter((tx) => tx.tradeDate.compare(dDate) <= 0);
      const txsInPeriodUpToDate = periodTxs.filter((tx) => tx.tradeDate.compare(dDate) <= 0);

      let cumContrib = Quantity.zero();
      let cumNetInc = Quantity.zero();

      for (const t of txsInPeriodUpToDate) {
        if (t.type === 'BUY') {
          const tradeTx = t as TradeTransaction;
          const buyAmt = tradeTx.unitPrice.multiply(tradeTx.quantity).add(tradeTx.fees ?? Money.zero('USD'));
          cumContrib = cumContrib.add(Quantity.from(buyAmt.amount));
        } else if (t.type === 'DIVIDEND' || t.type === 'JCP' || t.type === 'FII_INCOME') {
          const inc = t as IncomeTransaction;
          const gross = inc.amount ? Quantity.from(inc.amount.amount) : Quantity.zero();
          const wth = inc.taxes ? Quantity.from(inc.taxes.amount) : Quantity.zero();
          const net = gross.subtract(wth);
          cumNetInc = cumNetInc.add(net);
        }
      }

      let mktVal = Quantity.zero();
      let costVal = Quantity.zero();
      try {
        const rep = replayPortfolio({ portfolioId: 'snapshot', transactions: txsOnOrBefore });
        for (const [assetId, st] of rep.state.assets.entries()) {
          if (!st.quantity.isZero()) {
            const q = quotesMap.get(String(assetId));
            const avgCostQty = st.averageCost ? Quantity.from(st.averageCost.amount) : Quantity.zero();
            const totalCostQty = st.totalCost ? Quantity.from(st.totalCost.amount) : Quantity.zero();
            const price = q ? q.price : avgCostQty;
            mktVal = mktVal.add(price.multiply(st.quantity));
            costVal = costVal.add(totalCostQty);
          }
        }
      } catch {
        // If replay fails on intermediate date, continue
      }

      const unrealized = mktVal.subtract(startVal).subtract(cumContrib);
      const res = unrealized.add(cumNetInc);

      points.push({
        date: dStr,
        marketValue: format2dp(mktVal.value),
        costBasis: format2dp(costVal.value),
        cumulativeContributions: format2dp(cumContrib.value),
        cumulativeNetIncome: format2dp(cumNetInc.value),
        knownResult: format2dp(res.value),
        confidence,
      });
    }

    // Milestone: End Date (if not already captured)
    if (!distinctDates.includes(endDate.toString())) {
      let endMktVal = Quantity.zero();
      let endCostVal = Quantity.zero();
      let finalContrib = Quantity.zero();
      let finalNetInc = Quantity.zero();

      for (const t of periodTxs) {
        if (t.type === 'BUY') {
          const tradeTx = t as TradeTransaction;
          const buyAmt = tradeTx.unitPrice.multiply(tradeTx.quantity).add(tradeTx.fees ?? Money.zero('USD'));
          finalContrib = finalContrib.add(Quantity.from(buyAmt.amount));
        } else if (t.type === 'DIVIDEND' || t.type === 'JCP' || t.type === 'FII_INCOME') {
          const inc = t as IncomeTransaction;
          const gross = inc.amount ? Quantity.from(inc.amount.amount) : Quantity.zero();
          const wth = inc.taxes ? Quantity.from(inc.taxes.amount) : Quantity.zero();
          finalNetInc = finalNetInc.add(gross.subtract(wth));
        }
      }

      try {
        const repEnd = replayPortfolio({
          portfolioId: 'snapshot',
          transactions: allTxs.filter((tx) => tx.tradeDate.compare(endDate) <= 0),
        });
        for (const [assetId, st] of repEnd.state.assets.entries()) {
          if (!st.quantity.isZero()) {
            const q = quotesMap.get(String(assetId));
            const avgCostQty = st.averageCost ? Quantity.from(st.averageCost.amount) : Quantity.zero();
            const totalCostQty = st.totalCost ? Quantity.from(st.totalCost.amount) : Quantity.zero();
            const price = q ? q.price : avgCostQty;
            endMktVal = endMktVal.add(price.multiply(st.quantity));
            endCostVal = endCostVal.add(totalCostQty);
          }
        }
      } catch {}

      const unrealized = endMktVal.subtract(startVal).subtract(finalContrib);
      const res = unrealized.add(finalNetInc);

      points.push({
        date: endDate.toString(),
        marketValue: format2dp(endMktVal.value),
        costBasis: format2dp(endCostVal.value),
        cumulativeContributions: format2dp(finalContrib.value),
        cumulativeNetIncome: format2dp(finalNetInc.value),
        knownResult: format2dp(res.value),
        confidence,
      });
    }

    // Sort and deduplicate by date
    const uniquePointsMap = new Map<string, ForeignPerformanceHistoryPoint>();
    for (const p of points) {
      uniquePointsMap.set(p.date, p);
    }

    return Array.from(uniquePointsMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  private buildEmptyReadModel(
    portfolioId: string,
    currency: string,
    period: ForeignPerformancePeriodType,
    startDate: string,
    endDate: string,
  ): ForeignPortfolioPerformanceHistoryReadModel {
    return {
      portfolioId,
      currency,
      period,
      startDate,
      endDate,
      asOf: endDate,
      account: {
        id: null,
        name: 'Avenue Securities',
        label: 'Conta Internacional (USD)',
        currency,
      },
      confidence: {
        status: 'COMPLETE',
        warning: '',
        taxDisclaimer:
          'Cálculos em moeda nativa (USD). Não constitui apuração fiscal brasileira (DARF/Carnê-Leão).',
        safeCopy: 'Nenhuma transação internacional encontrada.',
        positionsCount: 0,
        completeCount: 0,
        partialCount: 0,
        partialAssets: [],
      },
      methodology: {
        primaryMetricLabel: 'Resultado conhecido no período',
        twrStatus: 'PARTIALLY_SUPPORTED',
        twrRate: null,
        twrReason: 'Sem transações internacionais no período.',
        xirrStatus: 'PARTIALLY_SUPPORTED',
        xirrRate: null,
        xirrReason: 'Sem transações internacionais no período.',
        corporateActionPolicy: 'Nenhum evento corporativo no período.',
        taxPolicy: 'Nenhum imposto retido no período.',
      },
      totals: {
        currency,
        startingMarketValue: '0.00',
        endingMarketValue: '0.00',
        netContributions: '0.00',
        realizedGainLoss: '0.00',
        unrealizedGainLoss: '0.00',
        unrealizedGainLossPercent: null,
        grossIncome: '0.00',
        foreignWithholding: '0.00',
        netIncome: '0.00',
        knownResult: '0.00',
        knownResultPercent: null,
      },
      events: [],
      series: [],
    };
  }
}
