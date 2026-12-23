'use client';

import React, { useState } from 'react';
import { colors, borderRadius, spacing, formatCurrency } from '@atlas/ui';
import {
  Card,
  ErrorState,
  PageHeader,
  SectionHeader,
  Select,
  Skeleton,
} from '@/components/ui';
import {
  type CanonicalIncomeEventDto,
  type IncomeMonthlyResponseDto,
  type IncomeSummaryResponseDto,
  type IncomeUpcomingResponseDto,
} from '@/api/income';
import { DataQualityBadge } from './DataQualityBadge';
import { IncomeComparativeCard } from './IncomeComparativeCard';
import { IncomeEventDetailModal } from './IncomeEventDetailModal';
import {
  IncomeHistorySection,
  type IncomeHistoryFiltersState,
} from './IncomeHistorySection';
import { IncomeMonthlyChart } from './IncomeMonthlyChart';
import { IncomeUpcomingSection } from './IncomeUpcomingSection';

export interface ProventosDashboardProps {
  selectedYear: number;
  availableYears: readonly number[];
  onChangeYear: (year: number) => void;
  summary: IncomeSummaryResponseDto | null;
  monthly: IncomeMonthlyResponseDto | null;
  upcoming: IncomeUpcomingResponseDto | null;
  historyEvents: readonly CanonicalIncomeEventDto[];
  historyTotalCount: number;
  historyHasMore: boolean;
  historyFilters: IncomeHistoryFiltersState;
  onChangeHistoryFilters: (next: IncomeHistoryFiltersState) => void;
  onResetHistoryFilters: () => void;
  onLoadMoreHistory: () => void;
  isLoadingSummary: boolean;
  isLoadingMonthly: boolean;
  isLoadingUpcoming: boolean;
  isLoadingHistory: boolean;
  isFetchingMoreHistory: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  headerActions?: React.ReactNode;
}

function SummaryMetricCard({
  testId,
  label,
  value,
  subText,
  quality,
  mutedValue = false,
}: {
  testId: string;
  label: string;
  value: string;
  subText?: string;
  quality?: 'COMPLETE' | 'PARTIAL' | 'INSUFFICIENT_DATA';
  mutedValue?: boolean;
}) {
  return (
    <div
      data-testid={testId}
      style={{
        backgroundColor: colors.surface,
        border: `1px solid ${colors.border}`,
        borderRadius: `${borderRadius.lg}px`,
        padding: `${spacing.base}px`,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        minWidth: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: `${spacing.xs}px`,
        }}
      >
        <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: colors.textSecondary }}>
          {label}
        </span>
        {quality && <DataQualityBadge quality={quality} />}
      </div>

      <span
        style={{
          fontSize: mutedValue ? '1.125rem' : '1.5rem',
          fontWeight: 700,
          color: mutedValue ? colors.textMuted : colors.textPrimary,
          letterSpacing: '-0.3px',
        }}
      >
        {value}
      </span>

      {subText && (
        <span style={{ fontSize: '0.75rem', color: colors.textSecondary, lineHeight: 1.35 }}>
          {subText}
        </span>
      )}
    </div>
  );
}

