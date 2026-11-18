import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useCallback } from 'react';
import { portfolioApi } from './api';
import type {
  PortfolioDailyDecisionBriefDto,
  ContributionAllocationSimulationDto,
  ContributionScenarioComparisonDto,
  ProjectedPortfolioAfterContributionDto,
  ProjectedPortfolioScenarioComparisonDto,
  ContributionPlanProgressDto,
  ContributionPlanSelectionCandidateDto,
  ContributionPlanMonthlyReviewDto,
  PortfolioMonthlyProgressTimelineDto,
  HistoricalContributionInsightsDto,
} from './types';

export function decisionBriefQueryKey(portfolioId: string, contributionAmount?: string) {
  return ['portfolios', portfolioId, 'decision-brief', contributionAmount ?? ''] as const;
}

export function contributionProgressQueryKey(portfolioId: string, period?: string, contributionAmount?: string, planId?: string) {
  return ['portfolios', portfolioId, 'decision-brief', 'contribution-progress', period ?? '', contributionAmount ?? '', planId ?? ''] as const;
}

export function useDecisionBrief(portfolioId: string | null | undefined, contributionAmount?: string) {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const query = useQuery<PortfolioDailyDecisionBriefDto>({
    queryKey: decisionBriefQueryKey(portfolioId ?? '', contributionAmount),
    queryFn: async () => {
      if (!portfolioId) throw new Error('Portfolio ID is required');
      const res = await portfolioApi.getDecisionBrief(portfolioId, { contributionAmount });
      return res.data;
    },
    enabled: Boolean(portfolioId),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  const refresh = useCallback(async () => {
    if (!portfolioId) return;
    setIsRefreshing(true);
    try {
      const res = await portfolioApi.getDecisionBrief(portfolioId, {
        contributionAmount,
        refresh: true,
      });
      queryClient.setQueryData(
        decisionBriefQueryKey(portfolioId, contributionAmount),
        res.data,
      );
      // APP-22E: invalidate the REAL radar/news keys. The previous key
      // ['portfolios', portfolioId, 'opportunity-radar'] matched no query
      // (radar uses ['opportunity-radar', ...]), so refresh never propagated.
      await queryClient.invalidateQueries({ queryKey: ['opportunity-radar', portfolioId] });
      await queryClient.invalidateQueries({ queryKey: ['portfolio-news', portfolioId] });
    } finally {
      setIsRefreshing(false);
    }
  }, [portfolioId, contributionAmount, queryClient]);

  const simulateMutation = useMutation<
    ContributionAllocationSimulationDto,
    Error,
    { amount: string; currency?: string }
  >({
    mutationFn: async ({ amount, currency }) => {
      if (!portfolioId) throw new Error('Portfolio ID is required');
      const res = await portfolioApi.simulateContribution(portfolioId, { amount, currency });
      return res.data;
    },
  });

  const compareMutation = useMutation<
    ContributionScenarioComparisonDto,
    Error,
    { amount: string; currency?: string }
  >({
    mutationFn: async ({ amount, currency }) => {
      if (!portfolioId) throw new Error('Portfolio ID is required');
      const res = await portfolioApi.compareContributionScenarios(portfolioId, { amount, currency });
      return res.data;
    },
  });

  const projectMutation = useMutation<
    ProjectedPortfolioAfterContributionDto,
    Error,
    { amount: string; currency?: string }
  >({
    mutationFn: async ({ amount, currency }) => {
      if (!portfolioId) throw new Error('Portfolio ID is required');
      const res = await portfolioApi.projectPortfolio(portfolioId, { amount, currency });
      return res.data;
    },
  });

  const projectScenariosMutation = useMutation<
    ProjectedPortfolioScenarioComparisonDto,
    Error,
    { amount: string; currency?: string }
  >({
    mutationFn: async ({ amount, currency }) => {
      if (!portfolioId) throw new Error('Portfolio ID is required');
      const res = await portfolioApi.projectScenarios(portfolioId, { amount, currency });
      return res.data;
    },
  });

  return {
    ...query,
    refresh,
    isRefreshing,
    simulateContribution: simulateMutation.mutateAsync,
    isSimulating: simulateMutation.isPending,
    simulationResult: simulateMutation.data,
    simulationError: simulateMutation.error,
    resetSimulation: simulateMutation.reset,
    compareContributionScenarios: compareMutation.mutateAsync,
    isComparing: compareMutation.isPending,
    comparisonResult: compareMutation.data,
    comparisonError: compareMutation.error,
    resetComparison: compareMutation.reset,
    projectPortfolio: projectMutation.mutateAsync,
    isProjecting: projectMutation.isPending,
    projectionResult: projectMutation.data,
    projectionError: projectMutation.error,
    resetProjection: projectMutation.reset,
    projectScenarios: projectScenariosMutation.mutateAsync,
    isProjectingScenarios: projectScenariosMutation.isPending,
    projectedScenariosResult: projectScenariosMutation.data,
    projectedScenariosError: projectScenariosMutation.error,
    resetProjectedScenarios: projectScenariosMutation.reset,
  };
}

export function useContributionProgress(
  portfolioId: string | null | undefined,
  options?: { planId?: string; period?: string; contributionAmount?: string },
) {
  const query = useQuery<ContributionPlanProgressDto>({
    queryKey: contributionProgressQueryKey(portfolioId ?? '', options?.period, options?.contributionAmount, options?.planId),
    queryFn: async () => {
      if (!portfolioId) throw new Error('Portfolio ID is required');
      const res = await portfolioApi.getContributionProgress(portfolioId, options);
      return res.data;
    },
    enabled: Boolean(portfolioId),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  const err = query.error as (Error & { code?: string; details?: { period?: string; candidates?: any[] } }) | null;
  const data = query.data as any;

  // Support both 409 API error and mock/preloaded selection state in cache
  const isSelectionRequired =
    err?.code === 'CONTRIBUTION_PLAN.SELECTION_REQUIRED' ||
    (err as any)?.status === 409 ||
    (err as any)?.statusCode === 409 ||
    Boolean(data?._selectionRequired);

  const candidatePlans: ContributionPlanSelectionCandidateDto[] =
    isSelectionRequired && Array.isArray(err?.details?.candidates)
      ? (err.details.candidates as ContributionPlanSelectionCandidateDto[])
      : isSelectionRequired && Array.isArray(data?._candidates)
        ? (data._candidates as ContributionPlanSelectionCandidateDto[])
        : [];

  const selectionPeriod =
    err?.details?.period || (isSelectionRequired ? data?._selectionPeriod : undefined);

  return {
    ...query,
    requiresPlanSelection: isSelectionRequired && candidatePlans.length > 0,
    candidatePlans,
    selectionPeriod,
  };
}

export function contributionPlanReviewQueryKey(portfolioId: string, planId: string) {
  return ['portfolios', portfolioId, 'contribution-plans', planId, 'review'] as const;
}

export function useContributionPlanReview(
  portfolioId: string | null | undefined,
  planId: string | null | undefined,
) {
  const queryClient = useQueryClient();

  const query = useQuery<ContributionPlanMonthlyReviewDto>({
    queryKey: contributionPlanReviewQueryKey(portfolioId ?? '', planId ?? ''),
    queryFn: async () => {
      if (!portfolioId || !planId) throw new Error('Portfolio ID and Plan ID are required');
      const res = await portfolioApi.getContributionPlanReview(portfolioId, planId);
      return res.data;
    },
    enabled: Boolean(portfolioId && planId),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  const completeMutation = useMutation({
    mutationFn: async (body?: { acknowledgePendingCandidates?: boolean; acknowledgeEarlyClose?: boolean }) => {
      if (!portfolioId || !planId) throw new Error('Portfolio ID and Plan ID are required');
      const res = await portfolioApi.completeContributionPlan(portfolioId, planId, body);
      return res.data;
    },
    onSuccess: async () => {
      if (!portfolioId) return;
      await queryClient.invalidateQueries({
        queryKey: ['portfolios', portfolioId, 'contribution-plans'],
      });
      await queryClient.invalidateQueries({
        queryKey: ['portfolios', portfolioId, 'decision-brief'],
      });
    },
  });

  return {
    ...query,
    completePlan: completeMutation.mutateAsync,
    isCompleting: completeMutation.isPending,
    completeError: completeMutation.error,
    resetComplete: completeMutation.reset,
  };
}

export function monthlyProgressQueryKey(portfolioId: string, from?: string, to?: string) {
  return ['portfolios', portfolioId, 'monthly-progress', from ?? '', to ?? ''] as const;
}

export function useMonthlyPortfolioProgress(
  portfolioId: string | null | undefined,
  options?: { from?: string; to?: string },
) {
  return useQuery<PortfolioMonthlyProgressTimelineDto>({
    queryKey: monthlyProgressQueryKey(portfolioId ?? '', options?.from, options?.to),
    queryFn: async () => {
      if (!portfolioId) throw new Error('Portfolio ID is required');
      const res = await portfolioApi.getMonthlyPortfolioProgress(portfolioId, options);
      return res.data;
    },
    enabled: Boolean(portfolioId),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
}
export function historicalContributionInsightsQueryKey(portfolioId: string, from?: string, to?: string) {
  return ['portfolios', portfolioId, 'contribution-insights', from ?? '', to ?? ''] as const;
}

export function useHistoricalContributionInsights(
  portfolioId: string | null | undefined,
  options?: { from?: string; to?: string },
) {
  return useQuery<HistoricalContributionInsightsDto>({
    queryKey: historicalContributionInsightsQueryKey(portfolioId ?? '', options?.from, options?.to),
    queryFn: async () => {
      if (!portfolioId) throw new Error('Portfolio ID is required');
      const res = await portfolioApi.getHistoricalContributionInsights(portfolioId, options);
      return res.data;
    },
    enabled: Boolean(portfolioId),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
}
