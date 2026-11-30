import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  EquityOpportunityScorer,
  assessOpportunityConfidence,
  calculateMarketScore,
  type OpportunityAssetInput,
  type OpportunityScoreComponents,
} from '@atlas/market-data';
import {
  IMarketInstrumentRepository,
  IMarketQuoteRepository,
  IPortfolioRepository,
  IRadarSnapshotRepository,
} from '@atlas/database';
import { LocalDate } from '@atlas/domain';
import {
  MARKET_INSTRUMENT_REPOSITORY,
  MARKET_QUOTE_REPOSITORY,
  PORTFOLIO_REPOSITORY,
  RADAR_SNAPSHOT_REPOSITORY,
} from '../../../database/tokens';
import { GetPortfolioValuationUseCase } from '../../valuation/get-portfolio-valuation.use-case';
import { AttentionSignalService } from '../../attention/attention-signal.service';

/**
 * APP-24B-R1 — external Radar items.
 *
 * Reads only eligible catalog instruments and their persisted quotes. The
 * scorer receives portfolioWeight=0/quantity=0 and the item is ranked by
 * marketScore (portfolioFit is explicitly unavailable), so no holding context
 * leaks into an external asset.
 *
 * Percentages are analytics inputs consumed by the engine (which operates on
 * numbers); monetary values remain canonical decimal strings.
 */

export interface ExternalRadarItem {
  assetId: string;
  ticker: string;
  name: string;
  assetType: 'STOCK';
  currentPrice: string;
  dailyChangePercent: number | null;
  portfolioWeight: 0;
  portfolioQuantity: '0';
  marketValue: '0';
  score: number;
  marketScore: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT_DATA';
  components: OpportunityScoreComponents;
  positives: string[];
  risks: string[];
  news: [];
  dataFreshness: 'FRESH' | 'STALE' | 'UNKNOWN';
  dataProvenance: {
    sources: string[];
    coveragePercent: number;
    knownDimensionsCount: number;
    totalDimensionsCount: number;
    hasDividendCalendar: boolean;
  };
  updatedAt: string;
  portfolioFit: null;
  source: 'EXTERNAL';
  sector: string | null;
  subsector: string | null;
  coverageState: string;
  quoteDate: string | null;
}

export interface ExternalRadarResult {
  items: ExternalRadarItem[];
  /** APP-24B-R3 — every scored eligible external asset, not just the top 10. */
  universe: ExternalRadarItem[];
  eligibleCount: number;
  analyzedCount: number;
  skippedCount: number;
  coverageLimited: boolean;
}

