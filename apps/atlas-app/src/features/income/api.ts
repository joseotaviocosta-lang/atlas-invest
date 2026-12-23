import { apiClient } from '../../lib/api';
import { getRuntimeConfig } from '../../config/runtime';
import type {
  AnalyticsAssetDetailDto,
  AnalyticsCalendarDto,
  AnalyticsCompositionDto,
  AnalyticsRankingDto,
  AnalyticsSummaryDto,
  AnalyticsTimelineDto,
  AssistedCandidatesDto,
  IncomeHistoryDto,
  IncomeHistoryTotalsDto,
  IncomeMonthlyDto,
  IncomeSummaryDto,
  IncomeUpcomingDto,
} from './types';

export interface GoalBody {
  readonly goalType: string;
  readonly targetAmount: string;
  readonly currency: string;
  readonly referenceDate: string;
  readonly maxHorizonMonths: number;
  readonly sustainabilityRule: string;
  readonly consecutiveMonths?: number;
  readonly incomeMetric?: string;
}

export interface IncomeAnalyticsParams {
  readonly currency?: string;
  readonly preset?: string;
  readonly from?: string;
  readonly to?: string;
  readonly referenceDate?: string;
  readonly calendarYear?: number;
  readonly goalMonthlyNet?: string | null;
  readonly hypotheticalRatePercent?: string | null;
}

function analyticsQuery(p: IncomeAnalyticsParams): string {
  const qs = new URLSearchParams();
  qs.set('currency', p.currency ?? 'BRL');
  qs.set('preset', p.preset ?? 'currentYear');
  if (p.from) qs.set('from', p.from);
  if (p.to) qs.set('to', p.to);
  if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
  if (p.calendarYear) qs.set('calendarYear', String(p.calendarYear));
  if (p.goalMonthlyNet) qs.set('goalMonthlyNet', p.goalMonthlyNet);
  if (p.hypotheticalRatePercent) qs.set('hypotheticalRatePercent', p.hypotheticalRatePercent);
  return qs.toString();
}

/**
 * APP-26E — Desktop income API (canonical endpoints, zero client math).
 */
export interface IncomeHistoryFilters {
  readonly type?: string;
  readonly status?: string;
  readonly year?: number;
  readonly ticker?: string;
  readonly from?: string;
  readonly to?: string;
}

function historyQuery(filters?: IncomeHistoryFilters): URLSearchParams {
  const qs = new URLSearchParams();
  qs.set('currency', 'BRL');
  if (filters?.type) qs.set('type', filters.type);
  if (filters?.status) qs.set('status', filters.status);
  if (filters?.year) qs.set('year', String(filters.year));
  if (filters?.ticker) qs.set('ticker', filters.ticker);
  if (filters?.from) qs.set('from', filters.from);
  if (filters?.to) qs.set('to', filters.to);
  return qs;
}

