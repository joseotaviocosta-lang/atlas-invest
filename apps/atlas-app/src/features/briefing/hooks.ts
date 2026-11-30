import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { briefingApi } from './api';
import { DEFAULT_BRIEFING_PREFERENCES, type BriefingPreferencesDto } from './types';

/** APP-24E-R2 — server-backed briefing preferences (settings only). */
export const BRIEFING_PREFERENCES_QUERY_KEY = ['briefing-preferences'] as const;

export function useBriefingPreferences() {
  return useQuery<{ data: BriefingPreferencesDto }>({
    queryKey: [...BRIEFING_PREFERENCES_QUERY_KEY],
    queryFn: () => briefingApi.getPreferences(),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
    placeholderData: { data: DEFAULT_BRIEFING_PREFERENCES },
  });
}

export function useSaveBriefingPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Omit<BriefingPreferencesDto, 'userId' | 'updatedAt'>) =>
      briefingApi.savePreferences(input),
    onSuccess: (response) => {
      queryClient.setQueryData([...BRIEFING_PREFERENCES_QUERY_KEY], response);
      void queryClient.invalidateQueries({ queryKey: [...BRIEFING_PREFERENCES_QUERY_KEY] });
    },
  });
}
