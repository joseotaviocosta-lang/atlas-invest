import { Inject, Injectable, NotFoundException, BadRequestException, ForbiddenException, ConflictException } from '@nestjs/common';
import { classifyQuoteFreshness, classifyQuoteTemporal } from '@atlas/income-engine';
import { beginHttpBudget, endHttpBudget } from '@atlas/market-data';
import {
  IPortfolioRepository,
  ITransactionRepository,
  IAssetRepository,
  IMarketQuoteRepository,
} from '@atlas/database';
import { LocalDate } from '@atlas/domain';
import { replayPortfolio, derivePerformanceAssetUniverse } from '@atlas/portfolio-engine';
import {
  MarketDataProvider,
  HistoricalMarketDataProvider,
  BrapiProviderAdapter,
  BrapiHistoricalMarketDataProvider,
  InMemoryMarketDataProvider,
  InMemoryHistoricalMarketDataProvider,
  YahooProviderAdapter,
  YahooHistoricalMarketDataProvider,
  RoutingMarketDataProvider,
  RoutingHistoricalMarketDataProvider,
  assetRefFromAsset,
  normalizeTradingDate,
  daysBetweenLocalDates,
  resolveMarketDataSymbol,
} from '@atlas/market-data';
import {
  PORTFOLIO_REPOSITORY,
  TRANSACTION_REPOSITORY,
  ASSET_REPOSITORY,
  MARKET_QUOTE_REPOSITORY,
} from '../../database/tokens';
import {
  MARKET_DATA_PROVIDER,
  HISTORICAL_MARKET_DATA_INGESTION_PROVIDER,
} from '../../market-data/tokens';

export interface IngestionReceipt {
  portfolioId: string;
  provider: string;
  requestedAssets: number;
  resolvedAssets: number;
  skippedAssets: number;
  quotesFetched: number;
  quotesInserted: number;
  quotesUnchanged: number;
  quotesRevised: number;
  authRequiredAssets: string[];
  missingAssets: string[];
  rateLimitedAssets: string[];
  providerErrors: string[];
  /** APP-26H/H04 — quotes rejected by the acceptance policy (never persisted over valid data). */
  qualityDiscardedAssets: string[];
  scope: string;
  /** APP-26H-R1/R05 — adapter-level provider calls made by this execution (latest: 1/asset). */
  providerCalls: number;
  /** APP-26H-R1-operacional — hard HTTP budget imposed in-path (env ATLAS_MARKET_UPDATE_MAX_HTTP_REQUESTS, default 120). */
  httpBudgetLimit: number;
  /** Conservative HTTP estimate charged before each call (latest path: 2/asset = 1 call + possible single 429 retry). */
  httpBudgetUsedEstimate: number;
  budgetExhausted: boolean;
  /** APP-26H-R1-HV01 — assets never dispatched (circuit open / budget exhausted at transport). */
  deferredAssets: string[];
  /** APP-26H-R1-HV01 — transport-level observed counters (distinct from reserved estimate). */
  httpDispatchAttempts: number;
  httpResponsesReceived: number;
  httpTimeouts: number;
  httpTransportFailures: number;
  httpRetries: number;
  httpRateLimitedResponses: number;
  circuitOpenProviders: string[];
  /** APP-26H-R1-R2 — provider-reported RateLimit-Remaining (last seen; may be null). */
  providerQuotaRemaining?: string | null;
  providerQuotaReset?: string | null;
  providerConcurrencyLimit?: string | null;
  startedAt: string;
  finishedAt: string;
  status: 'COMPLETED' | 'COMPLETED_WITH_WARNINGS' | 'EMPTY_UNIVERSE' | 'FAILED';
}

export interface UpdatePortfolioMarketDataParams {
  portfolioId: string;
  userId: string;
  lookbackDays?: number;
  from?: string;
  to?: string;
  providerOverride?: 'BRAPI' | 'IN_MEMORY';
  /** APP-26H/H04 + HV01 controlled scopes (latest-quote path only). */
  scope?: 'open' | 'missing' | 'stale' | 'unproven' | 'pending' | 'rate_limited' | 'deferred' | 'selected';
  /** HV01 'selected' scope: explicit asset ids (intersected with open positions). */
  assetIds?: string[];
}

