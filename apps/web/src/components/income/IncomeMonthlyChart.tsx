'use client';

import React, { useMemo, useState } from 'react';
import { colors, borderRadius, spacing, formatCurrency } from '@atlas/ui';
import {
  formatDataQualityLabel,
  MONTH_SHORT_PT,
  type MonthlyIncomeBucketDto,
} from '@/api/income';
import { DataQualityBadge } from './DataQualityBadge';

/**
 * Pure visual geometry mapper (ADR-126): converts a canonical decimal string
 * into integer scaled units ONLY for SVG bar heights. Never performs financial
 * arithmetic or alters canonical values.
 */
function decimalStringToScaledUnits(value: string): number {
  const clean = value.startsWith('-') ? value.slice(1) : value;
  const [intPart = '0', fracPart = ''] = clean.split('.');
  const frac = (fracPart + '00').slice(0, 2);
  return Number(intPart) * 100 + Number(frac);
}

export interface IncomeMonthlyChartProps {
  year: number;
  months: readonly MonthlyIncomeBucketDto[];
  currency?: string;
}

export function IncomeMonthlyChart({
  year,
  months,
  currency = 'BRL',
}: IncomeMonthlyChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const width = 760;
  const height = 260;
  const padL = 68;
  const padR = 16;
  const padT = 20;
  const padB = 42;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { maxScaled, bars } = useMemo(() => {
    let maxVal = 0;
    const mapped = months.map((m) => {
      const rec = decimalStringToScaledUnits(m.receivedNet);
      const prov = decimalStringToScaledUnits(m.provisionedNet);
      const total = rec + prov;
      if (total > maxVal) maxVal = total;
      return { bucket: m, rec, prov, total };
    });
    const safeMax = maxVal > 0 ? maxVal : 100;
    return { maxScaled: safeMax, bars: mapped };
  }, [months]);

  const activeBucket = activeIndex !== null ? months[activeIndex] ?? null : null;

  const slotW = bars.length > 0 ? innerW / bars.length : innerW / 12;
  const barW = Math.max(18, Math.min(36, slotW - 14));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.base}px` }}>
      {/* Legend */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: `${spacing.sm}px`,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: `${spacing.base}px`,
            fontSize: '0.75rem',
            color: colors.textSecondary,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              aria-hidden="true"
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '3px',
                backgroundColor: colors.positive,
                display: 'inline-block',
              }}
            />
            Recebido
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              aria-hidden="true"
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '3px',
                backgroundColor: colors.infoSubtle,
                border: `1.5px dashed ${colors.info}`,
                display: 'inline-block',
              }}
            />
            Provisionado (confirmado)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              aria-hidden="true"
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '3px',
                backgroundColor: colors.surfaceElevated,
                border: `1px dotted ${colors.textMuted}`,
                display: 'inline-block',
              }}
            />
            Sem cobertura (não é zero)
          </span>
        </div>

        <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>
          Passe o cursor ou selecione um mês para ver detalhes
        </span>
      </div>

      {/* SVG Chart */}
      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg
          role="img"
          aria-label={`Gráfico de proventos mensais em ${year}, separando valores recebidos, provisionados e meses sem cobertura`}
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', minWidth: '520px', height: 'auto', display: 'block' }}
        >
          <defs>
            <pattern
              id={`atlas-missing-hatch-${year}`}
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke={colors.border}
                strokeWidth="2"
              />
            </pattern>
          </defs>

          {/* Horizontal Grid Lines */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padT + innerH * (1 - ratio);
            const tickScaled = Math.round(maxScaled * ratio);
            const tickStr = `${Math.floor(tickScaled / 100)}.${String(tickScaled % 100).padStart(2, '0')}`;
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={colors.border}
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill={colors.textMuted}
                  fontSize="10"
                >
                  {formatCurrency(tickStr, { currencyCode: currency, decimalPlaces: 0 })}
                </text>
              </g>
            );
          })}

          {/* Month Bars */}
          {bars.map(({ bucket, rec, prov }, idx) => {
            const cx = padL + slotW * idx + slotW / 2;
            const x = cx - barW / 2;
            const baseY = padT + innerH;
            const isMissing =
              bucket.dataQuality === 'INSUFFICIENT_DATA' && rec === 0 && prov === 0;
            const isPartial = bucket.dataQuality === 'PARTIAL';
            const isActive = activeIndex === idx;

            const recH = rec > 0 ? Math.max(4, Math.round((rec / maxScaled) * innerH)) : 0;
            const provH = prov > 0 ? Math.max(4, Math.round((prov / maxScaled) * innerH)) : 0;
            const recY = baseY - recH;
            const provY = recY - provH;

            const monthLabel = MONTH_SHORT_PT[bucket.month - 1] ?? String(bucket.month);

            return (
              <g
                key={bucket.competence}
                data-testid={`monthly-bar-${bucket.competence}`}
                data-quality={bucket.dataQuality}
                tabIndex={0}
                role="button"
                aria-label={`${monthLabel}/${bucket.year}: ${
                  isMissing
                    ? 'Dados insuficientes'
                    : `Recebido ${formatCurrency(bucket.receivedNet, currency)}, Provisionado ${formatCurrency(bucket.provisionedNet, currency)}, Qualidade ${formatDataQualityLabel(bucket.dataQuality)}`
                }`}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex(null)}
                onFocus={() => setActiveIndex(idx)}
                onBlur={() => setActiveIndex(null)}
                onClick={() => setActiveIndex(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveIndex(idx);
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                {/* Hover hit area */}
                <rect
                  x={padL + slotW * idx + 2}
                  y={padT}
                  width={slotW - 4}
                  height={innerH + padB - 4}
                  rx={6}
                  fill={isActive ? colors.surfaceElevated : 'transparent'}
                />

                {isMissing ? (
                  <>
                    {/* Hatched placeholder for uncovered month (never solid zero!) */}
                    <rect
                      x={x}
                      y={baseY - 26}
                      width={barW}
                      height={26}
                      rx={4}
                      fill={`url(#atlas-missing-hatch-${year})`}
                      stroke={colors.border}
                      strokeDasharray="2 2"
                    />
                    <text
                      x={cx}
                      y={baseY - 10}
                      textAnchor="middle"
                      fill={colors.textMuted}
                      fontSize="11"
                      fontWeight="600"
                    >
                      —
                    </text>
                  </>
                ) : (
                  <>
                    {recH > 0 && (
                      <rect
                        x={x}
                        y={recY}
                        width={barW}
                        height={recH}
                        rx={3}
                        fill={colors.positive}
                        fillOpacity={isPartial ? 0.85 : 1}
                      />
                    )}
                    {provH > 0 && (
                      <rect
                        x={x}
                        y={provY}
                        width={barW}
                        height={provH}
                        rx={3}
                        fill={colors.infoSubtle}
                        stroke={colors.info}
                        strokeWidth={1.5}
                        strokeDasharray="4 2"
                      />
                    )}
                    {/* Covered zero baseline indicator */}
                    {bucket.dataQuality === 'COMPLETE' && recH === 0 && provH === 0 && (
                      <line
                        x1={x}
                        y1={baseY - 2}
                        x2={x + barW}
                        y2={baseY - 2}
                        stroke={colors.positive}
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                    )}
                    {/* Subtle partial dot */}
                    {isPartial && (
                      <circle
                        cx={cx}
                        cy={Math.max(padT + 4, (provH > 0 ? provY : recY) - 6)}
                        r={3}
                        fill={colors.warning}
                      />
                    )}
                  </>
                )}

                {/* Month Axis Label */}
                <text
                  x={cx}
                  y={baseY + 18}
                  textAnchor="middle"
                  fill={isActive ? colors.textPrimary : colors.textSecondary}
                  fontSize="11"
                  fontWeight={isActive ? '700' : '500'}
                >
                  {monthLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Tooltip / Inspector Strip */}
      <div
        data-testid="monthly-chart-tooltip"
        aria-live="polite"
        style={{
          padding: `${spacing.sm}px ${spacing.md}px`,
          borderRadius: `${borderRadius.md}px`,
          backgroundColor: colors.surfaceElevated,
          border: `1px solid ${colors.border}`,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: `${spacing.sm}px`,
          minHeight: '44px',
        }}
      >
        {activeBucket ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
              <strong style={{ fontSize: '0.875rem', color: colors.textPrimary }}>
                {MONTH_SHORT_PT[activeBucket.month - 1]}/{activeBucket.year}
              </strong>
              <DataQualityBadge quality={activeBucket.dataQuality} />
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: `${spacing.base}px`,
                fontSize: '0.8125rem',
                color: colors.textSecondary,
              }}
            >
              <span>
                Recebido:{' '}
                <strong style={{ color: colors.textPrimary }}>
                  {activeBucket.dataQuality === 'INSUFFICIENT_DATA' &&
                  activeBucket.receivedNet === '0'
                    ? 'Dados insuficientes'
                    : formatCurrency(activeBucket.receivedNet, currency)}
                </strong>
              </span>
              <span>
                Provisionado:{' '}
                <strong style={{ color: colors.info }}>
                  {formatCurrency(activeBucket.provisionedNet, currency)}
                </strong>
              </span>
            </div>
          </>
        ) : (
          <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            Selecione qualquer mês no gráfico para inspecionar recebido, provisionado e qualidade de cobertura.
          </span>
        )}
      </div>
    </div>
  );
}
