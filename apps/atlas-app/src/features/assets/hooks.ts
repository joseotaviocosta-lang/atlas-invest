import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { assetsApi, type RadarHistoryResponseDto, type WatchlistItemDto } from './api';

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