function daysAgoIso(now: Date, days: number): string {
  const date = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

function changePercent(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return Math.round((current / previous - 1) * 10000) / 100;
}

@Injectable()
export class GetExternalRadarUseCase {
  constructor(
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(MARKET_INSTRUMENT_REPOSITORY)
    private readonly instrumentRepository: IMarketInstrumentRepository,
    @Inject(MARKET_QUOTE_REPOSITORY)
    private readonly quoteRepository: IMarketQuoteRepository,
    @Inject(GetPortfolioValuationUseCase)
    private readonly valuationUseCase: GetPortfolioValuationUseCase,
    @Inject(RADAR_SNAPSHOT_REPOSITORY)
    private readonly snapshotRepository: IRadarSnapshotRepository,
    @Inject(AttentionSignalService)
    private readonly attentionSignals: AttentionSignalService,
  ) {}

  async execute(params: {
    portfolioId: string;
    userId: string;
    now?: Date;
    persistSnapshot?: boolean;
  }): Promise<ExternalRadarResult> {
    const now = params.now ?? new Date();
    const portfolio = await this.portfolioRepository.findById(params.portfolioId);
    if (!portfolio || portfolio.userId !== params.userId) {
      throw new NotFoundException({
        message: `Portfolio with id '${params.portfolioId}' not found`,
        code: 'PORTFOLIO.NOT_FOUND',
      });
    }

    const valuation = await this.valuationUseCase.execute({
      portfolioId: params.portfolioId,
      userId: params.userId,
    });
    const held = new Set(valuation.positions.map((position) => position.assetId));

    // APP-24C-R2 — the coverage window is bounded at 200 catalog instruments,
    // matching the read API cap. The external ranking itself remains the
    // bounded top-10 sample below (never an unlimited screener).
    const catalog = await this.instrumentRepository.list({ limit: 200 });
    const eligible = catalog.filter(
      (instrument) =>
        instrument.coverageState === 'SUFFICIENT_FOR_RADAR' &&
        instrument.status === 'ACTIVE' &&
        instrument.assetType === 'STOCK' &&
        !held.has(instrument.assetId),
    );

    const today = LocalDate.from(`${now.toISOString().slice(0, 10)}`);
    const from = LocalDate.from(daysAgoIso(now, 400));
    // APP-24B-R3: one batched range read for the whole eligible universe.
    const rangesByAsset = await this.quoteRepository.findRangesByAssets(
      eligible.map((instrument) => instrument.assetId),
      from,
      today,
    );

    const items: ExternalRadarItem[] = [];
    let skipped = 0;

    for (const instrument of eligible) {
      const rows = rangesByAsset.get(instrument.assetId) ?? [];
      if (rows.length < 2) {
        skipped += 1;
        continue;
      }
      const closes = rows.map((row) => Number.parseFloat(row.close));
      const current = closes[closes.length - 1]!;
      if (!Number.isFinite(current) || current <= 0) {
        skipped += 1;
        continue;
      }
      const lastRow = rows[rows.length - 1]!;
      const lastDate = lastRow.tradingDate.toString();
      const dayDiff = (now.getTime() - Date.parse(`${lastDate}T00:00:00.000Z`)) / 86_400_000;
      const quoteFreshness: 'FRESH' | 'STALE' = dayDiff <= 5 ? 'FRESH' : 'STALE';

      const change = (lookback: number): number | null =>
        closes.length > lookback
          ? changePercent(current, closes[closes.length - 1 - lookback]!)
          : null;
      const window = closes.slice(-252);
      const high = Math.max(...window);
      const low = Math.min(...window);

      const input: OpportunityAssetInput = {
        assetId: instrument.assetId,
        ticker: instrument.ticker,
        name: instrument.name,
        assetType: 'STOCK',
        currency: instrument.currency,
        quantity: '0',
        marketValue: '0',
        portfolioWeight: 0,
        classWeight: 0,
        currentPrice: current.toFixed(6),
        dailyChangePercent: change(1),
        quoteFreshness,
        quoteAsOf: lastDate,
        change5dPercent: change(5),
        change21dPercent: change(21),
        change63dPercent: change(63),
        drawdownFromHighPercent: changePercent(current, high),
        fiftyTwoWeekHigh: high,
        fiftyTwoWeekLow: low,
        priceEarnings: null,
        priceToBook: null,
        dividendYield: null,
        returnOnEquity: null,
        debtToEquity: null,
        fiiPriceToBook: null,
        fiiDividendYield: null,
        fiiSegment: null,
        fiiLiquidity: null,
        recentNews: [],
        portfolioNewsEvents: undefined,
      } as OpportunityAssetInput;

      const scored = EquityOpportunityScorer.score(input, now);
      const marketScore = calculateMarketScore(scored.components);
      if (marketScore == null) {
        skipped += 1;
        continue;
      }
      const { confidence, provenance } = assessOpportunityConfidence(input, now);

      items.push({
        assetId: instrument.assetId,
        ticker: instrument.ticker,
        name: instrument.name,
        assetType: 'STOCK',
        currentPrice: current.toFixed(6),
        dailyChangePercent: change(1),
        portfolioWeight: 0,
        portfolioQuantity: '0',
        marketValue: '0',
        score: marketScore,
        marketScore,
        confidence,
        components: scored.components,
        positives: [],
        risks: [],
        news: [],
        dataFreshness: quoteFreshness,
        dataProvenance: {
          sources: [instrument.source],
          coveragePercent: provenance.coveragePercent,
          knownDimensionsCount: provenance.knownDimensionsCount,
          totalDimensionsCount: provenance.totalDimensionsCount,
          hasDividendCalendar: false,
        },
        updatedAt: now.toISOString(),
        portfolioFit: null,
        source: 'EXTERNAL',
        sector: instrument.sector,
        subsector: instrument.subsector,
        coverageState: instrument.coverageState,
        quoteDate: lastDate,
      });
    }

    items.sort((a, b) => b.marketScore - a.marketScore || a.ticker.localeCompare(b.ticker));
    const universe = [...items];
    const topItems = universe.slice(0, 10);

    if (params.persistSnapshot && topItems.length > 0) {
      const analyzedAt = new Date(now);
      analyzedAt.setUTCSeconds(0, 0);
      try {
        const previous = await this.snapshotRepository.listRecentByAssets(
          params.portfolioId,
          topItems.map((item) => item.assetId),
          analyzedAt,
        );
        const scoreThreshold = await this.attentionSignals.sensitivityThreshold(params.userId);
        const signals = this.attentionSignals.buildInputs({
          userId: params.userId,
          portfolioId: params.portfolioId,
          analyzedAt,
          modelVersion: 'external-market-v1',
          items: topItems as never,
          previousByAsset: previous,
          scope: 'EXTERNAL',
          scoreThreshold,
        });
        await this.attentionSignals.persist(signals);
        await this.snapshotRepository.appendMany(
          topItems.map((item, index) => ({
            portfolioId: params.portfolioId,
            assetId: item.assetId,
            analyzedAt,
            score: item.marketScore.toFixed(2),
            confidence: item.confidence,
            scope: 'EXTERNAL',
            marketScore: item.marketScore.toFixed(2),
            rankPosition: index + 1,
            modelVersion: 'external-market-v1',
            factors: item.components as unknown as Record<string, unknown>,
          })),
        );
      } catch {
        // fail-open: snapshots never break the analysis
      }
    }

    return {
      items: topItems,
      universe,
      eligibleCount: eligible.length,
      analyzedCount: universe.length,
      skippedCount: skipped,
      coverageLimited: eligible.length < 10,
    };
  }
}
