'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient, ApiError } from '@/api/client';
import {
  fetchIncomeHistory,
  fetchIncomeMonthly,
  fetchIncomeSummary,
  fetchIncomeUpcoming,
  incomeQueryKeys,
  type CanonicalIncomeEventDto,
} from '@/api/income';
import { PortfolioSwitcher, Skeleton, EmptyState, PageHeader } from '@/components/ui';
import {
  ProventosDashboard,
  IncomeReviewQueue,
  type IncomeHistoryFiltersState,
} from '@/components/income';

const DEFAULT_HISTORY_FILTERS: IncomeHistoryFiltersState = {
  year: undefined,
  month: undefined,
  tickerFilter: '',
  type: undefined,
  status: 'ALL',
};

function ProventosPageContent() {
  const status = useAuthStore((state) => state.status);
  const isInitialized = useAuthStore((state) => state.isInitialized);
  const authReady = isInitialized && status === 'authenticated';
  const queryClient = useQueryClient();

  const currentCalendarYear = new Date().getFullYear();
  const availableYears = [currentCalendarYear, currentCalendarYear - 1, currentCalendarYear - 2];

  const [selectedPortfolioId, setSelectedPortfolioId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(currentCalendarYear);
  const [historyFilters, setHistoryFilters] =
    useState<IncomeHistoryFiltersState>(DEFAULT_HISTORY_FILTERS);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [accumulatedEvents, setAccumulatedEvents] = useState<readonly CanonicalIncomeEventDto[]>([]);

  const {
    data: portfoliosData,
    isLoading: isLoadingPortfolios,
    error: portfoliosError,
  } = useQuery({
    queryKey: ['portfolios'],
    queryFn: async () => {
      const res = await apiClient.get<{ data: Array<{ id: string; name: string; type?: string }> }>(
        '/api/v1/portfolios',
      );
      return res.data;
    },
    enabled: authReady,
  });

  const portfolios = portfoliosData ?? [];
  const activePortfolioId = selectedPortfolioId ?? portfolios[0]?.id ?? null;

  const summaryQuery = useQuery({
    queryKey: incomeQueryKeys.summary(activePortfolioId ?? 'none', 'BRL'),
    queryFn: () => fetchIncomeSummary(activePortfolioId!, { currency: 'BRL' }),
    enabled: authReady && Boolean(activePortfolioId),
  });

  const monthlyQuery = useQuery({
    queryKey: incomeQueryKeys.monthly(activePortfolioId ?? 'none', selectedYear, 'BRL'),
    queryFn: () => fetchIncomeMonthly(activePortfolioId!, selectedYear, { currency: 'BRL' }),
    enabled: authReady && Boolean(activePortfolioId),
  });

  const upcomingQuery = useQuery({
    queryKey: incomeQueryKeys.upcoming(activePortfolioId ?? 'none', 'BRL'),
    queryFn: () => fetchIncomeUpcoming(activePortfolioId!, { currency: 'BRL' }),
    enabled: authReady && Boolean(activePortfolioId),
  });

  const historyParams = {
    year: historyFilters.year,
    month: historyFilters.month,
    type: historyFilters.type,
    status: historyFilters.status,
    currency: 'BRL',
    cursor,
    limit: 50,
  };

  const historyQuery = useQuery({
    queryKey: incomeQueryKeys.history(activePortfolioId ?? 'none', historyParams),
    queryFn: () => fetchIncomeHistory(activePortfolioId!, historyParams),
    enabled: authReady && Boolean(activePortfolioId),
  });

  // Reset pagination when portfolio or server-side filters change
  useEffect(() => {
    setCursor(undefined);
    setAccumulatedEvents([]);
  }, [
    activePortfolioId,
    historyFilters.year,
    historyFilters.month,
    historyFilters.type,
    historyFilters.status,
  ]);

  // Append newly fetched page cleanly without duplicating identityKeys
  useEffect(() => {
    if (!historyQuery.data) return;
    if (!cursor) {
      setAccumulatedEvents(historyQuery.data.data);
    } else {
      setAccumulatedEvents((prev) => {
        const seen = new Set(prev.map((e) => e.identityKey));
        const next = [...prev];
        for (const row of historyQuery.data.data) {
          if (!seen.has(row.identityKey)) {
            seen.add(row.identityKey);
            next.push(row);
          }
        }
        return next;
      });
    }
  }, [historyQuery.data, cursor]);

  if (!authReady || isLoadingPortfolios) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <Skeleton height="56px" />
        <Skeleton height="120px" />
        <Skeleton height="280px" />
      </div>
    );
  }

  if (portfolios.length === 0 && !portfoliosError) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <PageHeader
          title="Proventos"
          subtitle="Acompanhe os rendimentos recebidos e os pagamentos já confirmados da sua carteira."
        />
        <EmptyState
          icon="💼"
          title="Nenhuma carteira encontrada"
          description="Crie sua primeira carteira para acompanhar proventos recebidos e confirmados."
        />
      </div>
    );
  }

  const firstError =
    portfoliosError ||
    summaryQuery.error ||
    monthlyQuery.error ||
    upcomingQuery.error ||
    historyQuery.error;

  const errorMessage = firstError
    ? firstError instanceof ApiError
      ? firstError.message
      : 'Erro ao consultar os dados de proventos na API. Tente novamente.'
    : null;

  const handleRetry = () => {
    void queryClient.invalidateQueries({ queryKey: incomeQueryKeys.all });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <ProventosDashboard
      selectedYear={selectedYear}
      availableYears={availableYears}
      onChangeYear={setSelectedYear}
      summary={summaryQuery.data ?? null}
      monthly={monthlyQuery.data ?? null}
      upcoming={upcomingQuery.data ?? null}
      historyEvents={accumulatedEvents}
      historyTotalCount={historyQuery.data?.meta.totalCount ?? accumulatedEvents.length}
      historyHasMore={historyQuery.data?.meta.hasMore ?? false}
      historyFilters={historyFilters}
      onChangeHistoryFilters={setHistoryFilters}
      onResetHistoryFilters={() => setHistoryFilters(DEFAULT_HISTORY_FILTERS)}
      onLoadMoreHistory={() => {
        if (historyQuery.data?.meta.nextCursor) {
          setCursor(historyQuery.data.meta.nextCursor);
        }
      }}
      isLoadingSummary={summaryQuery.isLoading}
      isLoadingMonthly={monthlyQuery.isLoading}
      isLoadingUpcoming={upcomingQuery.isLoading}
      isLoadingHistory={historyQuery.isLoading && !cursor}
      isFetchingMoreHistory={historyQuery.isFetching && Boolean(cursor)}
      errorMessage={errorMessage}
      onRetry={handleRetry}
      headerActions={
        portfolios.length > 1 && activePortfolioId ? (
          <PortfolioSwitcher
            portfolios={portfolios.map((p) => ({
              id: p.id,
              name: p.name,
              type: p.type ?? 'PERSONAL',
            }))}
            selectedPortfolioId={activePortfolioId}
            onSelectPortfolio={setSelectedPortfolioId}
          />
        ) : null
      }
      />
      {activePortfolioId && <IncomeReviewQueue portfolioId={activePortfolioId} />}
    </div>
  );
}

export default function ProventosPage() {
  return (
    <Suspense
      fallback={
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Skeleton height="56px" />
          <Skeleton height="120px" />
          <Skeleton height="280px" />
        </div>
      }
    >
      <ProventosPageContent />
    </Suspense>
  );
}
