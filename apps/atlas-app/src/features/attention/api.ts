import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../lib/api';

/** APP-24D — attention signals client (read + interaction state). */

export type ScoreSensitivity = 'CONSERVATIVE' | 'STANDARD' | 'SENSITIVE';
export interface AttentionPreferencesDto {
  scoreChangeEnabled: boolean;
  highlightEnabled: boolean;
  importantNewsEnabled: boolean;
  externalDiscoveryEnabled: boolean;
  watchlistPriorityEnabled: boolean;
  scoreSensitivity: ScoreSensitivity;
  mutedAssetIds: string[];
}

export interface AttentionSignalDto {
  id: string;
  assetId: string | null;
  portfolioId: string | null;
  type: string;
  severity: 'INFO' | 'ATTENTION' | 'HIGH_ATTENTION';
  title: string;
  summary: string;
  occurredAt: string;
  seenAt: string | null;
  dismissedAt: string | null;
}

export const attentionApi = {
  async list(params: { unread?: boolean; limit?: number } = {}) {
    const qs = new URLSearchParams();
    if (params.unread) qs.set('unread', 'true');
    if (params.limit) qs.set('limit', String(params.limit));
    return apiClient.get<{ data: AttentionSignalDto[] }>(
      `/api/v1/attention-signals${qs.toString() ? `?${qs.toString()}` : ''}`,
    );
  },
  async count() {
    return apiClient.get<{ data: { unread: number } }>('/api/v1/attention-signals/count');
  },
  async markSeen(id: string) {
    return apiClient.post<{ data: { id: string; seen: boolean } }>(
      `/api/v1/attention-signals/${encodeURIComponent(id)}/seen`,
      {},
    );
  },
  async getPreferences() {
    return apiClient.get<{ data: AttentionPreferencesDto }>('/api/v1/attention-signals/preferences');
  },
  async updatePreferences(body: Omit<AttentionPreferencesDto, 'mutedAssetIds'>) {
    return apiClient.put<{ data: AttentionPreferencesDto }>('/api/v1/attention-signals/preferences', body);
  },
  async mute(assetId: string) {
    return apiClient.post<{ data: { assetId: string; muted: boolean } }>(
      `/api/v1/attention-signals/preferences/mute/${encodeURIComponent(assetId)}`,
      {},
    );
  },
  async unmute(assetId: string) {
    return apiClient.delete<{ data: { assetId: string; muted: boolean } }>(
      `/api/v1/attention-signals/preferences/mute/${encodeURIComponent(assetId)}`,
    );
  },
  async dismiss(id: string) {
    return apiClient.post<{ data: { id: string; dismissed: boolean } }>(
      `/api/v1/attention-signals/${encodeURIComponent(id)}/dismiss`,
      {},
    );
  },
};

export function useAttentionSignals(params: { unread?: boolean; limit?: number } = {}) {
  return useQuery({
    queryKey: ['attention-signals', params.unread ?? false, params.limit ?? 20],
    queryFn: () => attentionApi.list(params),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useAttentionCount() {
  return useQuery({
    queryKey: ['attention-signals-count'],
    queryFn: () => attentionApi.count(),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
}

function useAttentionInvalidation() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['attention-signals'] });
    void queryClient.invalidateQueries({ queryKey: ['attention-signals-count'] });
  };
}

export function useMarkAttentionSeen() {
  const invalidate = useAttentionInvalidation();
  return useMutation({ mutationFn: (id: string) => attentionApi.markSeen(id), onSuccess: invalidate });
}

export function useDismissAttention() {
  const invalidate = useAttentionInvalidation();
  return useMutation({ mutationFn: (id: string) => attentionApi.dismiss(id), onSuccess: invalidate });
}

export function useAttentionPreferences() {
  return useQuery({
    queryKey: ['attention-preferences'],
    queryFn: () => attentionApi.getPreferences(),
    staleTime: 30 * 1000,
  });
}

export function useUpdateAttentionPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Omit<AttentionPreferencesDto, 'mutedAssetIds'>) => attentionApi.updatePreferences(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['attention-preferences'] });
    },
  });
}

export function useMuteAttentionAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { assetId: string; muted: boolean }) =>
      input.muted ? attentionApi.unmute(input.assetId) : attentionApi.mute(input.assetId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['attention-preferences'] });
      void queryClient.invalidateQueries({ queryKey: ['attention-signals'] });
      void queryClient.invalidateQueries({ queryKey: ['attention-signals-count'] });
    },
  });
}
