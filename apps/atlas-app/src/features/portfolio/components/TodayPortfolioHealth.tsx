import React from 'react';
import { Card, Badge } from '../../../components/ui';
import { OperationalHealthSummary } from './OperationalHealthSummary';
import { useDecisionBrief } from '../useDecisionBrief';
import type { PortfolioValuationData } from '../types';
import { colors, spacing } from '@atlas/ui';

function CoverageRow({
  label,
  done,
  total,
  percent,
  testId,
}: {
  label: string;
  done?: number;
  total?: number;
  percent?: number | null;
  testId?: string;
}) {
  const computed =
    percent ??
    (total !== undefined && total > 0 && done !== undefined
      ? Math.round((done / total) * 100)
      : null);
  const display = computed === null ? '—' : `${computed}%`;
  const isLow = computed !== null && computed < 100;
  return (
    <div style={{ marginBottom: `${spacing.xs}px` }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.8125rem',
          color: colors.textSecondary,
          marginBottom: '4px',
        }}
      >
        <span>{label}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {done !== undefined && total !== undefined ? `${done}/${total} · ` : ''}
          {display}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={computed ?? 0}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        data-testid={testId}
        style={{
          height: '8px',
          borderRadius: '999px',
          backgroundColor: colors.surfaceElevated,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${computed ?? 0}%`,
            height: '100%',
            borderRadius: '999px',
            backgroundColor: computed === null || isLow ? colors.warning : colors.positive,
            transition: 'width 0.2s ease',
          }}
        />
      </div>
    </div>
  );
}

export const TodayPortfolioHealth: React.FC<{
  valuation: PortfolioValuationData | null;
  portfolioId: string | null;
}> = ({ valuation, portfolioId }) => {
  const { data: brief } = useDecisionBrief(portfolioId);
  const totalPositions = valuation?.summary?.totalPositions ?? 0;
  const valuedPositions = valuation?.summary?.valuedPositions ?? 0;
  const pricePercent =
    totalPositions > 0 ? Math.round((valuedPositions / totalPositions) * 100) : null;
  const fundamentalsPercent = brief?.dataQuality?.fundamentalsCoveragePercent ?? null;
  const newsPercent = brief?.dataQuality?.newsCoveragePercent ?? null;
  const showIncomplete =
    (pricePercent !== null && pricePercent < 100) ||
    (fundamentalsPercent !== null && fundamentalsPercent < 100) ||
    (newsPercent !== null && newsPercent < 100);

  return (
    <Card data-testid="today-portfolio-health" style={{ marginBottom: `${spacing.lg}px` }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: `${spacing.sm}px`,
          marginBottom: `${spacing.sm}px`,
          flexWrap: 'wrap',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: colors.textPrimary }}>
          Qualidade dos dados
        </h3>
        {showIncomplete && <Badge variant="warning">Dados incompletos</Badge>}
      </div>
      <CoverageRow
        label="Preços"
        done={valuedPositions}
        total={totalPositions}
        testId="today-coverage-precos"
      />
      <CoverageRow
        label="Fundamentos"
        percent={fundamentalsPercent}
        testId="today-coverage-fundamentos"
      />
      <CoverageRow label="Notícias" percent={newsPercent} testId="today-coverage-noticias" />
      <div style={{ marginTop: `${spacing.sm}px` }}>
        <OperationalHealthSummary valuation={valuation} />
      </div>
    </Card>
  );
};
