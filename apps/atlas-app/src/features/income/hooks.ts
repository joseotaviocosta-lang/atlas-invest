import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { incomeApi, type IncomeAnalyticsParams, type IncomeHistoryFilters } from './api';

function analyticsKey(p: IncomeAnalyticsParams, suffix: string) {
  return [
    'desktop-income-analytics',
    suffix,
    p.currency ?? 'BRL',
    p.preset ?? 'currentYear',
    p.from ?? '',
    p.to ?? '',
    p.calendarYear ?? '',
    p.goalMonthlyNet ?? '',
    p.hypotheticalRatePercent ?? '',
  ] as const;
}

export function useIncomeAnalyticsSummary(portfolioId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: [...analyticsKey(p, 'summary'), portfolioId],
    queryFn: () => incomeApi.getAnalyticsSummary(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}
export function useIncomeAnalyticsTimeline(portfolioId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: [...analyticsKey(p, 'timeline'), portfolioId],
    queryFn: () => incomeApi.getAnalyticsTimeline(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}
export function useIncomeAnalyticsRanking(portfolioId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: [...analyticsKey(p, 'ranking'), portfolioId],
    queryFn: () => incomeApi.getAnalyticsRanking(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}
export function useIncomeAnalyticsComposition(portfolioId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: [...analyticsKey(p, 'composition'), portfolioId],
    queryFn: () => incomeApi.getAnalyticsComposition(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}
export function useIncomeAnalyticsCalendar(portfolioId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: [...analyticsKey(p, 'calendar'), portfolioId, p.calendarYear ?? ''],
    queryFn: () => incomeApi.getAnalyticsCalendar(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}
export function useIncomeAnalyticsAssetDetail(portfolioId: string | null, assetId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: [...analyticsKey(p, 'asset'), portfolioId, assetId ?? ''],
    queryFn: () => incomeApi.getAnalyticsAssetDetail(portfolioId!, assetId!, p),
    enabled: Boolean(portfolioId && assetId),
  });
}

export function useIncomeSummary(portfolioId: string | null) {
  return useQuery({
    queryKey: ['desktop-income-summary', portfolioId],
    queryFn: () => incomeApi.getSummary(portfolioId!),
    enabled: Boolean(portfolioId),
  });
}

export function useIncomeMonthly(portfolioId: string | null, year: number) {
  return useQuery({
    queryKey: ['desktop-income-monthly', portfolioId, year],
    queryFn: () => incomeApi.getMonthly(portfolioId!, year),
    enabled: Boolean(portfolioId),
  });
}

export function useIncomeUpcoming(portfolioId: string | null) {
  return useQuery({
    queryKey: ['desktop-income-upcoming', portfolioId],
    queryFn: () => incomeApi.getUpcoming(portfolioId!),
    enabled: Boolean(portfolioId),
  });
}

export function useIncomeHistory(portfolioId: string | null, filters?: IncomeHistoryFilters) {
  return useInfiniteQuery({
    queryKey: [
      'desktop-income-history',
      portfolioId,
      filters?.type ?? 'ALL',
      filters?.status ?? 'ALL',
      filters?.year ?? 'ALL',
      filters?.ticker ?? '',
      filters?.from ?? '',
      filters?.to ?? '',
    ],
    queryFn: ({ pageParam }) => incomeApi.getHistory(portfolioId!, pageParam, filters),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.meta.hasMore ? (last.meta.nextCursor ?? undefined) : undefined),
    enabled: Boolean(portfolioId),
  });
}

export function useIncomeHistoryTotals(portfolioId: string | null, filters?: IncomeHistoryFilters) {
  return useQuery({
    queryKey: [
      'desktop-income-history-totals',
      portfolioId,
      filters?.type ?? 'ALL',
      filters?.status ?? 'ALL',
      filters?.year ?? 'ALL',
      filters?.ticker ?? '',
      filters?.from ?? '',
      filters?.to ?? '',
    ],
    queryFn: () => incomeApi.getHistoryTotals(portfolioId!, filters),
    enabled: Boolean(portfolioId),
  });
}

export function useEconomicAnalytics(portfolioId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: ['desktop-income-economic-summary', portfolioId, p.currency ?? 'BRL', p.referenceDate ?? ''],
    queryFn: () => incomeApi.getEconomicSummary(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}
export function useEconomicAssets(portfolioId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: ['desktop-income-economic-assets', portfolioId, p.currency ?? 'BRL', p.referenceDate ?? ''],
    queryFn: () => incomeApi.getEconomicAssets(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}
export function useEconomicAssetDetail(portfolioId: string | null, assetId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: ['desktop-income-economic-asset', portfolioId, assetId ?? '', p.currency ?? 'BRL'],
    queryFn: () => incomeApi.getEconomicAssetDetail(portfolioId!, assetId!, p),
    enabled: Boolean(portfolioId && assetId),
  });
}

export type ReinvestmentParams = IncomeAnalyticsParams & {
  horizonMonths?: number;
  scenario?: string;
  reinvestmentRatePercent?: string;
  monthlyContribution?: string;
  strategy?: string;
  granularity?: string;
  pricePolicy?: string;
};

export function useReinvestmentSimulation(portfolioId: string | null, p: ReinvestmentParams) {
  return useQuery({
    queryKey: ['desktop-income-reinvestment', portfolioId, p.currency ?? 'BRL', p.referenceDate ?? '', p.horizonMonths ?? 12, p.scenario ?? 'BASE', p.reinvestmentRatePercent ?? '0', p.monthlyContribution ?? '0', p.strategy ?? '', p.granularity ?? '', p.pricePolicy ?? ''],
    queryFn: () => incomeApi.getReinvestmentSimulation(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}

export function useReinvestmentComparison(portfolioId: string | null, p: ReinvestmentParams) {
  return useQuery({
    queryKey: ['desktop-income-reinvestment-comparison', portfolioId, p.currency ?? 'BRL', p.referenceDate ?? '', p.horizonMonths ?? 12, p.scenario ?? 'BASE', p.monthlyContribution ?? '0', p.strategy ?? '', p.granularity ?? '', p.pricePolicy ?? ''],
    queryFn: () => incomeApi.getReinvestmentComparison(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}

export function useFinancialGoalEvaluation() {
  return useMutation({
    mutationFn: (args: { portfolioId: string; body: Parameters<typeof incomeApi.evaluateFinancialGoal>[1] & Record<string, unknown> }) =>
      incomeApi.evaluateFinancialGoal(args.portfolioId, args.body as never),
  });
}

export function useFinancialGoalComparison(portfolioId: string | null, enabled: boolean, body: Parameters<typeof incomeApi.compareFinancialGoals>[1] | null) {
  return useQuery({
    queryKey: ['desktop-income-goal-compare', portfolioId, body ? JSON.stringify(body) : ''],
    queryFn: () => incomeApi.compareFinancialGoals(portfolioId!, body!),
    enabled: Boolean(portfolioId && enabled && body),
  });
}

export function usePassiveIncomeProjection(portfolioId: string | null, p: IncomeAnalyticsParams & { horizonMonths?: number }) {
  return useQuery({
    queryKey: ['desktop-income-projection', portfolioId, p.currency ?? 'BRL', p.referenceDate ?? '', p.horizonMonths ?? 12],
    queryFn: () => incomeApi.getPassiveIncomeProjection(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}

export function useIncomeCoverage(portfolioId: string | null, p: IncomeAnalyticsParams) {
  return useQuery({
    queryKey: ['desktop-income-coverage', portfolioId, p.currency ?? 'BRL', p.referenceDate ?? ''],
    queryFn: () => incomeApi.getIncomeCoverage(portfolioId!, p),
    enabled: Boolean(portfolioId),
  });
}

export function useTaxonomyQuality(portfolioId: string | null, referenceDate?: string) {
  return useQuery({
    queryKey: ['desktop-income-taxonomy-quality', portfolioId, referenceDate ?? ''],
    queryFn: () => incomeApi.getTaxonomyQuality(portfolioId!, referenceDate),
    enabled: Boolean(portfolioId),
  });
}

export function usePendingMarketQuotes(portfolioId: string | null) {
  return useQuery({
    queryKey: ['desktop-income-market-pending', portfolioId],
    queryFn: () => incomeApi.getPendingMarketQuotes(portfolioId!),
    enabled: Boolean(portfolioId),
  });
}

export function useAssistedCandidates(portfolioId: string | null) {
  return useQuery({
    queryKey: ['desktop-income-candidates', portfolioId],
    queryFn: () => incomeApi.getCandidates(portfolioId!),
    enabled: Boolean(portfolioId),
  });
}