export const incomeApi = {
  async getSummary(portfolioId: string): Promise<IncomeSummaryDto> {
    const res = await apiClient.get<{ data: IncomeSummaryDto }>(
      `/api/v1/portfolios/${portfolioId}/income/summary?currency=BRL`,
    );
    return res.data;
  },
  async getMonthly(portfolioId: string, year: number): Promise<IncomeMonthlyDto> {
    const res = await apiClient.get<{ data: IncomeMonthlyDto }>(
      `/api/v1/portfolios/${portfolioId}/income/monthly?year=${year}&currency=BRL`,
    );
    return res.data;
  },
  async getUpcoming(portfolioId: string): Promise<IncomeUpcomingDto> {
    const res = await apiClient.get<{ data: IncomeUpcomingDto }>(
      `/api/v1/portfolios/${portfolioId}/income/upcoming?currency=BRL`,
    );
    return res.data;
  },
  async getHistory(
    portfolioId: string,
    cursor?: string,
    filters?: IncomeHistoryFilters,
  ): Promise<IncomeHistoryDto> {
    const qs = historyQuery(filters);
    qs.set('limit', '50');
    if (cursor) qs.set('cursor', cursor);
    const res = await apiClient.get<{ data: IncomeHistoryDto['data']; meta: IncomeHistoryDto['meta'] }>(
      `/api/v1/portfolios/${portfolioId}/income/history?${qs.toString()}`,
    );
    return res;
  },
  async getHistoryTotals(
    portfolioId: string,
    filters?: IncomeHistoryFilters,
  ): Promise<IncomeHistoryTotalsDto> {
    const qs = historyQuery(filters);
    const res = await apiClient.get<{ data: IncomeHistoryTotalsDto }>(
      `/api/v1/portfolios/${portfolioId}/income/history/totals?${qs.toString()}`,
    );
    return res.data;
  },
  /** Downloads the filtered-history XLSX (all filtered rows, server-built). */
  async exportHistoryXlsx(portfolioId: string, filters?: IncomeHistoryFilters): Promise<void> {
    const qs = historyQuery(filters);
    const { apiUrl } = getRuntimeConfig();
    const res = await fetch(`${apiUrl}/api/v1/portfolios/${portfolioId}/income/history/export.xlsx?${qs.toString()}`, {
      headers: { 'x-atlas-client': 'desktop-local' },
    });
    if (!res.ok) throw new Error(`Falha ao exportar histórico (HTTP ${res.status}).`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'atlas-proventos-historico.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  async getAnalyticsSummary(portfolioId: string, p: IncomeAnalyticsParams): Promise<AnalyticsSummaryDto> {
    const res = await apiClient.get<{ data: AnalyticsSummaryDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/summary?${analyticsQuery(p)}`,
    );
    return res.data;
  },
  async getAnalyticsTimeline(portfolioId: string, p: IncomeAnalyticsParams): Promise<AnalyticsTimelineDto> {
    const res = await apiClient.get<{ data: AnalyticsTimelineDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/timeline?${analyticsQuery(p)}`,
    );
    return res.data;
  },
  async getAnalyticsRanking(portfolioId: string, p: IncomeAnalyticsParams): Promise<AnalyticsRankingDto> {
    const res = await apiClient.get<{ data: AnalyticsRankingDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/ranking?${analyticsQuery(p)}`,
    );
    return res.data;
  },
  async getAnalyticsComposition(portfolioId: string, p: IncomeAnalyticsParams): Promise<AnalyticsCompositionDto> {
    const res = await apiClient.get<{ data: AnalyticsCompositionDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/composition?${analyticsQuery(p)}`,
    );
    return res.data;
  },
  async getAnalyticsCalendar(portfolioId: string, p: IncomeAnalyticsParams): Promise<AnalyticsCalendarDto> {
    const qs = new URLSearchParams();
    qs.set('currency', p.currency ?? 'BRL');
    if (p.calendarYear) qs.set('calendarYear', String(p.calendarYear));
    if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
    const res = await apiClient.get<{ data: AnalyticsCalendarDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/calendar?${qs.toString()}`,
    );
    return res.data;
  },
  async getAnalyticsAssetDetail(portfolioId: string, assetId: string, p: IncomeAnalyticsParams): Promise<AnalyticsAssetDetailDto> {
    const res = await apiClient.get<{ data: AnalyticsAssetDetailDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/assets/${assetId}?${analyticsQuery(p)}`,
    );
    return res.data;
  },
  async exportAnalyticsXlsx(portfolioId: string, p: IncomeAnalyticsParams): Promise<void> {
    const { apiUrl } = getRuntimeConfig();
    const res = await fetch(
      `${apiUrl}/api/v1/portfolios/${portfolioId}/income/analytics/export.xlsx?${analyticsQuery(p)}`,
      { headers: { 'x-atlas-client': 'desktop-local' } },
    );
    if (!res.ok) throw new Error(`Falha ao exportar análises (HTTP ${res.status}).`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'atlas-proventos-analises.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  async getEconomicSummary(portfolioId: string, p: IncomeAnalyticsParams): Promise<import('./types').EconomicSummaryDto> {
    const qs = new URLSearchParams();
    qs.set('currency', p.currency ?? 'BRL');
    if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
    const res = await apiClient.get<{ data: import('./types').EconomicSummaryDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/economic-summary?${qs.toString()}`,
    );
    return res.data;
  },
  async getEconomicAssets(portfolioId: string, p: IncomeAnalyticsParams): Promise<import('./types').EconomicAssetsDto> {
    const qs = new URLSearchParams();
    qs.set('currency', p.currency ?? 'BRL');
    if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
    const res = await apiClient.get<{ data: import('./types').EconomicAssetsDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/economic-assets?${qs.toString()}`,
    );
    return res.data;
  },
  async getEconomicAssetDetail(portfolioId: string, assetId: string, p: IncomeAnalyticsParams): Promise<import('./types').EconomicAssetDetailDto> {
    const qs = new URLSearchParams();
    qs.set('currency', p.currency ?? 'BRL');
    if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
    const res = await apiClient.get<{ data: import('./types').EconomicAssetDetailDto }>(
      `/api/v1/portfolios/${portfolioId}/income/analytics/economic-assets/${assetId}?${qs.toString()}`,
    );
    return res.data;
  },
  async evaluateFinancialGoal(
    portfolioId: string,
    body: {
      goal: {
        goalType: string;
        targetAmount: string;
        currency: string;
        referenceDate: string;
        maxHorizonMonths: number;
        sustainabilityRule: string;
        consecutiveMonths?: number;
        incomeMetric?: string;
      };
      scenario?: string;
      reinvestmentRatePercent?: string;
      monthlyContribution?: string;
      strategy?: string;
      granularity?: string;
      pricePolicy?: string;
    },
  ): Promise<import('./types').FinancialGoalEvaluationDto> {
    const res = await apiClient.post<{ data: import('./types').FinancialGoalEvaluationDto }>(
      `/api/v1/portfolios/${portfolioId}/income/goals/evaluate`,
      body,
    );
    return res.data;
  },
  async compareFinancialGoals(
    portfolioId: string,
    body: {
      goal: import('./api').GoalBody;
      scenario?: string;
      pricePolicy?: string;
      granularity?: string;
      strategy?: string;
    },
  ): Promise<import('./types').FinancialGoalCompareDto> {
    const res = await apiClient.post<{ data: import('./types').FinancialGoalCompareDto }>(
      `/api/v1/portfolios/${portfolioId}/income/goals/compare`,
      body,
    );
    return res.data;
  },
  async getReinvestmentSimulation(
    portfolioId: string,
    p: IncomeAnalyticsParams & { horizonMonths?: number; scenario?: string; reinvestmentRatePercent?: string; monthlyContribution?: string; strategy?: string; granularity?: string; pricePolicy?: string },
  ): Promise<{ simulation: import('./types').ReinvestmentSimulationDto; projectionSummary: unknown }> {
    const qs = new URLSearchParams();
    qs.set('currency', p.currency ?? 'BRL');
    if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
    if (p.horizonMonths) qs.set('horizonMonths', String(p.horizonMonths));
    if (p.scenario) qs.set('scenario', p.scenario);
    if (p.reinvestmentRatePercent) qs.set('reinvestmentRatePercent', p.reinvestmentRatePercent);
    if (p.monthlyContribution) qs.set('monthlyContribution', p.monthlyContribution);
    if (p.strategy) qs.set('strategy', p.strategy);
    if (p.granularity) qs.set('granularity', p.granularity);
    if (p.pricePolicy) qs.set('pricePolicy', p.pricePolicy);
    const res = await apiClient.get<{ data: { simulation: import('./types').ReinvestmentSimulationDto; projectionSummary: unknown } }>(
      `/api/v1/portfolios/${portfolioId}/income/reinvestment/simulation?${qs.toString()}`,
    );
    return res.data;
  },
  async getReinvestmentComparison(
    portfolioId: string,
    p: IncomeAnalyticsParams & { horizonMonths?: number; scenario?: string; monthlyContribution?: string; strategy?: string; granularity?: string; pricePolicy?: string },
  ): Promise<import('./types').ReinvestmentComparisonDto> {
    const qs = new URLSearchParams();
    qs.set('currency', p.currency ?? 'BRL');
    if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
    if (p.horizonMonths) qs.set('horizonMonths', String(p.horizonMonths));
    if (p.scenario) qs.set('scenario', p.scenario);
    if (p.monthlyContribution) qs.set('monthlyContribution', p.monthlyContribution);
    if (p.strategy) qs.set('strategy', p.strategy);
    if (p.granularity) qs.set('granularity', p.granularity);
    if (p.pricePolicy) qs.set('pricePolicy', p.pricePolicy);
    const res = await apiClient.get<{ data: import('./types').ReinvestmentComparisonDto }>(
      `/api/v1/portfolios/${portfolioId}/income/reinvestment/comparison?${qs.toString()}`,
    );
    return res.data;
  },
  async getPassiveIncomeProjection(portfolioId: string, p: IncomeAnalyticsParams & { horizonMonths?: number }): Promise<import('./types').PassiveIncomeProjectionDto> {
    const qs = new URLSearchParams();
    qs.set('currency', p.currency ?? 'BRL');
    if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
    if (p.horizonMonths) qs.set('horizonMonths', String(p.horizonMonths));
    const res = await apiClient.get<{ data: import('./types').PassiveIncomeProjectionDto }>(
      `/api/v1/portfolios/${portfolioId}/income/projection?${qs.toString()}`,
    );
    return res.data;
  },
  async getIncomeCoverage(portfolioId: string, p: IncomeAnalyticsParams): Promise<import('./types').IncomeCoverageDto> {
    const qs = new URLSearchParams();
    qs.set('currency', p.currency ?? 'BRL');
    if (p.referenceDate) qs.set('referenceDate', p.referenceDate);
    const res = await apiClient.get<{ data: import('./types').IncomeCoverageDto }>(
      `/api/v1/portfolios/${portfolioId}/income/coverage?${qs.toString()}`,
    );
    return res.data;
  },
  async getTaxonomyQuality(portfolioId: string, referenceDate?: string): Promise<import('./types').TaxonomyQualityDto> {
    const qs = referenceDate ? `?referenceDate=${encodeURIComponent(referenceDate)}` : '';
    const res = await apiClient.get<{ data: import('./types').TaxonomyQualityDto }>(
      `/api/v1/portfolios/${portfolioId}/income/taxonomy/quality${qs}`,
    );
    return res.data;
  },
  async getPendingMarketQuotes(portfolioId: string): Promise<import('./types').PendingMarketQuotesDto> {
    const res = await apiClient.get<{ data: import('./types').PendingMarketQuotesDto }>(
      `/api/v1/portfolios/${portfolioId}/market-data/pending`,
    );
    return res.data;
  },
  async getCandidates(portfolioId: string): Promise<AssistedCandidatesDto> {
    const res = await apiClient.get<{ data: AssistedCandidatesDto }>(
      `/api/v1/portfolios/${portfolioId}/income-candidates`,
    );
    return res.data;
  },
  async approve(portfolioId: string, candidateId: string, snapshotFingerprint: string, idempotencyKey: string) {
    const res = await apiClient.post<{ data: { decisionId: string } }>(
      `/api/v1/portfolios/${portfolioId}/income-candidates/${candidateId}/approve`,
      { snapshotFingerprint, idempotencyKey },
    );
    return res.data;
  },
  async reject(portfolioId: string, candidateId: string, idempotencyKey: string) {
    const res = await apiClient.post<{ data: { decisionId: string } }>(
      `/api/v1/portfolios/${portfolioId}/income-candidates/${candidateId}/reject`,
      { idempotencyKey },
    );
    return res.data;
  },
  async apply(portfolioId: string, candidateId: string, approvalId: string, idempotencyKey: string) {
    const res = await apiClient.post<{ data: { outcome: string } }>(
      `/api/v1/portfolios/${portfolioId}/income-candidates/${candidateId}/apply`,
      { approvalId, idempotencyKey },
    );
    return res.data;
  },
};
