/**
 * APP-26E-HV01-R1 — Desktop monthly chart (converged with APP-26C web semantics).
 * Grouped bars: Recebido (solid) vs Provisionado (dashed), hatched placeholder
 * for months WITHOUT coverage (never a solid zero), covered-zero baseline,
 * pt-BR month axis, money Y scale, keyboard-focusable tooltip strip.
 * Visual geometry only: decimal strings are scaled to integer units for bar
 * heights exactly like the validated web chart (ADR-126) — no financial math,
 * no totals derived in the client.
 */
import { useMemo, useState } from 'react';
import { colors, borderRadius, spacing, formatCurrency } from '@atlas/ui';
import type { IncomeMonthDto } from '../types';
import { formatCompetencePt, formatDataQualityLabel, MONTH_SHORT_PT } from '../labels';

/** Pure visual geometry mapper: canonical decimal string -> scaled integer units. */
function decimalStringToScaledUnits(value: string): number {
  const clean = value.startsWith('-') ? value.slice(1) : value;
  const [intPart = '0', fracPart = ''] = clean.split('.');
  const frac = (fracPart + '00').slice(0, 2);
  return Number(intPart) * 100 + Number(frac);
}

export interface IncomeMonthlyChartDesktopProps {
  year: number;
  months: readonly IncomeMonthDto[];
  currency?: string;
}

