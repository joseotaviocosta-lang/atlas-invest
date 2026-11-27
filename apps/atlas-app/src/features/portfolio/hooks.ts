import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { portfolioKeys, marketKeys } from '../../lib/query-keys';
import { portfolioApi } from './api';
import type {
  PortfolioDto,
  PortfolioValuationResponse,
  PortfolioAllocationResponse,
  PortfolioPerformanceResponse,
  ForeignPortfolioPerformanceResponse,
  ForeignPortfolioPerformanceHistoryResponse,
  ForeignPerformancePeriodType,
  PortfolioHistoryResponse,
  IngestionReceiptDto,
} from './types';
import {
  getPeriodDates,
  getTodayLocalDateString,
  PerformancePeriodPreset,
  RawEvidenceGapsResponse,
  RawTransferEvidenceResponse,
  RawTransferCostPreview,
} from '@atlas/ui';

export function usePortfolios() {
  return useQuery<PortfolioDto[]>({
    queryKey: portfolioKeys.list(),
    queryFn: () => portfolioApi.listPortfolios(),
    staleTime: 60 * 1000,
  });
}

/**
 * Smart polling hook for portfolio valuation and quotes.
 * Interval: 60s. Pauses in background. Refetches on window focus.
 */
export function usePortfolioValuation(portfolioId: string | null) {
  return useQuery<PortfolioValuationResponse>({
    queryKey: portfolioId ? portfolioKeys.valuation(portfolioId) : ['portfolio-valuation', 'none'],
    queryFn: () => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.getValuation(portfolioId);
    },
    enabled: Boolean(portfolioId),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function usePortfolioAllocation(portfolioId: string | null) {
  return useQuery<PortfolioAllocationResponse>({
    queryKey: portfolioId ? portfolioKeys.allocation(portfolioId) : ['portfolio-allocation', 'none'],
    queryFn: () => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.getAllocation(portfolioId);
    },
    enabled: Boolean(portfolioId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function usePortfolioInceptionDate(portfolioId: string | null) {
  return useQuery<{ inceptionDate: string | null }>({
    queryKey: portfolioId ? ['portfolio-inception', portfolioId] : ['portfolio-inception', 'none'],
    queryFn: async () => {
      if (!portfolioId) throw new Error('No portfolio selected');
      const res = await portfolioApi.getInceptionDate(portfolioId);
      return res.data;
    },
    enabled: Boolean(portfolioId),
    staleTime: 5 * 60 * 1000,
  });
}

export function usePortfolioPerformance(
  portfolioId: string | null,
  preset: PerformancePeriodPreset = '1Y',
  benchmark?: string
) {
  const today = getTodayLocalDateString();
  const { data: inceptionData } = usePortfolioInceptionDate(portfolioId);
  const inceptionDate = inceptionData?.inceptionDate ?? null;

  const period = getPeriodDates(preset, today, undefined, undefined, inceptionDate) ??
    (preset === 'INCEPTION' ? null : getPeriodDates('1Y', today)!);

  return useQuery<PortfolioPerformanceResponse>({
    queryKey: portfolioId && period
      ? portfolioKeys.performance(portfolioId, period.startDate, period.endDate, benchmark)
      : ['portfolio-performance', 'none'],
    queryFn: () => {
      if (!portfolioId || !period) throw new Error('No portfolio selected');
      return portfolioApi.getPerformance(portfolioId, period.startDate, period.endDate, benchmark);
    },
    enabled: Boolean(portfolioId && period),
    // Keep the previous snapshot while a new period/benchmark request is in
    // flight so the section never flashes "unavailable" during transitions.
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function usePortfolioPerformanceSeries(
  portfolioId: string | null,
  preset: PerformancePeriodPreset = '1Y',
  benchmark?: string
) {
  const today = getTodayLocalDateString();
  const { data: inceptionData } = usePortfolioInceptionDate(portfolioId);
  const inceptionDate = inceptionData?.inceptionDate ?? null;

  const period = getPeriodDates(preset, today, undefined, undefined, inceptionDate) ??
    (preset === 'INCEPTION' ? null : getPeriodDates('1Y', today)!);

  return useQuery({
    queryKey: portfolioId && period
      ? portfolioKeys.performanceSeries(portfolioId, period.startDate, period.endDate, benchmark)
      : ['portfolio-performance-series', 'none'],
    queryFn: () => {
      if (!portfolioId || !period) throw new Error('No portfolio selected');
      return portfolioApi.getPerformanceSeries(portfolioId, period.startDate, period.endDate, benchmark);
    },
    enabled: Boolean(portfolioId && period),
    // Portfolio series is benchmark-independent; retaining the previous
    // snapshot avoids a false empty/unavailable state when only the benchmark
    // selection changes (including switching to "Nenhum").
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function usePerformanceEvidenceGaps(portfolioId: string | null) {
  return useQuery<{ data: RawEvidenceGapsResponse }>({
    queryKey: portfolioId
      ? ['performance-evidence-gaps', portfolioId]
      : ['performance-evidence-gaps', 'none'],
    queryFn: () => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.getPerformanceEvidenceGaps(portfolioId);
    },
    enabled: Boolean(portfolioId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useTransferEvidence(portfolioId: string | null) {
  return useQuery<{ data: RawTransferEvidenceResponse }>({
    queryKey: portfolioId
      ? ['transfer-evidence', portfolioId]
      : ['transfer-evidence', 'none'],
    queryFn: () => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.getTransferEvidence(portfolioId);
    },
    enabled: Boolean(portfolioId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useTransferCostPreview(
  portfolioId: string | null,
  gapId: string | null
) {
  return useMutation<{ data: RawTransferCostPreview }, unknown, string | undefined>({
    mutationFn: (traceId?: string) => {
      if (!portfolioId || !gapId) throw new Error('No transfer preview target');
      return portfolioApi.previewTransferCost(portfolioId, gapId, traceId);
    },
    retry: false,
  });
}

export function useConfirmTransferCost(
  portfolioId: string | null,
  gapId: string | null
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      expectedLedgerFingerprint: string;
      expectedEvidenceFingerprint: string;
      acknowledgement: true;
      acknowledgementKey: string;
      policyVersion: string;
    }) => {
      if (!portfolioId || !gapId) throw new Error('No transfer confirmation target');
      return portfolioApi.confirmTransferCost(portfolioId, gapId, body);
    },
    retry: false,
    onSuccess: () => {
      if (portfolioId) {
        void queryClient.invalidateQueries({ queryKey: ['transfer-evidence', portfolioId] });
        void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      }
    },
  });
}

export function usePortfolioHistory(portfolioId: string | null, limit = 50) {
  return useQuery<PortfolioHistoryResponse>({
    queryKey: portfolioId ? portfolioKeys.history(portfolioId, { limit }) : ['portfolio-history', 'none'],
    queryFn: () => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.getHistory(portfolioId, limit);
    },
    enabled: Boolean(portfolioId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useForeignPerformance(portfolioId: string | null, currency = 'USD') {
  return useQuery<ForeignPortfolioPerformanceResponse>({
    queryKey: portfolioId
      ? portfolioKeys.foreignPerformance(portfolioId, currency)
      : ['foreign-performance', 'none'],
    queryFn: () => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.getForeignPerformance(portfolioId, currency);
    },
    enabled: Boolean(portfolioId),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useForeignPerformanceHistory(
  portfolioId: string | null,
  options: {
    period?: ForeignPerformancePeriodType;
    from?: string;
    to?: string;
    currency?: string;
  } = {}
) {
  const period = options.period ?? 'INCEPTION';
  const currency = options.currency ?? 'USD';
  return useQuery<ForeignPortfolioPerformanceHistoryResponse>({
    queryKey: portfolioId
      ? portfolioKeys.foreignPerformanceHistory(portfolioId, period, options.from, options.to, currency)
      : ['foreign-performance-history', 'none'],
    queryFn: () => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.getForeignPerformanceHistory(portfolioId, {
        period,
        from: options.from,
        to: options.to,
        currency,
      });
    },
    enabled: Boolean(portfolioId),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });
}

/**
 * Mutation for manual market data update trigger.
 * Invalidates valuation and allocation queries upon completion.
 *
 * APP-22E §55-§56 (button responsibilities):
 * - "Atualizar Cotações" (this mutation) ingests fresh quotes into the
 *   persisted EOD store. It does NOT recompute the radar by itself.
 * - "Atualizar análise" (POST opportunity-radar/refresh) recomputes the
 *   ranking from the latest ingested quotes.
 * To keep the two coherent, a successful ingestion also busts the
 * server-side radar cache via POST refresh and invalidates radar/news/
 * decision-brief queries. Failures here are best-effort and never fail
 * the ingestion receipt.
 */
export function useUpdateMarketData(portfolioId: string | null) {
  const queryClient = useQueryClient();

  return useMutation<IngestionReceiptDto, Error, void>({
    mutationFn: async () => {
      if (!portfolioId) throw new Error('Nenhuma carteira selecionada.');
      return portfolioApi.updateMarketData(portfolioId);
    },
    onSuccess: (receipt) => {
      if (!portfolioId) return;
      queryClient.invalidateQueries({ queryKey: portfolioKeys.valuation(portfolioId) });
      queryClient.invalidateQueries({ queryKey: portfolioKeys.allocation(portfolioId) });
      queryClient.invalidateQueries({ queryKey: marketKeys.quotes(portfolioId) });
      if (receipt.status === 'FAILED') return;
      // Bust server-side radar cache + refresh dependent read models.
      void (async () => {
        try {
          const refreshed = await portfolioApi.refreshOpportunityRadar(portfolioId);
          queryClient.setQueryData(['opportunity-radar', portfolioId], refreshed);
        } catch {
          queryClient.invalidateQueries({ queryKey: ['opportunity-radar', portfolioId] });
        }
        try {
          const refreshedNoCalendar = await portfolioApi.refreshOpportunityRadar(portfolioId, 'NO_CALENDAR');
          queryClient.setQueryData(['opportunity-radar', portfolioId, 'NO_CALENDAR'], refreshedNoCalendar);
        } catch {
          queryClient.invalidateQueries({ queryKey: ['opportunity-radar', portfolioId, 'NO_CALENDAR'] });
        }
        queryClient.invalidateQueries({ queryKey: ['portfolio-news', portfolioId] });
        queryClient.invalidateQueries({ queryKey: ['portfolios', portfolioId, 'decision-brief'] });
      })();
    },
  });
}

export function useDocumentaryEvidence(portfolioId: string | null, gapId: string | null) {
  return useQuery<{ data: import('./api').DocumentaryEvidenceReadModel }>({
    queryKey: ['documentary-evidence', portfolioId, gapId],
    queryFn: () => {
      if (!portfolioId || !gapId) throw new Error('No documentary evidence target');
      return portfolioApi.getDocumentaryEvidence(portfolioId, gapId);
    },
    enabled: Boolean(portfolioId && gapId),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useUploadDocumentaryEvidence(portfolioId: string | null, gapId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof portfolioApi.uploadDocumentaryEvidence>[1]) => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.uploadDocumentaryEvidence(portfolioId, body);
    },
    onSuccess: () => {
      if (portfolioId) {
        void queryClient.invalidateQueries({ queryKey: ['documentary-evidence', portfolioId, gapId] });
      }
    },
  });
}

export function useReviewDocumentaryEvidence(portfolioId: string | null, gapId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { artifactId: string; body: Parameters<typeof portfolioApi.reviewDocumentaryEvidence>[2] }) => {
      if (!portfolioId) throw new Error('No portfolio selected');
      return portfolioApi.reviewDocumentaryEvidence(portfolioId, input.artifactId, input.body);
    },
    onSuccess: () => {
      if (portfolioId) {
        void queryClient.invalidateQueries({ queryKey: ['documentary-evidence', portfolioId, gapId] });
      }
    },
  });
}
