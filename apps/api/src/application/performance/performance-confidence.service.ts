import { Inject, Injectable } from '@nestjs/common';
import { IAssetRepository } from '@atlas/database';
import { Currency, LocalDate, Quantity, Transaction } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import { HistoricalMarketDataProvider, MarketDataAssetRef } from '@atlas/market-data';
import { ASSET_REPOSITORY } from '../../database/tokens';
import { HISTORICAL_MARKET_DATA_PROVIDER } from '../../market-data/tokens';
import {
  PerformanceAnomalyInput,
  PerformanceConfidenceResult,
  PerformanceOpeningPositionInput,
  PerformanceTransferInput,
  PerformanceValuationCoverageInput,
  derivePerformanceConfidence,
} from './performance-confidence';

/** Conservative thresholds — documented in the APP-23D-R3 report. */
export const PERFORMANCE_ANOMALY_HIGH_RATIO = '2';
export const PERFORMANCE_ANOMALY_LOW_RATIO = '0.5';
export const PERFORMANCE_ANOMALY_MILD_RATIO = '1.5';
export const PERFORMANCE_ANOMALY_MILD_INVERSE_RATIO = '0.666666666666666667';

/** Ephemeral, process-local reuse of a read-only derivation (never persisted). */
const ANOMALY_CACHE_TTL_MS = 60_000;
const ANOMALY_CACHE_MAX_ENTRIES = 32;

@Injectable()
export class PerformanceConfidenceService {
  private readonly anomalyCache = new Map<
    string,
    { expiresAt: number; promise: Promise<PerformanceAnomalyInput[]> }
  >();
  constructor(
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepository: IAssetRepository,
    @Inject(HISTORICAL_MARKET_DATA_PROVIDER)
    private readonly historicalProvider: HistoricalMarketDataProvider,
  ) {}

  async derive(input: {
    portfolioId: string;
    transactions: Transaction[];
    start: LocalDate;
    end: LocalDate;
    currency: Currency;
    isInception: boolean;
    coverage: PerformanceValuationCoverageInput;
    twrValue: string | null;
    /**
     * APP-23D-R3B-R3 — persisted owner-declared cost reconstructions. Synthetic
     * replay-only rows are excluded from gap counting, and a transfer whose
     * historical cost was explicitly applied no longer raises the
     * TRANSFER_IN_COST_INCOMPLETE gap. Documentary gaps are unaffected.
     */
    reconstruction?: {
      syntheticTransactionIds: ReadonlySet<string>;
      resolvedTransferTransactionIds?: ReadonlySet<string>;
    };
  }): Promise<PerformanceConfidenceResult> {
    const { portfolioId, start, end, currency, coverage } = input;
    const synthetic = input.reconstruction?.syntheticTransactionIds;
    const resolvedTransfers = input.reconstruction?.resolvedTransferTransactionIds;
    const transactions = input.transactions.filter(
      (tx) => !synthetic?.has(String(tx.id)),
    );

    const inPeriod = (tx: Transaction): boolean =>
      tx.tradeDate.compare(start) >= 0 && tx.tradeDate.compare(end) <= 0;

    const externalFlowCount = transactions.filter(
      (tx) =>
        tx.currency === currency &&
        (tx.type === 'DEPOSIT' || tx.type === 'WITHDRAWAL') &&
        inPeriod(tx),
    ).length;

    const capitalMovementCount = transactions.filter(
      (tx) =>
        tx.currency === currency &&
        (tx.type === 'BUY' ||
          tx.type === 'SELL' ||
          tx.type === 'TRANSFER_IN' ||
          tx.type === 'TRANSFER_OUT') &&
        inPeriod(tx),
    ).length;

    const openingPositions = await this.buildOpeningPositions({
      portfolioId,
      transactions: input.transactions,
      start,
      currency,
    });

    const transfers = await this.buildTransfers({
      transactions,
      end,
      currency,
      ...(resolvedTransfers ? { resolvedTransferTransactionIds: resolvedTransfers } : {}),
    });

    const anomalies = await this.detectAnomalies({
      portfolioId,
      transactions,
      end,
      currency,
    });

    const openingCapitalUnknown = input.isInception && externalFlowCount === 0;

    return derivePerformanceConfidence({
      startDate: start.toString(),
      endDate: end.toString(),
      isInception: input.isInception,
      twrAvailable: input.twrValue !== null,
      externalFlowCount,
      capitalMovementCount,
      openingCapitalUnknown,
      transfers,
      openingPositions,
      coverage,
      anomalies,
    });
  }

  private async buildOpeningPositions(params: {
    portfolioId: string;
    transactions: Transaction[];
    start: LocalDate;
    currency: Currency;
  }): Promise<PerformanceOpeningPositionInput[]> {
    const openingTransactions = params.transactions.filter(
      (tx) => tx.tradeDate.compare(params.start) <= 0,
    );
    const out: PerformanceOpeningPositionInput[] = [];
    try {
      const result = replayPortfolio({
        portfolioId: params.portfolioId,
        transactions: openingTransactions,
        asOfDate: params.start,
      });
      for (const position of result.state.assets.values()) {
        if (position.currency !== params.currency) continue;
        const asset = await this.assetRepository.findById(String(position.assetId));
        if (!asset) continue;
        const ref: MarketDataAssetRef = {
          assetId: String(position.assetId) as never,
          ticker: asset.ticker,
          exchange: asset.exchange,
          currency: asset.currency as never,
          assetType: asset.type as never,
        };
        let quoteStatus: 'EXACT' | 'PREVIOUS_TRADING_DAY' | 'UNAVAILABLE' = 'UNAVAILABLE';
        try {
          const price = await this.historicalProvider.getDailyPrice(ref, params.start);
          quoteStatus = price.status;
        } catch {
          quoteStatus = 'UNAVAILABLE';
        }
        out.push({
          assetId: String(position.assetId),
          ticker: asset.ticker,
          costBasisStatus: position.costBasisStatus,
          quoteStatus,
        });
      }
    } catch {
      // A replay failure is reflected by the caller's coverage/availability.
    }
    return out;
  }

