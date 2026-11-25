import React, { useState, useMemo } from 'react';
import { usePortfolio } from '../../../providers/PortfolioProvider';
import { usePortfolioPerformance, usePortfolioPerformanceSeries } from '../hooks';
import { PerformanceSeriesChart } from './PerformanceSeriesChart';
import { ForeignPerformanceHistorySection } from './ForeignPerformanceHistorySection';
import { Card, StatCard, Skeleton, EmptyState, Badge, Disclosure } from '../../../components/ui';
import {
  colors,
  borderRadius,
  formatPercentage,
  mapToPortfolioPerformanceSeriesViewModel,
  mapPerformanceConfidence,
  getPerformanceConfidenceBadgeVariant,
  getPerformanceConfidenceLabel,
  PerformanceConfidenceStatus,
  PerformancePeriodPreset,
} from '@atlas/ui';

const PERIODS: Array<{ label: string; value: PerformancePeriodPreset }> = [
  { label: '1 Mês', value: '1M' },
  { label: '3 Meses', value: '3M' },
  { label: '6 Meses', value: '6M' },
  { label: 'No Ano (YTD)', value: 'YTD' },
  { label: '1 Ano', value: '1Y' },
  { label: 'Início', value: 'INCEPTION' },
];

export interface PerformanceSectionProps {
  portfolioId?: string | null;
}

