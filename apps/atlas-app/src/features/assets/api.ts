import { apiClient } from '../../lib/api';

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
    rankPosition: number | null;
  } | null;
  previous: {
    analyzedAt: string;
    score: number;
    confidence: string;
    rankPosition: number | null;
  } | null;
  deltaPoints: number | null;
  direction: 'UP' | 'DOWN' | 'FLAT' | null;
  sufficientHistory: boolean;
  modelVersion: string | null;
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
};