export function IncomeMonthlyChartDesktop({
  year,
  months,
  currency = 'BRL',
}: IncomeMonthlyChartDesktopProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const width = 900;
  const height = 252; // APP-26E-HV01-R2: ~16% shorter than R1 (better dashboard density)
  const padL = 76;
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
      if (rec > maxVal) maxVal = rec;
      if (prov > maxVal) maxVal = prov;
      return { bucket: m, rec, prov };
    });
    return { maxScaled: maxVal > 0 ? maxVal : 10000, bars: mapped };
  }, [months]);

  const activeBucket = activeIndex !== null ? months[activeIndex] ?? null : null;
  const slotW = bars.length > 0 ? innerW / bars.length : innerW / 12;
  const barW = Math.max(10, Math.min(24, slotW / 2 - 8));

  const hatchId = `atlas-desktop-missing-hatch-${year}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.base }}>
      {/* Legend */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          fontSize: '0.75rem',
          color: colors.textSecondary,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.base }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span aria-hidden="true" style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: colors.positive, display: 'inline-block' }} />
            Recebido
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span aria-hidden="true" style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: colors.infoSubtle, border: `1.5px dashed ${colors.info}`, display: 'inline-block' }} />
            Provisionado (confirmado)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span aria-hidden="true" style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: colors.surfaceElevated, border: `1px dotted ${colors.textMuted}`, display: 'inline-block' }} />
            Sem cobertura (não é zero)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span aria-hidden="true" style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: colors.warning, display: 'inline-block' }} />
            Cobertura parcial
          </span>
        </div>
        <span style={{ color: colors.textMuted }}>Passe o cursor ou selecione um mês para ver detalhes</span>
      </div>

      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg
          role="img"
          aria-label={`Gráfico de proventos mensais em ${year}, separando valores recebidos, provisionados e meses sem cobertura`}
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', minWidth: '640px', height: 'auto', display: 'block' }}
        >
          <defs>
            <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke={colors.border} strokeWidth="2" />
            </pattern>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padT + innerH * (1 - ratio);
            const tickScaled = Math.round(maxScaled * ratio);
            const tickStr = `${Math.floor(tickScaled / 100)}.${String(tickScaled % 100).padStart(2, '0')}`;
            return (
              <g key={ratio}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke={colors.border} strokeDasharray={ratio === 0 ? undefined : '3 3'} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fill={colors.textMuted} fontSize="10">
                  {formatCurrency(tickStr, { currencyCode: currency, decimalPlaces: 0 })}
                </text>
              </g>
            );
          })}

          {bars.map(({ bucket, rec, prov }, idx) => {
            const cx = padL + slotW * idx + slotW / 2;
            const recX = cx - barW - 2;
            const provX = cx + 2;
            const baseY = padT + innerH;
            const isMissing = bucket.dataQuality === 'INSUFFICIENT_DATA' && rec === 0 && prov === 0;
            const isPartial = bucket.dataQuality === 'PARTIAL';
            const isActive = activeIndex === idx;
            const recH = rec > 0 ? Math.max(4, Math.round((rec / maxScaled) * innerH)) : 0;
            const provH = prov > 0 ? Math.max(4, Math.round((prov / maxScaled) * innerH)) : 0;
            const monthLabel = MONTH_SHORT_PT[bucket.month - 1] ?? String(bucket.month);
            const label = `${monthLabel}/${bucket.year}: ${
              isMissing
                ? `Dados insuficientes (sem cobertura)`
                : `Recebido ${formatCurrency(bucket.receivedNet, currency)}, Provisionado ${formatCurrency(bucket.provisionedNet, currency)}, Qualidade ${formatDataQualityLabel(bucket.dataQuality)}`
            }`;
            return (
              <g
                key={bucket.competence}
                data-testid={`desktop-monthly-bar-${bucket.competence}`}
                data-quality={bucket.dataQuality}
                tabIndex={0}
                role="button"
                aria-label={label}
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
                <rect x={padL + slotW * idx + 2} y={padT} width={slotW - 4} height={innerH + padB - 4} rx={6} fill={isActive ? colors.surfaceElevated : 'transparent'} />
                {isMissing ? (
                  <>
                    <rect x={cx - barW} y={baseY - 28} width={barW * 2} height={28} rx={4} fill={`url(#${hatchId})`} stroke={colors.border} strokeDasharray="2 2" />
                    <text x={cx} y={baseY - 11} textAnchor="middle" fill={colors.textMuted} fontSize="12" fontWeight="600">—</text>
                  </>
                ) : (
                  <>
                    {recH > 0 && (
                      <rect x={recX} y={baseY - recH} width={barW} height={recH} rx={3} fill={colors.positive} fillOpacity={isPartial ? 0.85 : 1} />
                    )}
                    {provH > 0 && (
                      <rect x={provX} y={baseY - provH} width={barW} height={provH} rx={3} fill={colors.infoSubtle} stroke={colors.info} strokeWidth={1.5} strokeDasharray="4 2" />
                    )}
                    {bucket.dataQuality === 'COMPLETE' && recH === 0 && provH === 0 && (
                      <line x1={recX} y1={baseY - 2} x2={provX + barW} y2={baseY - 2} stroke={colors.positive} strokeWidth={3} strokeLinecap="round" />
                    )}
                    {isPartial && (
                      <circle cx={cx} cy={Math.max(padT + 4, baseY - Math.max(recH, provH) - 8)} r={3} fill={colors.warning} />
                    )}
                  </>
                )}
                <text x={cx} y={baseY + 18} textAnchor="middle" fill={isActive ? colors.textPrimary : colors.textSecondary} fontSize="11" fontWeight={isActive ? '700' : '500'}>
                  {monthLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Tooltip / inspector strip */}
      <div
        data-testid="desktop-monthly-chart-tooltip"
        aria-live="polite"
        style={{
          padding: `${spacing.sm}px ${spacing.md}px`,
          borderRadius: borderRadius.md,
          backgroundColor: colors.surfaceElevated,
          border: `1px solid ${colors.border}`,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          minHeight: '44px',
        }}
      >
        {activeBucket ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
              <strong style={{ fontSize: '0.875rem', color: colors.textPrimary }}>
                {formatCompetencePt(activeBucket.competence)}
              </strong>
              <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>{formatDataQualityLabel(activeBucket.dataQuality)}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.base, fontSize: '0.8125rem', color: colors.textSecondary }}>
              <span>
                Recebido:{' '}
                <strong style={{ color: colors.textPrimary }}>
                  {activeBucket.dataQuality === 'INSUFFICIENT_DATA' && activeBucket.receivedNet === '0'
                    ? 'Dados insuficientes'
                    : formatCurrency(activeBucket.receivedNet, currency)}
                </strong>
              </span>
              <span>
                Provisionado:{' '}
                <strong style={{ color: colors.info }}>{formatCurrency(activeBucket.provisionedNet, currency)}</strong>
              </span>
              <span>
                Eventos: <strong style={{ color: colors.textPrimary }}>{activeBucket.received.eventCount + activeBucket.provisioned.eventCount}</strong>
              </span>
            </div>
          </>
        ) : (
          <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            Selecione qualquer mês no gráfico para inspecionar recebido, provisionado e qualidade de cobertura.
          </span>
        )}
      </div>

      {/* Accessible tabular alternative */}
      <details>
        <summary style={{ fontSize: '0.8rem', color: colors.textSecondary, cursor: 'pointer', minHeight: '44px' }}>
          Ver dados de {year} em tabela
        </summary>
        <div style={{ overflowX: 'auto', marginTop: spacing.sm }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${colors.border}`, color: colors.textSecondary, textAlign: 'left' }}>
                <th style={{ padding: '6px 8px' }}>Mês</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>Recebido</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>Provisionado</th>
                <th style={{ padding: '6px 8px' }}>Qualidade</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.competence} style={{ borderBottom: `1px solid ${colors.border}` }}>
                  <td style={{ padding: '6px 8px' }}>{formatCompetencePt(m.competence)}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                    {m.dataQuality === 'INSUFFICIENT_DATA' && m.receivedNet === '0' ? '—' : formatCurrency(m.receivedNet, currency)}
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'right' }}>{formatCurrency(m.provisionedNet, currency)}</td>
                  <td style={{ padding: '6px 8px' }}>{formatDataQualityLabel(m.dataQuality)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