export const PerformanceSection: React.FC<PerformanceSectionProps> = ({ portfolioId }) => {
  const { selectedPortfolio, selectedPortfolioId: contextPortfolioId } = usePortfolio();
  const effectivePortfolioId = portfolioId ?? contextPortfolioId ?? selectedPortfolio?.id ?? null;
  const [selectedPeriod, setSelectedPeriod] = useState<PerformancePeriodPreset>('1Y');
  const [selectedBenchmark, setSelectedBenchmark] = useState<'CDI' | 'IBOV' | ''>('CDI');

  const {
    data: perfRes,
    isLoading: isPerfLoading,
    isError: isPerfError,
  } = usePortfolioPerformance(effectivePortfolioId, selectedPeriod, selectedBenchmark || undefined);

  const {
    data: seriesRes,
    isLoading: isSeriesLoading,
    isFetching: isSeriesFetching,
    isError: isSeriesError,
  } = usePortfolioPerformanceSeries(effectivePortfolioId, selectedPeriod, selectedBenchmark || undefined);

  const seriesVM = useMemo(() => {
    if (!seriesRes?.data) return null;
    try {
      return mapToPortfolioPerformanceSeriesViewModel(seriesRes.data);
    } catch {
      return null;
    }
  }, [seriesRes]);

  // Domestic (BRL) is the canonical primary view when present; otherwise fall
  // back to the first currency reported by the API.
  const currencyKeys = perfRes?.data ? Object.keys(perfRes.data.currencies) : [];
  const primaryCurrency = currencyKeys.includes('BRL') ? 'BRL' : currencyKeys[0] ?? 'BRL';
  const metric = perfRes?.data?.currencies?.[primaryCurrency];

  // APP-23D-R3 — confidence is a first-class part of the TWR card. A precise
  // number is never shown as implicitly trustworthy: PARTIAL always carries a
  // visible badge + reason, UNAVAILABLE hides the number.
  const twrConfidence = useMemo(
    () => mapPerformanceConfidence(metric?.twrConfidence ?? null),
    [metric?.twrConfidence],
  );
  const twrConfidenceStatus: PerformanceConfidenceStatus =
    twrConfidence?.status ?? (metric?.twr ? 'COMPLETE' : 'UNAVAILABLE');
  const twrConfidenceLabel =
    twrConfidence?.statusLabel ?? getPerformanceConfidenceLabel(twrConfidenceStatus);
  const twrConfidenceVariant =
    twrConfidence?.badgeVariant ?? getPerformanceConfidenceBadgeVariant(twrConfidenceStatus);
  const twrConfidenceGaps = twrConfidence?.gaps ?? [];
  const primaryEvidenceGapId =
    twrConfidenceGaps[0]?.traceIds?.[0] ?? twrConfidenceGaps[0]?.id ?? null;
  const evidenceGapHref = primaryEvidenceGapId
    ? `#/portfolio/evidence-gaps?gap=${encodeURIComponent(primaryEvidenceGapId)}`
    : '#/portfolio/evidence-gaps';

  // The portfolio curve is authoritative and benchmark-independent. The
  // benchmark is an optional overlay that only exists when the API returned
  // benchmark metadata for this currency. Selecting "Nenhum" must never
  // suppress the portfolio curve.
  const portfolioSeries =
    seriesVM?.currencies?.find((c) => c.currency === primaryCurrency) ?? seriesVM?.currencies?.[0] ?? null;
  const benchmarkApplies = Boolean(selectedBenchmark) && Boolean(portfolioSeries?.benchmarkId);
  const benchmarkSeries = benchmarkApplies ? portfolioSeries : null;
  const hasPortfolioPoints = Boolean(portfolioSeries && portfolioSeries.points.length > 0);

  const seriesConfidence = portfolioSeries?.seriesConfidence ?? null;
  const seriesConfidenceStatus: PerformanceConfidenceStatus =
    seriesConfidence?.status ??
    (portfolioSeries?.isUnavailable
      ? 'UNAVAILABLE'
      : portfolioSeries?.isPartial
        ? 'PARTIAL'
        : 'COMPLETE');
  const seriesConfidenceReason =
    seriesConfidence?.primaryReason ??
    (seriesConfidenceStatus === 'PARTIAL' ? 'cotações históricas parciais no período' : null);

  const twrFormatted = metric?.twr ? formatPercentage(metric.twr, { showSign: true }) : null;
  const xirrFormatted = metric?.xirr ? formatPercentage(metric.xirr, { showSign: true }) : null;
  const benchmarkReturnFormatted = metric?.benchmark?.return
    ? formatPercentage(metric.benchmark.return, { showSign: true })
    : null;
  const diffFormatted = metric?.differencePercentagePoints
    ? formatPercentage(metric.differencePercentagePoints, { showSign: true })
    : null;

  const isTwrPositive = metric?.twr && !metric.twr.startsWith('-') && metric.twr !== '0';
  const isTwrNegative = metric?.twr && metric.twr.startsWith('-');

  const twrDisplayValue = twrConfidenceStatus === 'UNAVAILABLE' ? null : twrFormatted;
  const twrSubValue =
    twrConfidenceStatus === 'PARTIAL'
      ? twrConfidence?.primaryReason
        ? `Parcial: ${twrConfidence.primaryReason}`
        : 'Parcial: histórico incompleto no período'
      : twrConfidenceStatus === 'UNAVAILABLE'
        ? (twrConfidence?.gaps[0]?.description ?? 'Indisponível no período')
        : twrFormatted
          ? 'Métrica pura de alocação'
          : metric?.twrStatus === 'INSUFFICIENT_DATA'
            ? 'Cotações históricas insuficientes no período'
            : 'Indisponível no período';

  const xirrSubtitle = xirrFormatted
    ? 'Ponderado por fluxos e aportes'
    : metric?.xirrUnavailableReason === 'MISSING_EXTERNAL_FLOWS'
    ? 'Indisponível: histórico de aportes e retiradas externas não está registrado.'
    : 'XIRR indisponível para este período.';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Controls header */}
      <Card style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          {/* Period selector chips */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginRight: '4px' }}>Período:</span>
            {PERIODS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setSelectedPeriod(p.value)}
                style={{
                  padding: '5px 12px',
                  borderRadius: `${borderRadius.md}px`,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  border: selectedPeriod === p.value ? `1px solid ${colors.accent}` : `1px solid ${colors.border}`,
                  backgroundColor: selectedPeriod === p.value ? `${colors.accent}20` : colors.surfaceElevated,
                  color: selectedPeriod === p.value ? colors.accent : colors.textSecondary,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Benchmark selector chips */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginRight: '4px' }}>Benchmark:</span>
            {(['CDI', 'IBOV', ''] as const).map((b) => (
              <button
                key={b || 'none'}
                type="button"
                onClick={() => setSelectedBenchmark(b)}
                style={{
                  padding: '5px 12px',
                  borderRadius: `${borderRadius.md}px`,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  border: selectedBenchmark === b ? `1px solid ${colors.accent}` : `1px solid ${colors.border}`,
                  backgroundColor: selectedBenchmark === b ? `${colors.accent}20` : colors.surfaceElevated,
                  color: selectedBenchmark === b ? colors.accent : colors.textSecondary,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {b || 'Nenhum'}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Domestic Performance Metrics State */}
      {isPerfLoading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
          <Card><Skeleton height={80} /></Card>
          <Card><Skeleton height={80} /></Card>
          {selectedBenchmark && <Card><Skeleton height={80} /></Card>}
        </div>
      ) : isPerfError || !perfRes?.data ? (
        <Card>
          <EmptyState
            title="Rentabilidade Indisponível"
            description="Não foi possível calcular o retorno da carteira para o período selecionado."
          />
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <StatCard
              label="Retorno Ponderado (TWR)"
              value={twrDisplayValue}
              subValue={twrSubValue}
              changeType={
                twrConfidenceStatus === 'COMPLETE'
                  ? isTwrPositive
                    ? 'positive'
                    : isTwrNegative
                      ? 'negative'
                      : 'neutral'
                  : 'neutral'
              }
              isPlaceholder={!twrDisplayValue}
              badge={
                <Badge
                  variant={twrConfidenceVariant}
                  data-testid="twr-confidence-badge"
                  title={twrConfidenceLabel}
                >
                  {twrConfidenceLabel}
                </Badge>
              }
            />
            <StatCard
              label="Taxa Interna de Retorno (XIRR)"
              value={xirrFormatted}
              subValue={xirrSubtitle}
              changeType={isTwrPositive ? 'positive' : isTwrNegative ? 'negative' : 'neutral'}
              isPlaceholder={!xirrFormatted}
              badge={
                !xirrFormatted ? (
                  <Badge variant="neutral" data-testid="xirr-confidence-badge">
                    Indisponível
                  </Badge>
                ) : undefined
              }
            />
            {benchmarkApplies && (
              <StatCard
                label={`Benchmark (${selectedBenchmark})`}
                value={benchmarkReturnFormatted}
                subValue={benchmarkReturnFormatted ? (diffFormatted ? `Alfa: ${diffFormatted}` : undefined) : 'Dados de benchmark indisponíveis no período'}
                changeType={diffFormatted && !diffFormatted.startsWith('-') ? 'positive' : 'negative'}
                isPlaceholder={!benchmarkReturnFormatted}
              />
            )}
          </div>

          {twrConfidenceStatus !== 'COMPLETE' && twrConfidenceGaps.length > 0 && (
            <Disclosure
              title={`Por que esta rentabilidade é ${twrConfidenceStatus === 'PARTIAL' ? 'parcial' : 'indisponível'}?`}
              badge={twrConfidenceLabel}
              testId="twr-confidence-details"
            >
              <ul
                data-testid="twr-confidence-reasons"
                style={{
                  margin: 0,
                  paddingLeft: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                {twrConfidenceGaps.map((gap) => (
                  <li
                    key={`${gap.code}-${gap.fromDate}`}
                    data-testid="twr-confidence-reason"
                    style={{ fontSize: '0.8125rem', color: colors.textSecondary, lineHeight: 1.5 }}
                  >
                    <span>{gap.description}</span>{' '}
                    <span style={{ color: colors.textMuted }}>({gap.periodLabel})</span>
                    {gap.affectedTickers.length > 0 && (
                      <span style={{ color: colors.textMuted }}>
                        {' '}
                        · {gap.affectedTickers.join(', ')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p style={{ margin: '10px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
                Esta é uma limitação de evidência histórica, não um erro de cálculo.
              </p>
              <a
                href={evidenceGapHref}
                data-testid="view-evidence-gaps"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: '44px',
                  marginTop: '12px',
                  padding: '0 14px',
                  borderRadius: `${borderRadius.md}px`,
                  border: `1px solid ${colors.accent}`,
                  color: colors.accent,
                  backgroundColor: colors.accentSubtle,
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                Ver pendências históricas
              </a>
            </Disclosure>
          )}
        </div>
      )}

      {/* SVG Performance Chart */}
      <Card>
        <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h4 style={{ margin: '0 0 4px 0', fontSize: '1rem', fontWeight: 600, color: colors.textPrimary }}>
              Evolução Acumulada
            </h4>
            <p style={{ margin: 0, fontSize: '0.8125rem', color: colors.textSecondary }}>
              {benchmarkApplies
                ? 'Curva de rentabilidade ponderada no tempo versus benchmark oficial'
                : 'Curva de rentabilidade ponderada no tempo da carteira'}
            </p>
          </div>
          {isSeriesFetching && portfolioSeries && (
            <span style={{ fontSize: '0.75rem', color: colors.accent, fontWeight: 500 }}>
              Atualizando...
            </span>
          )}
        </div>

        {hasPortfolioPoints && seriesConfidenceStatus !== 'COMPLETE' && (
          <div
            data-testid="series-confidence-banner"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              padding: '10px 12px',
              marginBottom: '12px',
              borderRadius: `${borderRadius.md}px`,
              border: `1px solid ${
                seriesConfidenceStatus === 'UNAVAILABLE' ? colors.border : `${colors.warning}40`
              }`,
              backgroundColor:
                seriesConfidenceStatus === 'UNAVAILABLE'
                  ? colors.surfaceElevated
                  : colors.warningSubtle,
              color: seriesConfidenceStatus === 'UNAVAILABLE' ? colors.textMuted : colors.warning,
              fontSize: '0.8125rem',
            }}
          >
            <span style={{ fontWeight: 600 }}>
              {seriesConfidenceStatus === 'UNAVAILABLE' ? 'Série indisponível' : 'Série parcial'}:
            </span>
            <span>{seriesConfidenceReason ?? 'cotações históricas parciais no período'}</span>
          </div>
        )}

        {isSeriesLoading && !portfolioSeries ? (
          <div style={{ padding: '1rem 0' }}>
            <Skeleton height={260} />
            <div style={{ textAlign: 'center', marginTop: '12px', color: colors.textSecondary, fontSize: '0.8125rem' }}>
              Carregando série histórica...
            </div>
          </div>
        ) : isSeriesError ? (
          <div style={{ padding: '2rem 1rem', textAlign: 'center', color: colors.negative, fontSize: '0.875rem' }}>
            Não foi possível carregar a série histórica.
          </div>
        ) : hasPortfolioPoints && portfolioSeries ? (
          <PerformanceSeriesChart series={benchmarkSeries ?? portfolioSeries} height={300} />
        ) : (
          <div style={{ padding: '2rem 1rem', textAlign: 'center', color: colors.textSecondary, fontSize: '0.875rem' }}>
            Dados de série temporal indisponíveis para este período.
          </div>
        )}
      </Card>

      {/* Foreign Performance History & Period Analytics (USD) */}
      <ForeignPerformanceHistorySection portfolioId={effectivePortfolioId} />
    </div>
  );
};