export interface PendingMarketQuoteItem {
  assetId: string;
  ticker: string;
  assetCurrency: string;
  exchange: string;
  expectedProvider: string;
  quantityNow: string | null;
  preservedQuote: { close: string; currency: string; tradingDate: string; provider: string; capturedAt: string | null } | null;
  freshness: string;
  temporalState: string;
  reasonCode: string;
  /** Attempt evidence is not persisted by the update use-case today (documented). */
  lastAttemptAt: string | null;
  attemptCount: number | null;
  nextAction: string;
}

@Injectable()
export class UpdatePortfolioMarketDataUseCase {
  constructor(
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepository: IAssetRepository,
    @Inject(MARKET_QUOTE_REPOSITORY)
    private readonly marketQuoteRepository: IMarketQuoteRepository,
    @Inject(MARKET_DATA_PROVIDER)
    private readonly defaultMarketDataProvider: MarketDataProvider,
    @Inject(HISTORICAL_MARKET_DATA_INGESTION_PROVIDER)
    private readonly defaultHistoricalIngestionProvider: HistoricalMarketDataProvider,
  ) {}

  // APP-26H-R1-operacional §2.2 — single-execution lock: a concurrent invocation
  // (UI double-click, parallel request, repeated trigger) cannot reset/spend a
  // second budget while the authorized execution is running.
  private static activeExecution = false;

  async execute(params: UpdatePortfolioMarketDataParams): Promise<IngestionReceipt> {
    if (UpdatePortfolioMarketDataUseCase.activeExecution) {
      throw new ConflictException({
        message: 'Já existe uma atualização de cotações em execução.',
        code: 'MARKET_DATA.UPDATE_IN_PROGRESS',
      });
    }
    UpdatePortfolioMarketDataUseCase.activeExecution = true;
    try {
      return await this.executeInternal(params);
    } finally {
      UpdatePortfolioMarketDataUseCase.activeExecution = false;
    }
  }

