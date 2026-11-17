import React from 'react';
import { Card, Badge } from '../../../components/ui';
import { OperationalHealthSummary } from './OperationalHealthSummary';
import type { PortfolioValuationData } from '../types';
import { colors, spacing } from '@atlas/ui';

function CoverageBar({ label, done, total }: { label: string; done: number; total: number }) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 100;
  const isLow = total > 0 && done < total;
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
          {done}/{total} · {percent}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        data-testid={`today-coverage-${label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}`}
        style={{
          height: '8px',
          borderRadius: '999px',
          backgroundColor: colors.surfaceElevated,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${percent}%`,
            height: '100%',
            borderRadius: '999px',
            backgroundColor: isLow ? colors.warning : colors.positive,
            transition: 'width 0.2s ease',
          }}
        />
      </div>
    </div>
  );
}

export const TodayPortfolioHealth: React.FC<{ valuation: PortfolioValuationData | null }> = ({
  valuation,
}) => {
  const totalPositions = valuation?.summary?.totalPositions ?? 0;
  const valuedPositions = valuation?.summary?.valuedPositions ?? 0;
  const showIncomplete = totalPositions > 0 && valuedPositions < totalPositions;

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
          Situação da carteira
        </h3>
        {showIncomplete && <Badge variant="warning">Dados incompletos</Badge>}
      </div>
      <CoverageBar label="Preços" done={valuedPositions} total={totalPositions} />
      <div style={{ marginTop: `${spacing.sm}px` }}>
        <OperationalHealthSummary valuation={valuation} />
      </div>
    </Card>
  );
};