export function ProventosDashboard({
  selectedYear,
  availableYears,
  onChangeYear,
  summary,
  monthly,
  upcoming,
  historyEvents,
  historyTotalCount,
  historyHasMore,
  historyFilters,
  onChangeHistoryFilters,
  onResetHistoryFilters,
  onLoadMoreHistory,
  isLoadingSummary,
  isLoadingMonthly,
  isLoadingUpcoming,
  isLoadingHistory,
  isFetchingMoreHistory,
  errorMessage,
  onRetry,
  headerActions,
}: ProventosDashboardProps) {
  const [selectedEvent, setSelectedEvent] = useState<CanonicalIncomeEventDto | null>(null);

  if (errorMessage) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.lg}px` }}>
        <PageHeader
          title="Proventos"
          subtitle="Acompanhe os rendimentos recebidos e os pagamentos já confirmados da sua carteira."
          action={headerActions}
        />
        <ErrorState
          title="Não foi possível carregar os proventos"
          message={errorMessage}
          onRetry={onRetry}
        />
      </div>
    );
  }

  // Current month coverage quality from monthly series (or summary comparative)
  const currentMonthBucket = monthly?.months.find((m) => m.competence === summary?.currentMonth);
  const currentMonthQuality =
    currentMonthBucket?.dataQuality ??
    summary?.comparatives.monthOverMonth.dataQuality ??
    summary?.dataQuality ??
    'INSUFFICIENT_DATA';

  const currentMonthIsMissing =
    currentMonthQuality === 'INSUFFICIENT_DATA' &&
    (!summary || summary.monthReceived.eventCount === 0);

  const totalProvisionedCount = summary
    ? summary.receivableBalance.datedCount + summary.receivableBalance.unknownPaymentDateCount
    : 0;

  const showMonthlyAverageCard =
    summary !== null &&
    summary.trailing12Months.dataQuality === 'COMPLETE' &&
    summary.trailing12Months.monthlyAverageNet !== null;

  return (
    <div
      data-testid="proventos-dashboard"
      style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.xl}px` }}
    >
      {/* 1. Header */}
      <PageHeader
        title="Proventos"
        subtitle="Acompanhe os rendimentos recebidos e os pagamentos já confirmados da sua carteira."
        action={headerActions}
      />

      {/* 2. Summary Cards */}
      <section aria-label="Resumo de proventos">
        {isLoadingSummary || !summary ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: `${spacing.base}px`,
            }}
          >
            <Skeleton height="120px" />
            <Skeleton height="120px" />
            <Skeleton height="120px" />
            <Skeleton height="120px" />
          </div>
        ) : (
          <div
            data-testid="income-summary-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: `${spacing.base}px`,
            }}
          >
            {/* Card 1: Recebido no mês */}
            <SummaryMetricCard
              testId="card-month-received"
              label="Recebido no mês"
              quality={currentMonthQuality}
              mutedValue={currentMonthIsMissing}
              value={
                currentMonthIsMissing
                  ? 'Dados insuficientes'
                  : formatCurrency(summary.monthReceived.netTotal, summary.scopeCurrency)
              }
              subText={
                currentMonthIsMissing
                  ? `Sem cobertura completa para ${summary.currentMonth}`
                  : `${summary.monthReceived.eventCount} pagamentos recebidos em ${summary.currentMonth}`
              }
            />

            {/* Card 2: A receber (Provisionado) */}
            <SummaryMetricCard
              testId="card-provisioned"
              label="A receber"
              value={formatCurrency(summary.receivableBalance.netTotal, summary.scopeCurrency)}
              subText={
                totalProvisionedCount > 0
                  ? `${totalProvisionedCount} pagamentos confirmados (${summary.receivableBalance.datedCount} com data · ${summary.receivableBalance.unknownPaymentDateCount} sem data)`
                  : 'Nenhum pagamento confirmado pendente'
              }
            />

            {/* Card 3: Recebido no ano (YTD) */}
            <SummaryMetricCard
              testId="card-ytd-received"
              label="Recebido no ano"
              quality={summary.annualSummary.dataQuality}
              mutedValue={
                summary.annualSummary.dataQuality === 'INSUFFICIENT_DATA' &&
                summary.ytdReceived.eventCount === 0
              }
              value={
                summary.annualSummary.dataQuality === 'INSUFFICIENT_DATA' &&
                summary.ytdReceived.eventCount === 0
                  ? 'Dados insuficientes'
                  : formatCurrency(summary.ytdReceived.netTotal, summary.scopeCurrency)
              }
              subText={`${summary.ytdReceived.eventCount} proventos recebidos em ${summary.annualSummary.year}`}
            />

            {/* Card 4: Últimos 12 meses (TTM) */}
            <SummaryMetricCard
              testId="card-ttm"
              label="Últimos 12 meses"
              quality={summary.trailing12Months.dataQuality}
              mutedValue={
                summary.trailing12Months.dataQuality === 'INSUFFICIENT_DATA' &&
                summary.trailing12Months.payingAssetsCount === 0
              }
              value={
                summary.trailing12Months.dataQuality === 'INSUFFICIENT_DATA' &&
                summary.trailing12Months.payingAssetsCount === 0
                  ? 'Dados insuficientes'
                  : formatCurrency(summary.trailing12Months.netIncome, summary.scopeCurrency)
              }
              subText={`Janela ${summary.trailing12Months.windowStart} a ${summary.trailing12Months.windowEnd} · ${summary.trailing12Months.payingAssetsCount} ativos`}
            />

            {/* Optional Card 5: Média mensal — ONLY when TTM coverage is COMPLETE */}
            {showMonthlyAverageCard && (
              <SummaryMetricCard
                testId="card-monthly-average"
                label="Média mensal (12m)"
                quality="COMPLETE"
                value={formatCurrency(
                  summary.trailing12Months.monthlyAverageNet,
                  summary.scopeCurrency,
                )}
                subText="Baseado em 12 meses com cobertura completa"
              />
            )}
          </div>
        )}

        {/* Scope & Currency Honesty Note */}
        {summary && summary.excludedForeignEventsCount > 0 && (
          <p
            style={{
              marginTop: `${spacing.sm}px`,
              fontSize: '0.75rem',
              color: colors.textMuted,
            }}
          >
            Exibindo proventos da carteira brasileira em BRL. {summary.excludedForeignEventsCount}{' '}
            evento(s) em moeda estrangeira ({summary.excludedCurrencies.join(', ')}) permanecem
            separados sem conversão automática.
          </p>
        )}
      </section>

      {/* 3. Monthly Chart */}
      <section aria-label="Proventos por mês">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: `${spacing.sm}px`,
            marginBottom: `${spacing.sm}px`,
          }}
        >
          <SectionHeader
            title="Proventos por mês"
            description="Diferença visual entre valores já recebidos, provisionados confirmados e meses sem cobertura."
          />
          <div style={{ width: '140px' }}>
            <Select
              label="Ano do gráfico"
              value={String(selectedYear)}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              options={availableYears.map((yr) => ({ value: String(yr), label: String(yr) }))}
            />
          </div>
        </div>
        <Card>
          {isLoadingMonthly || !monthly ? (
            <Skeleton height="280px" />
          ) : (
            <IncomeMonthlyChart
              year={monthly.year}
              months={monthly.months}
              currency={monthly.scopeCurrency}
            />
          )}
        </Card>
      </section>

      {/* 4. Comparison */}
      <section aria-label="Comparação entre períodos">
        <SectionHeader
          title="Comparação"
          description="Comparativos percentuais só são exibidos quando ambos os períodos possuem cobertura completa."
        />
        {isLoadingSummary || !summary ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${spacing.base}px` }}>
            <Skeleton height="120px" />
            <Skeleton height="120px" />
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${spacing.base}px` }}>
            <IncomeComparativeCard
              title="Ano atual vs. ano anterior (YTD)"
              metric={summary.annualSummary.yoy}
              currency={summary.scopeCurrency}
            />
            <IncomeComparativeCard
              title="Mês atual vs. mês anterior (MoM)"
              metric={summary.comparatives.monthOverMonth}
              currency={summary.scopeCurrency}
            />
          </div>
        )}
      </section>

      {/* 5 & 6. Upcoming Payments + Unknown-Date Payments */}
      {isLoadingUpcoming || !upcoming ? (
        <Card>
          <Skeleton height="160px" />
        </Card>
      ) : (
        <IncomeUpcomingSection upcoming={upcoming} onSelectEvent={setSelectedEvent} />
      )}

      {/* 7. Income History */}
      <IncomeHistorySection
        events={historyEvents}
        totalCount={historyTotalCount}
        hasMore={historyHasMore}
        isLoading={isLoadingHistory}
        isFetchingMore={isFetchingMoreHistory}
        overallDataQuality={summary?.dataQuality ?? 'INSUFFICIENT_DATA'}
        availableYears={availableYears}
        filters={historyFilters}
        onChangeFilters={onChangeHistoryFilters}
        onResetFilters={onResetHistoryFilters}
        onLoadMore={onLoadMoreHistory}
        onSelectEvent={setSelectedEvent}
      />

      {/* Event Detail Modal */}
      <IncomeEventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </div>
  );
}