  private async executeInternal(params: UpdatePortfolioMarketDataParams): Promise<IngestionReceipt> {
    const startedAt = new Date().toISOString();

    // 1. Authorize portfolio ownership (Strict 404 anti-enumeration)
    const portfolio = await this.portfolioRepository.findById(params.portfolioId);
    if (!portfolio || portfolio.userId !== params.userId) {
      throw new NotFoundException({
        message: `Portfolio with id '${params.portfolioId}' not found`,
        code: 'PORTFOLIO.NOT_FOUND',
      });
    }

    // APP-26H/H04 authorization gates (backend-enforced, never UI-only):
    // - Real providers require ATLAS_MARKET_UPDATE_ENABLED=true (external query + cache write).
    // - IN_MEMORY synthetic provider requires ATLAS_ALLOW_SYNTHETIC_MARKET_UPDATE=true
    //   (demonstration path; scratch launchers set it, Owner candidate runtime does not).
    const syntheticAllowed =
      process.env.ATLAS_ALLOW_SYNTHETIC_MARKET_UPDATE === 'true' || process.env.NODE_ENV === 'test';
    if (params.providerOverride === 'IN_MEMORY' && !syntheticAllowed) {
      throw new ForbiddenException({
        message: 'Atualização sintética de cotações não autorizada neste ambiente.',
        code: 'MARKET_DATA.SYNTHETIC_UPDATE_NOT_AUTHORIZED',
      });
    }
    if (params.providerOverride !== 'IN_MEMORY' && process.env.ATLAS_MARKET_UPDATE_ENABLED !== 'true') {
      throw new ForbiddenException({
        message: 'Atualização externa de cotações não autorizada nesta fase.',
        code: 'MARKET_DATA.UPDATE_NOT_AUTHORIZED',
      });
    }

    // Determine providers (support test / dev override)
    let marketDataProvider = this.defaultMarketDataProvider;
    let historicalProvider = this.defaultHistoricalIngestionProvider;

    if (params.providerOverride === 'IN_MEMORY') {
      const inMemory = new InMemoryMarketDataProvider();
      inMemory.seed({ providerSymbol: 'PETR4', price: '38.45', currency: 'BRL', status: 'EOD' });
      inMemory.seed({ providerSymbol: 'VALE3', price: '65.00', currency: 'BRL', status: 'EOD' });
      inMemory.seed({ providerSymbol: 'ITUB4', price: '35.20', currency: 'BRL', status: 'EOD' });
      inMemory.seed({ providerSymbol: 'BBDC4', price: '14.80', currency: 'BRL', status: 'EOD' });
      inMemory.seed({ providerSymbol: 'BBAS3', price: '28.10', currency: 'BRL', status: 'EOD' });
      marketDataProvider = inMemory;

      const inMemoryHist = new InMemoryHistoricalMarketDataProvider();
      inMemoryHist.seed({
        ticker: 'PETR4',
        exchange: 'B3',
        date: '2026-10-13',
        close: '38.00',
        currency: 'BRL',
      });
      inMemoryHist.seed({
        ticker: 'PETR4',
        exchange: 'B3',
        date: '2026-10-14',
        close: '38.25',
        currency: 'BRL',
      });
      inMemoryHist.seed({
        ticker: 'PETR4',
        exchange: 'B3',
        date: '2026-10-15',
        close: '38.50',
        currency: 'BRL',
      });
      historicalProvider = inMemoryHist;
    } else if (params.providerOverride === 'BRAPI') {
      const brapi = new BrapiProviderAdapter();
      const yahoo = new YahooProviderAdapter();
      marketDataProvider = new RoutingMarketDataProvider(brapi, yahoo);
      historicalProvider = new RoutingHistoricalMarketDataProvider(
        new BrapiHistoricalMarketDataProvider(),
        new YahooHistoricalMarketDataProvider(),
      );
    }

    const providerName = marketDataProvider.provider;

    const receipt: IngestionReceipt = {
      portfolioId: params.portfolioId,
      provider: providerName,
      requestedAssets: 0,
      resolvedAssets: 0,
      skippedAssets: 0,
      quotesFetched: 0,
      quotesInserted: 0,
      quotesUnchanged: 0,
      quotesRevised: 0,
      authRequiredAssets: [],
      missingAssets: [],
      rateLimitedAssets: [],
      providerErrors: [],
      qualityDiscardedAssets: [],
      scope: params.scope ?? 'open',
      providerCalls: 0,
      httpBudgetLimit: 120,
      httpBudgetUsedEstimate: 0,
      budgetExhausted: false,
      deferredAssets: [],
      httpDispatchAttempts: 0,
      httpResponsesReceived: 0,
      httpTimeouts: 0,
      httpTransportFailures: 0,
      httpRetries: 0,
      httpRateLimitedResponses: 0,
      circuitOpenProviders: [],
      startedAt,
      finishedAt: '',
      status: 'COMPLETED',
    };

    const lookback = params.lookbackDays ?? 0;
    const isHistorical = lookback > 0 || Boolean(params.from && params.to);

    let fromDate: LocalDate | undefined;
    let toDate: LocalDate | undefined;

    if (params.from && params.to) {
      fromDate = LocalDate.from(params.from);
      toDate = LocalDate.from(params.to);
      if (fromDate.compare(toDate) > 0) {
        throw new BadRequestException({
          message: `Invalid date range: 'from' (${params.from}) cannot be after 'to' (${params.to})`,
          code: 'VALIDATION.INVALID_DATE_RANGE',
        });
      }
      const days = daysBetweenLocalDates(fromDate, toDate);
      if (days > 365 * 5) {
        throw new BadRequestException({
          message: `Date range exceeds maximum allowed limit of 5 years (requested ${days} days)`,
          code: 'VALIDATION.RANGE_TOO_LARGE',
        });
      }
    } else if (lookback > 0) {
      if (lookback > 365 * 5) {
        throw new BadRequestException({
          message: `Lookback days exceeds maximum allowed limit of 5 years (requested ${lookback} days)`,
          code: 'VALIDATION.RANGE_TOO_LARGE',
        });
      }
      const now = new Date();
      toDate = LocalDate.fromParts(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
      const past = new Date(Date.now() - lookback * 24 * 60 * 60 * 1000);
      fromDate = LocalDate.fromParts(
        past.getUTCFullYear(),
        past.getUTCMonth() + 1,
        past.getUTCDate(),
      );
    }

    // 2. Discover target asset universe
    const transactions = await this.transactionRepository.findByPortfolioId(params.portfolioId);
    let targetAssetIds: string[];
    if (isHistorical && fromDate && toDate) {
      const universe = derivePerformanceAssetUniverse({
        portfolioId: params.portfolioId,
        transactions,
        from: fromDate,
        to: toDate,
      });
      targetAssetIds = universe.map((id) => String(id));
    } else {
      const replayResult = replayPortfolio({
        portfolioId: params.portfolioId,
        transactions,
      });
      targetAssetIds = Array.from(replayResult.state.assets.keys()).map((id) => String(id));
    }

    // APP-26H/H04 controlled scope (latest-quote path): filter by persisted quote state.
    const scope = params.scope ?? 'open';
    if (!isHistorical && scope !== 'open' && targetAssetIds.length > 0) {
      const latest = await this.marketQuoteRepository.findLatestByAssets(targetAssetIds);
      const refCivil = LocalDate.fromParts(
        new Date().getUTCFullYear(),
        new Date().getUTCMonth() + 1,
        new Date().getUTCDate(),
      ).toString();
      const metas = await this.assetRepository.findByIds(targetAssetIds);
      const currencyById = new Map(metas.map((a) => [String(a.id), String(a.currency)]));
      targetAssetIds = targetAssetIds.filter((id) => {
        const q = latest.get(id);
        const freshness = classifyQuoteFreshness(
          q ? { close: q.close, currency: q.currency, tradingDate: q.tradingDate.toString() } : null,
          refCivil,
          currencyById.get(id) ?? 'BRL',
        );
        if (scope === 'missing') return freshness === 'MISSING' || freshness === 'INVALID' || freshness === 'FUTURE_DATED';
        if (scope === 'stale') return freshness === 'STALE';
        if (scope === 'unproven') return freshness === 'EFFECTIVE_DATE_UNVERIFIED';
        // APP-26H-R1-HV01/HV04 resume scopes (derived from canonical quote state):
        if (scope === 'pending') return freshness !== 'FRESH';
        if (scope === 'rate_limited') return freshness === 'EFFECTIVE_DATE_UNVERIFIED';
        if (scope === 'deferred') return freshness === 'EFFECTIVE_DATE_UNVERIFIED' || freshness === 'STALE';
        if (scope === 'selected') return (params.assetIds ?? []).includes(id);
        return true;
      });
    }

    // APP-26H-R1/R05-R06 — hard operational budget: a single execution may target
    // at most ATLAS_MARKET_UPDATE_MAX_ASSETS assets (default 50). Exceeding it
    // fails closed before any provider call.
    const maxAssets = Number.parseInt(process.env.ATLAS_MARKET_UPDATE_MAX_ASSETS ?? '50', 10);
    const assetCap = Number.isFinite(maxAssets) && maxAssets > 0 ? maxAssets : 50;
    if (targetAssetIds.length > assetCap) {
      throw new BadRequestException({
        message: `Atualização de mercado excede o limite operacional de ${assetCap} ativos por execução.`,
        code: 'MARKET_DATA.UPDATE_SCOPE_TOO_LARGE',
      });
    }

    // APP-26H-R1-operacional §2.1 — HTTP budget IMPOSED in-path, not post-counted.
    // Latest path worst case per asset = 2 HTTP (1 call + BRAPI single 429 retry;
    // Yahoo does not retry; routing is per-exchange, no cross-provider fallback).
    // Historical path = 1 HTTP per asset call. Pre-flight worst-case check fails
    // closed before any provider call; the loop re-checks the running estimate.
    const maxHttpRaw = Number.parseInt(process.env.ATLAS_MARKET_UPDATE_MAX_HTTP_REQUESTS ?? '120', 10);
    const maxHttp = Number.isFinite(maxHttpRaw) && maxHttpRaw > 0 ? maxHttpRaw : 120;
    receipt.httpBudgetLimit = maxHttp;
    // APP-26H-R1-R2 — batch-aware worst case: BRAPI chunks dispatch once
    // (x2 with retry); Yahoo groups dispatch per symbol (x1). Conservative
    // global bound uses the BRAPI batch size for all assets.
    const envBatchRaw = Number.parseInt(process.env.BRAPI_BATCH_SIZE ?? '1', 10);
    const batchEff = Number.isFinite(envBatchRaw) && envBatchRaw > 0 ? Math.min(100, envBatchRaw) : 1;
    // Gate on INITIAL dispatches (chunks); retries are bounded by the transport
    // budget itself (hard cap at dispatch), which defers the remainder instead
    // of ever exceeding the authorized HTTP ceiling.
    const worstHttp = isHistorical
      ? targetAssetIds.length
      : Math.ceil(targetAssetIds.length / batchEff);
    if (params.providerOverride !== 'IN_MEMORY' && worstHttp > maxHttp) {
      throw new BadRequestException({
        message: `Atualização excede o orçamento operacional de ${maxHttp} requisições HTTP (pior caso estimado ${worstHttp}).`,
        code: 'MARKET_DATA.UPDATE_BUDGET_EXCEEDED',
      });
    }

    receipt.requestedAssets = targetAssetIds.length;

    if (targetAssetIds.length === 0) {
      receipt.status = isHistorical ? 'EMPTY_UNIVERSE' : 'COMPLETED';
      receipt.finishedAt = new Date().toISOString();
      return receipt;
    }

    // 3. Resolve symbols from asset catalog
    const assets = await this.assetRepository.findByIds(targetAssetIds);
    const assetMap = new Map<string, (typeof assets)[number]>(
      assets.map((a) => [a.id as string, a]),
    );

    // APP-26H-R1-HV01/HV05 — transport-level budget begins for this execution
    // (real providers only; synthetic IN_MEMORY performs no HTTP transport).
    if (params.providerOverride !== 'IN_MEMORY') {
      beginHttpBudget(receipt.httpBudgetLimit);
    }

    // 4. Ingest quotes. Latest path is grouped by provider (BRAPI batch chunks
    //    of env BRAPI_BATCH_SIZE, Yahoo groups) so the documented BRAPI batch
    //    transport is effective; historical path remains per-asset.
    const envBatchRawLoop = Number.parseInt(process.env.BRAPI_BATCH_SIZE ?? '1', 10);
    const brapiBatchSize = Number.isFinite(envBatchRawLoop) && envBatchRawLoop > 0 ? Math.min(100, envBatchRawLoop) : 1;
    const US_EXCHANGES = new Set(['NASDAQ', 'NYSE', 'NYSEARCA', 'AMEX', 'OTC']);
    const providerKeyOf = (a: (typeof assets)[number]): string =>
      US_EXCHANGES.has(String(a.exchange ?? '').toUpperCase()) ? 'YAHOO' : 'BRAPI';
    let targetIdx = 0;
    while (targetIdx < targetAssetIds.length) {
      const firstId = targetAssetIds[targetIdx]!;
      const firstAsset = assetMap.get(firstId as unknown as string);
      if (!firstAsset) {
        receipt.skippedAssets++;
        targetIdx++;
        continue;
      }

      if (isHistorical && fromDate && toDate) {
        const asset = firstAsset;
        const assetRef = assetRefFromAsset(asset);
        receipt.resolvedAssets++;
        targetIdx++;
        try {
          if (params.providerOverride !== 'IN_MEMORY') {
            if (receipt.httpBudgetUsedEstimate + 1 > receipt.httpBudgetLimit) {
              receipt.budgetExhausted = true;
              break;
            }
            receipt.httpBudgetUsedEstimate += 1;
          }
          receipt.providerCalls++;
          const prices = await historicalProvider.getDailyPrices(assetRef, fromDate, toDate);
          receipt.quotesFetched += prices.length;

          for (const hp of prices) {
            const hpWeekday = new Date(Date.UTC(hp.date.year, hp.date.month - 1, hp.date.day)).getUTCDay();
            const hpToday = LocalDate.fromParts(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, new Date().getUTCDate());
            if (
              hp.currency !== String(asset.currency) ||
              !hp.close.isPositive() ||
              hp.date.compare(hpToday) > 0 ||
              (params.providerOverride !== 'IN_MEMORY' && (hpWeekday === 0 || hpWeekday === 6))
            ) {
              if (!receipt.qualityDiscardedAssets.includes(asset.ticker)) {
                receipt.qualityDiscardedAssets.push(asset.ticker);
              }
              continue;
            }
            const upsertRes = await this.marketQuoteRepository.upsertQuote({
              assetId: asset.id,
              tradingDate: hp.date,
              currency: hp.currency,
              close: hp.close.amount,
              provider: hp.source,
              providerSymbol: asset.ticker,
            });
            if (upsertRes.outcome === 'INSERTED') receipt.quotesInserted++;
            else if (upsertRes.outcome === 'UNCHANGED') receipt.quotesUnchanged++;
            else if (upsertRes.outcome === 'REVISED') receipt.quotesRevised++;
          }
        } catch {
          receipt.providerErrors.push(asset.ticker);
        }
        continue;
      }

      // Latest path: collect one provider-homogeneous chunk.
      const chunkProvider = providerKeyOf(firstAsset);
      const maxChunk = chunkProvider === 'BRAPI' ? brapiBatchSize : 10;
      const chunkAssets: (typeof assets)[number][] = [];
      const chunkRefs: ReturnType<typeof assetRefFromAsset>[] = [];
      while (targetIdx < targetAssetIds.length && chunkAssets.length < maxChunk) {
        const aid = targetAssetIds[targetIdx]!;
        const a = assetMap.get(aid as unknown as string);
        if (!a) {
          receipt.skippedAssets++;
          targetIdx++;
          continue;
        }
        if (chunkAssets.length > 0 && providerKeyOf(a) !== chunkProvider) break;
        chunkAssets.push(a);
        chunkRefs.push(assetRefFromAsset(a));
        receipt.resolvedAssets++;
        targetIdx++;
      }
      if (chunkAssets.length === 0) continue;

      try {
        if (params.providerOverride !== 'IN_MEMORY') {
          // Charge the initial dispatch now (BRAPI chunk=1 HTTP; Yahoo = per-symbol
          // inside the adapter); a possible single retry is charged after the result.
          // The transport budget remains the hard cap including retries.
          const charge = chunkProvider === 'BRAPI' ? 1 : chunkRefs.length;
          if (receipt.httpBudgetUsedEstimate + charge > receipt.httpBudgetLimit) {
            receipt.budgetExhausted = true;
            for (const a of chunkAssets) receipt.deferredAssets.push(a.ticker);
            break;
          }
          receipt.httpBudgetUsedEstimate += charge;
        }
        receipt.providerCalls++;
        const quoteResult = await marketDataProvider.getQuotes(chunkRefs);
        if (quoteResult.quotaRemaining != null) receipt.providerQuotaRemaining = quoteResult.quotaRemaining;
        if (quoteResult.quotaReset != null) receipt.providerQuotaReset = quoteResult.quotaReset;
        if (quoteResult.quotaConcurrencyLimit != null) receipt.providerConcurrencyLimit = quoteResult.quotaConcurrencyLimit;
        if (chunkProvider === 'BRAPI' && params.providerOverride !== 'IN_MEMORY' && quoteResult.unavailable.some((u) => u.code === 'MARKET_DATA.RATE_LIMITED')) {
          receipt.httpBudgetUsedEstimate += 1; // the single internal retry dispatch
        }
        const quotesByAsset = new Map(quoteResult.quotes.map((q) => [String(q.assetId), q]));
        const unavailableByAsset = new Map(quoteResult.unavailable.map((u) => [String(u.assetId), u]));

        for (const asset of chunkAssets) {
          const assetRef = chunkRefs.find((r) => String(r.assetId) === String(asset.id))!;
          const un = unavailableByAsset.get(String(asset.id));
          if (un) {
            if (un.code === 'MARKET_DATA.AUTHENTICATION_REQUIRED') {
              receipt.authRequiredAssets.push(asset.ticker);
            } else if (un.code === 'MARKET_DATA.RATE_LIMITED') {
              receipt.rateLimitedAssets.push(asset.ticker);
            } else if (un.code === 'MARKET_DATA.CIRCUIT_OPEN' || un.code === 'MARKET_DATA.BUDGET_EXHAUSTED') {
              receipt.deferredAssets.push(asset.ticker);
              if (un.code === 'MARKET_DATA.CIRCUIT_OPEN' && !receipt.circuitOpenProviders.includes(chunkProvider)) {
                receipt.circuitOpenProviders.push(chunkProvider);
              }
              if (un.code === 'MARKET_DATA.BUDGET_EXHAUSTED') receipt.budgetExhausted = true;
            } else if (un.code === 'MARKET_DATA.SYMBOL_NOT_FOUND') {
              receipt.missingAssets.push(asset.ticker);
            } else {
              receipt.providerErrors.push(asset.ticker);
            }
            continue;
          }
          const q = quotesByAsset.get(String(asset.id));
          if (!q) continue;
          receipt.quotesFetched++;
          const tradingDate = normalizeTradingDate(q.marketTime ?? q.asOf);
          const todayCivil = LocalDate.fromParts(
            new Date().getUTCFullYear(),
            new Date().getUTCMonth() + 1,
            new Date().getUTCDate(),
          );
          const weekday = new Date(Date.UTC(tradingDate.year, tradingDate.month - 1, tradingDate.day)).getUTCDay();
          let symbolMismatch = false;
          if (params.providerOverride !== 'IN_MEMORY') {
            try {
              const expected = resolveMarketDataSymbol(assetRef, q.source);
              symbolMismatch =
                expected.providerSymbol.trim().toUpperCase() !== q.providerSymbol.trim().toUpperCase();
            } catch {
              symbolMismatch = true;
            }
          }
          const unacceptable =
            q.currency !== String(asset.currency) ||
            !q.price.isPositive() ||
            tradingDate.compare(todayCivil) > 0 ||
            symbolMismatch ||
            (params.providerOverride !== 'IN_MEMORY' && (weekday === 0 || weekday === 6));
          if (unacceptable) {
            receipt.qualityDiscardedAssets.push(asset.ticker);
            continue;
          }
          const upsertRes = await this.marketQuoteRepository.upsertQuote({
            assetId: asset.id,
            tradingDate,
            currency: q.currency,
            close: q.price.amount,
            provider: q.source,
            providerSymbol: q.providerSymbol,
          });
          if (upsertRes.outcome === 'INSERTED') receipt.quotesInserted++;
          else if (upsertRes.outcome === 'UNCHANGED') receipt.quotesUnchanged++;
          else if (upsertRes.outcome === 'REVISED') receipt.quotesRevised++;
        }
      } catch {
        for (const a of chunkAssets) receipt.providerErrors.push(a.ticker);
      }
    }

    if (
      receipt.authRequiredAssets.length > 0 ||
      receipt.missingAssets.length > 0 ||
      receipt.rateLimitedAssets.length > 0 ||
      receipt.providerErrors.length > 0 ||
      receipt.qualityDiscardedAssets.length > 0 ||
      receipt.deferredAssets.length > 0 ||
      receipt.budgetExhausted
    ) {
      receipt.status = 'COMPLETED_WITH_WARNINGS';
    }

    // APP-26H-R1-HV01/HV05 — observed transport counters (distinct from the
    // conservative reserved estimate above). Synthetic provider: all zero.
    const snap = endHttpBudget();
    if (snap) {
      receipt.httpDispatchAttempts = snap.dispatchAttempts;
      receipt.httpResponsesReceived = snap.responsesReceived;
      receipt.httpTimeouts = snap.timeouts;
      receipt.httpTransportFailures = snap.transportFailures;
      receipt.httpRetries = snap.retries;
      receipt.httpRateLimitedResponses = snap.rateLimitedResponses;
    }

    receipt.finishedAt = new Date().toISOString();
    return receipt;
  }

  /**
   * APP-26H-R1-HV01/HV04 — pending recovery queue DERIVED from canonical
   * state (current replay + persisted quotes). Durable across restart by
   * construction; performs zero provider calls and zero writes. Attempt
   * history is not persisted by the update use-case today (reported null).
   */
  async listPending(params: {
    portfolioId: string;
    userId: string;
  }): Promise<{ items: PendingMarketQuoteItem[]; totalOpen: number }> {
    const portfolio = await this.portfolioRepository.findById(params.portfolioId);
    if (!portfolio || portfolio.userId !== params.userId) {
      throw new NotFoundException({
        message: `Portfolio with id '${params.portfolioId}' not found`,
        code: 'PORTFOLIO.NOT_FOUND',
      });
    }
    const transactions = await this.transactionRepository.findByPortfolioId(params.portfolioId);
    const state = replayPortfolio({ portfolioId: params.portfolioId, transactions }).state;
    const assetIds = [...state.assets.keys()].map((id) => String(id));
    const metas = assetIds.length > 0 ? await this.assetRepository.findByIds(assetIds) : [];
    const metaById = new Map(metas.map((a) => [String(a.id), a]));
    const latest = assetIds.length > 0 ? await this.marketQuoteRepository.findLatestByAssets(assetIds) : new Map();
    const refCivil = LocalDate.fromParts(
      new Date().getUTCFullYear(),
      new Date().getUTCMonth() + 1,
      new Date().getUTCDate(),
    ).toString();
    const reasonByFreshness: Record<string, string> = {
      EFFECTIVE_DATE_UNVERIFIED: 'EFFECTIVE_DATE_UNVERIFIED',
      STALE: 'QUOTE_STALE',
      MISSING: 'NO_QUOTE',
      INVALID: 'QUOTE_INVALID',
      FUTURE_DATED: 'QUOTE_FUTURE_DATED',
    };
    const items: PendingMarketQuoteItem[] = [];
    for (const assetId of assetIds) {
      const meta = metaById.get(assetId);
      if (!meta) continue;
      const ccy = String(meta.currency);
      const q = latest.get(assetId) ?? null;
      const temporal = classifyQuoteTemporal(
        q ? { close: q.close, currency: q.currency, tradingDate: q.tradingDate.toString() } : null,
        refCivil,
        ccy,
      );
      if (temporal.freshness === 'FRESH') continue;
      const exch = String(meta.exchange ?? '').toUpperCase();
      const held = state.assets.get(assetId as never);
      items.push({
        assetId,
        ticker: meta.ticker,
        assetCurrency: ccy,
        exchange: exch,
        expectedProvider: exch === 'NYSE' || exch === 'NASDAQ' ? 'YAHOO' : 'BRAPI',
        quantityNow: held ? held.quantity.value : null,
        preservedQuote: q
          ? {
              close: q.close,
              currency: q.currency,
              tradingDate: q.tradingDate.toString(),
              provider: q.provider,
              capturedAt: q.lastFetchedAt instanceof Date ? q.lastFetchedAt.toISOString() : String(q.lastFetchedAt),
            }
          : null,
        freshness: temporal.freshness,
        temporalState: temporal.temporalState,
        reasonCode: reasonByFreshness[temporal.freshness] ?? temporal.freshness,
        lastAttemptAt: null,
        attemptCount: null,
        nextAction: 'RETRY_WITH_NEW_OPERATIONAL_AUTHORIZATION',
      });
    }
    items.sort((a, b) => a.ticker.localeCompare(b.ticker));
    return { items, totalOpen: assetIds.length };
  }
}
