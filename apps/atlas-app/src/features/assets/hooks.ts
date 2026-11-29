import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  assetsApi,
  type MarketCatalogSummaryDto,
  type MarketInstrumentDto,
  type RadarHistoryResponseDto,
  type WatchlistItemDto,
} from './api';

/** APP-24B — watchlist state and Radar signal history (read-only finances). */

export function useWatchlist() {
  return useQuery<{ data: WatchlistItemDto[] }>({
    queryKey: ['watchlist'],
    queryFn: () => assetsApi.listWatchlist(),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useToggleWatchlist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { assetId: string; watched: boolean }) => {
      if (input.watched) await assetsApi.removeWatchlist(input.assetId);
      else await assetsApi.addWatchlist(input.assetId);
      return input;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
  });
}

export function useRadarHistory(portfolioId: string | null, assetId: string | null) {
  return useQuery<{ data: RadarHistoryResponseDto }>({
    queryKey: ['radar-history', portfolioId, assetId],
    queryFn: () => {
      if (!portfolioId || !assetId) throw new Error('No radar history target');
      return assetsApi.getRadarHistory(portfolioId, assetId);
    },
    enabled: Boolean(portfolioId && assetId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function watchedAssetIds(items: readonly WatchlistItemDto[] | undefined): Set<string> {
  return new Set((items ?? []).map((item) => item.assetId));
}

export function useMarketCatalogSummary() {
  return useQuery<{ data: MarketCatalogSummaryDto }>({
    queryKey: ['market-catalog-summary'],
    queryFn: () => assetsApi.getMarketSummary(),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useMarketInstrument(assetId: string | null) {
  return useQuery<{ data: MarketInstrumentDto | null }>({
    queryKey: ['market-instrument', assetId],
    queryFn: () => {
      if (!assetId) throw new Error('No asset id');
      return assetsApi.getMarketInstrument(assetId);
    },
    enabled: Boolean(assetId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useRefreshMarketUniverse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { limit?: number; dryRun?: boolean }) =>
      assetsApi.refreshMarketUniverse(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['market-catalog-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['opportunity-radar'] });
    },
  });
}

export function useMarketInstruments(query?: string) {
  return useQuery<{ data: import('./api').MarketInstrumentDto[] }>({
    queryKey: ['market-instruments', query ?? 'all'],
    // APP-24C-R2: the catalog read cap is 200 and equals the discovery window,
    // so sector peers stay complete without client-side pagination.
    queryFn: () => assetsApi.listMarketInstruments(query, 200),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
