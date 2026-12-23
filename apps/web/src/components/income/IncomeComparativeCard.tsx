'use client';

import React from 'react';
import { colors, borderRadius, spacing, formatCurrency, formatPercentage } from '@atlas/ui';
import {
  formatComparativeReasonCopy,
  type IncomeComparativeMetricDto,
} from '@/api/income';
import { DataQualityBadge } from './DataQualityBadge';

export interface IncomeComparativeCardProps {
  title: string;
  metric: IncomeComparativeMetricDto;
  currency?: string;
}

/**
 * Fail-closed comparative card (APP-26C).
 *
 * When `metric.comparable === false`:
 * - NEVER renders a percentage or positive/negative arrow.
 * - Renders "Comparação indisponível" + plain-language reason copy.
 */
export function IncomeComparativeCard({
  title,
  metric,
  currency = 'BRL',
}: IncomeComparativeCardProps) {
  const isComparable = metric.comparable && metric.deltaPercent !== null;
  const isPositive = isComparable && !metric.deltaPercent!.startsWith('-') && metric.deltaPercent !== '0.00';
  const isNegative = isComparable && metric.deltaPercent!.startsWith('-');

  return (
    <div
      data-testid={`comparative-card-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      style={{
        backgroundColor: colors.surface,
        border: `1px solid ${colors.border}`,
        borderRadius: `${borderRadius.lg}px`,
        padding: `${spacing.base}px`,
        display: 'flex',
        flexDirection: 'column',
        gap: `${spacing.sm}px`,
        flex: 1,
        minWidth: '240px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: `${spacing.sm}px`,
        }}
      >
        <span style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>
          {title}
        </span>
        <DataQualityBadge quality={metric.dataQuality} />
      </div>

      <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
        {metric.currentPeriod} vs. {metric.priorPeriod}
      </div>

      {isComparable ? (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: `${spacing.sm}px` }}>
          <span
            style={{
              fontSize: '1.25rem',
              fontWeight: 700,
              color: isPositive
                ? colors.positive
                : isNegative
                  ? colors.negative
                  : colors.textPrimary,
            }}
          >
            {isPositive ? '↑ ' : isNegative ? '↓ ' : ''}
            {formatPercentage(metric.deltaPercent, { showSign: true })}
          </span>
          <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            ({formatCurrency(metric.deltaNet, currency)})
          </span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span
            style={{
              fontSize: '0.9375rem',
              fontWeight: 600,
              color: colors.textSecondary,
            }}
          >
            Comparação indisponível
          </span>
          <span style={{ fontSize: '0.75rem', color: colors.textMuted, lineHeight: 1.4 }}>
            {formatComparativeReasonCopy(metric.reason, metric.note)}
          </span>
        </div>
      )}
    </div>
  );
}
