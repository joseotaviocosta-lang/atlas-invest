import { apiClient } from '../../lib/api';
import type { ScreenerState } from './screener-model';

/**
 * APP-24B — watchlist (pre-existing API) and Radar signal history.
 */

export interface WatchlistItemDto {
  id: string;
  assetId: string;
  ticker: string;
  name: string;
  type: string;
  currency: string;
  exchange: string;
  addedAt: string;
  quote: {
    price: string;
    currency: string;
    tradingDate: string;
    provider: string;
    freshness: 'FRESH' | 'STALE';
  } | null;
  quoteFreshness: 'FRESH' | 'STALE' | 'UNVALUED';
}

export interface RadarHistoryPointDto {
  analyzedAt: string;
  score: number;
  confidence: string;
  scope?: string;
  marketScore?: number | null;
  rankPosition: number | null;
  modelVersion: string;
}

export interface RadarHistoryResponseDto {
  assetId: string;
  points: RadarHistoryPointDto[];
  current: {
    analyzedAt: string;
    score: number;
    confidence: string;
    scope?: string;
    marketScore?: number | null;
    rankPosition: number | null;
  } | null;
  previous: {
    analyzedAt: string;
    score: number;
    confidence: string;
    scope?: string;
    marketScore?: number | null;
    rankPosition: number | null;
  } | null;
  deltaPoints: number | null;
  direction: 'UP' | 'DOWN' | 'FLAT' | null;
  sufficientHistory: boolean;
  modelVersion: string | null;
}

export interface MarketCatalogSummaryDto {
  cataloged: number;
  withQuote: number;
  eligibleForRadar: number;
  byAssetType: Record<string, number>;
  sectorCoveragePercent: number;
  sectorsTotal: number;
  sectorsWithPeers: number;
  pending: number;
  retryable: number;
  neverAttempted: number;
  terminal: number;
  lastRun: {
    id: string;
    source: string;
    mode: string;
    requestedLimit: number;
    discovered: number;
    requested: number;
    insertedAssets: number;
    updatedAssets: number;
    quotesWritten: number;
    skipped: number;
    failed: number;
    providerCalls: number;
    durationMs: number;
    startedAt: string;
    completedAt: string;
  } | null;
}

export interface MarketInstrumentDto {
  assetId: string;
  ticker: string;
  name: string;
  exchange: string;
  assetType: string;
  currency: string;
  sector: string | null;
  subsector: string | null;
  status: string;
  coverageState: string;
  historyDays: number;
  lastQuoteDate: string | null;
  source: string;
  sourceVersion: string;
  latestQuote: { close: string; date: string; provider: string } | null;
}

export interface IngestionResultDto {
  mode: 'DRY_RUN' | 'LIVE';
  discovered: number;
  requested: number;
  insertedAssets: number;
  updatedAssets: number;
  quotesWritten: number;
  skipped: number;
  failed: number;
  providerCalls: number;
  durationMs: number;
  outcomes: Array<{
    symbol: string;
    status: string;
    reason: string | null;
    coverage: string | null;
  }>;
  failureReasons: Record<string, number>;
  batchMode: 'BATCH' | 'SINGLE';
  providerError: string | null;
  attempted: number;
  skippedFresh: number;
  skippedTerminal: number;
  skippedCooldown: number;
  budgetSkipped: number;
  retryableFailures: number;
  terminalFailures: number;
  capability: 'BATCH_SUPPORTED' | 'SINGLE_ONLY' | 'UNKNOWN';
  newCataloged: number;
  newQuoted: number;
  newEligible: number;
  sectorCoverageImproved: number;
  sectorsNowWithPeers: number;
  sectorsTotal: number;
  callsUsed: number;
  callsRemaining: number;
  providerMode: 'BATCH' | 'SINGLE';
  retryableRemaining: number;
  terminalRemaining: number;
}
export interface SavedRadarViewDto {
  id: string;
  name: string;
  schemaVersion: number;
  state: ScreenerState;
  createdAt: string;
  updatedAt: string;
}

export const assetsApi = {
  async listWatchlist(): Promise<{ data: WatchlistItemDto[] }> {
    return apiClient.get<{ data: WatchlistItemDto[] }>('/api/v1/watchlist');
  },

  async addWatchlist(assetId: string): Promise<{ data: WatchlistItemDto }> {
    return apiClient.post<{ data: WatchlistItemDto }>('/api/v1/watchlist', { assetId });
  },

  async removeWatchlist(assetId: string): Promise<{ data: { removed: boolean } }> {
    return apiClient.delete<{ data: { removed: boolean } }>(
      `/api/v1/watchlist/${encodeURIComponent(assetId)}`,
    );
  },

  async getMarketSummary(): Promise<{ data: MarketCatalogSummaryDto }> {
    return apiClient.get<{ data: MarketCatalogSummaryDto }>('/api/v1/market-instruments/summary');
  },

  async listMarketInstruments(q?: string, limit = 50): Promise<{ data: MarketInstrumentDto[] }> {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    params.set('limit', String(limit));
    return apiClient.get<{ data: MarketInstrumentDto[] }>(
      `/api/v1/market-instruments?${params.toString()}`,
    );
  },

  async getMarketInstrument(assetId: string): Promise<{ data: MarketInstrumentDto | null }> {
    return apiClient.get<{ data: MarketInstrumentDto | null }>(
      `/api/v1/market-instruments/${encodeURIComponent(assetId)}`,
    );
  },

  async refreshMarketUniverse(body: {
    limit?: number;
    dryRun?: boolean;
  }): Promise<{ data: IngestionResultDto }> {
    return apiClient.post<{ data: IngestionResultDto }>('/api/v1/market-ingestion/refresh', body);
  },

  async getRadarHistory(
    portfolioId: string,
    assetId: string,
    limit = 60,
  ): Promise<{ data: RadarHistoryResponseDto }> {
    return apiClient.get<{ data: RadarHistoryResponseDto }>(
      `/api/v1/portfolios/${encodeURIComponent(portfolioId)}/opportunity-radar/history?assetId=${encodeURIComponent(
        assetId,
      )}&limit=${limit}`,
    );
  },

  async listSavedViews(): Promise<{ data: SavedRadarViewDto[] }> {
    return apiClient.get<{ data: SavedRadarViewDto[] }>('/api/v1/radar/views');
  },

  async createSavedView(input: {
    name: string;
    state: ScreenerState;
  }): Promise<{ data: SavedRadarViewDto }> {
    return apiClient.post<{ data: SavedRadarViewDto }>('/api/v1/radar/views', input);
  },

  async updateSavedView(
    id: string,
    input: { name?: string; state?: ScreenerState },
  ): Promise<{ data: SavedRadarViewDto }> {
    return apiClient.put<{ data: SavedRadarViewDto }>(
      `/api/v1/radar/views/${encodeURIComponent(id)}`,
      input,
    );
  },

  async deleteSavedView(id: string): Promise<{ data: { deleted: boolean } }> {
    return apiClient.delete<{ data: { deleted: boolean } }>(
      `/api/v1/radar/views/${encodeURIComponent(id)}`,
    );
  },
};
