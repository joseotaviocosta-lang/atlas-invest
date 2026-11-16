import { apiClient } from '../../lib/api';
import type { MacroContextResponse, AssetFundamentalsDto } from './types';

export const marketApi = {
  async getMacroContext(): Promise<MacroContextResponse> {
    return apiClient.get<MacroContextResponse>('/api/v1/macro/context');
  },
  async refreshMacro(): Promise<{ data: unknown }> {
    return apiClient.post<{ data: unknown }>('/api/v1/macro/refresh');
  },
  async getAssetFundamentals(ticker: string): Promise<AssetFundamentalsDto> {
    const res = await apiClient.get<{ data: AssetFundamentalsDto }>(
      `/api/v1/market/assets/${encodeURIComponent(ticker)}/fundamentals`
    );
    return res.data;
  },
};