  private async buildTransfers(params: {
    transactions: Transaction[];
    end: LocalDate;
    currency: Currency;
    resolvedTransferTransactionIds?: ReadonlySet<string>;
  }): Promise<PerformanceTransferInput[]> {
    const transfers: PerformanceTransferInput[] = [];
    for (const tx of params.transactions) {
      if (tx.currency !== params.currency) continue;
      if (tx.type !== 'TRANSFER_IN') continue;
      if (tx.tradeDate.compare(params.end) > 0) continue;
      if (params.resolvedTransferTransactionIds?.has(String(tx.id))) continue;
      const asset = await this.assetRepository.findById(String(tx.assetId));
      transfers.push({
        date: tx.tradeDate.toString(),
        assetId: String(tx.assetId),
        ticker: asset?.ticker ?? null,
      });
    }
    return transfers;
  }

  /**
   * Generic corporate-action / quote-continuity detector.
   *
   * For each BRL BUY/SELL up to the period end, compares the transaction unit
   * price with the persisted raw close on (or immediately before) the trade
   * date. Absolute ratios outside the conservative bands below indicate a
   * price-basis discontinuity. This NEVER infers or applies a corporate action;
   * it only emits a confidence gap.
   */
  private async detectAnomalies(params: {
    portfolioId: string;
    transactions: Transaction[];
    end: LocalDate;
    currency: Currency;
  }): Promise<PerformanceAnomalyInput[]> {
    const cacheKey = `${params.portfolioId}|${params.end.toString()}|${params.currency}`;
    const now = Date.now();
    const cached = this.anomalyCache.get(cacheKey);
    if (cached && cached.expiresAt > now) return cached.promise;

    // Single-flight: concurrent period derivations share one scan instead of
    // each starting an independent (expensive) history walk.
    const promise = this.scanAnomalies({
      transactions: params.transactions,
      end: params.end,
      currency: params.currency,
    }).catch((error) => {
      this.anomalyCache.delete(cacheKey);
      throw error;
    });
    this.anomalyCache.set(cacheKey, {
      expiresAt: now + ANOMALY_CACHE_TTL_MS,
      promise,
    });
    if (this.anomalyCache.size > ANOMALY_CACHE_MAX_ENTRIES) {
      const oldest = this.anomalyCache.keys().next().value;
      if (oldest) this.anomalyCache.delete(oldest);
    }
    return promise;
  }

  private async scanAnomalies(params: {
    transactions: Transaction[];
    end: LocalDate;
    currency: Currency;
  }): Promise<PerformanceAnomalyInput[]> {
    const byAsset = new Map<
      string,
      Array<{ date: LocalDate; unitPrice: Quantity }>
    >();

    for (const tx of params.transactions) {
      if (tx.currency !== params.currency) continue;
      if (tx.type !== 'BUY' && tx.type !== 'SELL') continue;
      if (tx.tradeDate.compare(params.end) > 0) continue;
      const key = String(tx.assetId);
      const list = byAsset.get(key) ?? [];
      list.push({ date: tx.tradeDate, unitPrice: Quantity.from(tx.unitPrice.amount) });
      byAsset.set(key, list);
    }

    const anomalies: PerformanceAnomalyInput[] = [];
    for (const [assetId, trades] of byAsset) {
      const asset = await this.assetRepository.findById(assetId);
      if (!asset) continue;
      trades.sort((a, b) => a.date.compare(b.date));
      const ref: MarketDataAssetRef = {
        assetId: assetId as never,
        ticker: asset.ticker,
        exchange: asset.exchange,
        currency: asset.currency as never,
        assetType: asset.type as never,
      };

      for (const trade of trades) {
        if (trade.unitPrice.isZero()) continue;
        // getDailyPrice already applies the production exact -> <=7-day
        // previous-trading-day resolution and never returns a future quote.
        let quote;
        try {
          quote = await this.historicalProvider.getDailyPrice(ref, trade.date);
        } catch {
          continue;
        }
        if (quote.status === 'UNAVAILABLE') continue;
        const ratio = Quantity.from(quote.close.amount).divide(trade.unitPrice);
        const high = ratio.compare(Quantity.from(PERFORMANCE_ANOMALY_HIGH_RATIO)) >= 0;
        const low = ratio.compare(Quantity.from(PERFORMANCE_ANOMALY_LOW_RATIO)) <= 0;
        const mildHigh = ratio.compare(Quantity.from(PERFORMANCE_ANOMALY_MILD_RATIO)) >= 0;
        const mildLow =
          ratio.compare(Quantity.from(PERFORMANCE_ANOMALY_MILD_INVERSE_RATIO)) <= 0;
        if (!high && !low && !mildHigh && !mildLow) continue;
        anomalies.push({
          assetId,
          ticker: asset.ticker,
          date: trade.date.toString(),
          kind: high || low ? 'CORPORATE_ACTION_GAP' : 'QUOTE_DISCONTINUITY',
          detail: `quote/transaction-price ratio ${ratio.value}`,
        });
      }
    }

    return anomalies;
  }
}
