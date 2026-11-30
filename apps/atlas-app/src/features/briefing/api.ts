import { apiClient } from '../../lib/api';
import type { BriefingPreferencesDto } from './types';

/** APP-24E-R2 — Today presentation preferences API. */
export const briefingApi = {
  async getPreferences(): Promise<{ data: BriefingPreferencesDto }> {
    return apiClient.get<{ data: BriefingPreferencesDto }>('/api/v1/briefing/preferences');
  },

  async savePreferences(
    input: Omit<BriefingPreferencesDto, 'userId' | 'updatedAt'>,
  ): Promise<{ data: BriefingPreferencesDto }> {
    return apiClient.put<{ data: BriefingPreferencesDto }>('/api/v1/briefing/preferences', input);
  },
};
