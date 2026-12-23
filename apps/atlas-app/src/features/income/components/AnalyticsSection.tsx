/**
 * APP-26F / HV01-R1 — Desktop income analytics workspace (read-only).
 * All financial values come from canonical analytics endpoints (server
 * Decimal.js aggregation). The client only formats and scales visuals:
 * Number() conversions below are used EXCLUSIVELY for bar/line geometry
 * and progress-bar widths — never for financial totals, shares or goal
 * arithmetic (server-computed or server-provided strings).
 * Coverage semantics (F11): insufficient coverage is never rendered as a
 * proven zero — received values are null in the contract and shown as
 * "Dados insuficientes"/"Nenhum registro observado" accordingly.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { colors, borderRadius, spacing, formatCurrency, formatPercentage } from '@atlas/ui';
import { Badge, Button, Card, Input, Modal, Select } from '../../../components/ui';
import { incomeApi, type IncomeAnalyticsParams } from '../api';
import {
  useEconomicAnalytics,
  useEconomicAssetDetail,
  useEconomicAssets,
  useIncomeAnalyticsAssetDetail,
  useIncomeAnalyticsCalendar,
  useIncomeAnalyticsComposition,
  useIncomeAnalyticsRanking,
  useIncomeAnalyticsSummary,
  useIncomeAnalyticsTimeline,
  usePendingMarketQuotes,
  useTaxonomyQuality,
  useIncomeCoverage,
} from '../hooks';
import type { AnalyticsMonthDto, AnalyticsRankingRowDto } from '../types';
import {
  formatCivilDateBr,
  formatCompetencePt,
  formatDataQualityLabel,
  formatDecimalBr,
  formatIncomeTypeLabel,
  MONTH_SHORT_PT,
} from '../labels';

function money(v: string | null | undefined, currency = 'BRL'): string {
  if (v === null || v === undefined) return '—';
  return formatCurrency(v, currency);
}
function pct(v: string | null | undefined): string {
  if (v === null || v === undefined) return '—';
  return formatPercentage(v);
}
function scaledUnits(value: string): number {
  const clean = value.startsWith('-') ? value.slice(1) : value;
  const [intPart = '0', fracPart = ''] = clean.split('.');
  const frac = (fracPart + '00').slice(0, 2);
  return Number(intPart) * 100 + Number(frac);
}
function qualityVariant(q: string): 'positive' | 'warning' | 'neutral' {
  return q === 'COMPLETE' ? 'positive' : q === 'PARTIAL' ? 'warning' : 'neutral';
}
const CLASS_LABELS: Record<string, string> = {
  STOCK: 'Ações', FII: 'Fundos imobiliários', FIAGRO: 'FIAGROs', FI_INFRA: 'FI-Infra — Fundos de Infraestrutura', ETF: 'ETFs', BDR: 'BDRs',
  FIXED_INCOME: 'Renda fixa', TREASURY: 'Tesouro', FUND: 'Fundos', CASH: 'Caixa',
  NOT_CLASSIFIED: 'Não classificados',
};
const classLabel = (k: string) => CLASS_LABELS[k] ?? k;

function KpiCard({ label, value, hint, testId, quality, tooltip }: { label: string; value: string; hint?: string; testId: string; quality?: string; tooltip?: string }) {
  return (
    <Card style={{ padding: spacing.md, minWidth: 0, height: '100%' }} data-testid={testId}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: colors.textSecondary }} title={tooltip}>{label}</span>
        {quality && <Badge variant={qualityVariant(quality)}>{formatDataQualityLabel(quality)}</Badge>}
      </div>
      <div style={{ fontSize: '1.4rem', fontWeight: 700, color: colors.textPrimary, marginTop: '6px' }}>{value}</div>
      {hint && <div style={{ fontSize: '0.75rem', color: colors.textSecondary, marginTop: '4px', lineHeight: 1.35 }}>{hint}</div>}
    </Card>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: colors.textPrimary, margin: `${spacing.lg}px 0 ${spacing.sm}px` }}>{children}</h2>;
}

/** Professional monthly bars: money Y-axis, hatch for insufficient, inspector strip (F02). */
function MonthlyBars({ months, currency }: { months: readonly AnalyticsMonthDto[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = useMemo(() => Math.max(0, ...months.map((m) => scaledUnits(m.receivedNet))), [months]);
  const safeMax = max > 0 ? max : 10000;
  if (!months.length) return <p style={{ color: colors.textSecondary }}>Sem meses no período.</p>;
  const activeMonth = active !== null ? months[active] : null;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div>
      <div style={{ display: 'flex', gap: '8px', fontSize: '0.72rem', color: colors.textSecondary, flexWrap: 'wrap', marginBottom: spacing.sm }}>
        <span><span aria-hidden="true" style={{ display: 'inline-block', width: '12px', height: '12px', backgroundColor: colors.positive, borderRadius: '3px', marginRight: '4px' }} />Recebido</span>
        <span><span aria-hidden="true" style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', backgroundColor: colors.warning, marginRight: '4px' }} />Cobertura parcial</span>
        <span><span aria-hidden="true" style={{ display: 'inline-block', width: '12px', height: '12px', border: `1px dashed ${colors.border}`, borderRadius: '3px', marginRight: '4px' }} />Sem cobertura (não é zero)</span>
      </div>
      <div style={{ display: 'flex', gap: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: 170, paddingBottom: 22, width: 74, flexShrink: 0 }}>
          {[...ticks].reverse().map((r) => {
            const scaled = Math.round(safeMax * r);
            const tickStr = `${Math.floor(scaled / 100)}.${String(scaled % 100).padStart(2, '0')}`;
            return (
              <span key={r} style={{ fontSize: '0.68rem', color: colors.textMuted, textAlign: 'right' }}>
                {formatCurrency(tickStr, { currencyCode: currency, decimalPlaces: 0 })}
              </span>
            );
          })}
        </div>
        <div style={{ flex: 1, minWidth: 0, overflowX: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: 170, borderBottom: `1px solid ${colors.border}`, minWidth: `${months.length * 34}px` }} role="img" aria-label="Recebimentos por mês no período selecionado">
            {months.map((m, i) => {
              const v = scaledUnits(m.receivedNet);
              const insufficient = m.dataQuality === 'INSUFFICIENT_DATA';
              const h = insufficient ? 14 : Math.max(v > 0 ? 4 : 0, Math.round((v / safeMax) * 150));
              const label = `${formatCompetencePt(m.competence)}: ${insufficient ? 'Dados insuficientes (sem cobertura)' : `Recebido ${money(m.receivedNet, currency)}`}, ${m.paymentCount} pagamento(s), qualidade ${formatDataQualityLabel(m.dataQuality)}`;
              return (
                <div
                  key={m.competence}
                  tabIndex={0}
                  role="button"
                  aria-label={label}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                  style={{ flex: '1 0 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', cursor: 'pointer', outline: 'none', position: 'relative' }}
                >
                  <div
                    style={{
                      width: '70%',
                      height: h,
                      backgroundColor: insufficient
                        ? 'transparent'
                        : active === i
                          ? colors.positive
                          : colors.positive,
                      backgroundImage: insufficient
                        ? 'repeating-linear-gradient(45deg, transparent, transparent 3px, rgba(148,163,184,0.35) 3px, rgba(148,163,184,0.35) 5px)'
                        : undefined,
                      border: insufficient ? `1px dashed ${colors.border}` : 'none',
                      borderRadius: 3,
                      opacity: m.dataQuality === 'PARTIAL' ? 0.85 : 1,
                      position: 'relative',
                    }}
                  >
                    {m.dataQuality === 'PARTIAL' && v > 0 && (
                      <span aria-hidden="true" style={{ position: 'absolute', top: -8, left: '50%', marginLeft: -4, width: 8, height: 8, borderRadius: '50%', backgroundColor: colors.warning }} />
                    )}
                    {insufficient && (
                      <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.textMuted, fontSize: '0.7rem' }}>—</span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.6rem', color: active === i ? colors.textPrimary : colors.textSecondary, marginTop: 4, whiteSpace: 'nowrap', fontWeight: active === i ? 700 : 400 }}>
                    {MONTH_SHORT_PT[Number(m.competence.slice(5, 7)) - 1]}/{m.competence.slice(2, 4)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div
        data-testid="analytics-monthly-inspector"
        aria-live="polite"
        style={{
          display: 'flex', flexWrap: 'wrap', gap: spacing.base, alignItems: 'center',
          backgroundColor: colors.surfaceElevated, border: `1px solid ${colors.border}`, borderRadius: borderRadius.md,
          padding: `${spacing.sm}px ${spacing.md}px`, marginTop: spacing.sm, minHeight: '44px', fontSize: '0.82rem', color: colors.textSecondary,
        }}
      >
        {activeMonth ? (
          <>
            <strong style={{ color: colors.textPrimary }}>{formatCompetencePt(activeMonth.competence)}</strong>
            <span>Recebido: <strong style={{ color: colors.textPrimary }}>{activeMonth.dataQuality === 'INSUFFICIENT_DATA' ? 'Dados insuficientes' : money(activeMonth.receivedNet, currency)}</strong></span>
            <span>Acumulado registrado: <strong style={{ color: colors.textPrimary }}>{money(activeMonth.cumulativeReceivedNet, currency)}</strong></span>
            <span>Pagamentos: {activeMonth.paymentCount}</span>
            <Badge variant={qualityVariant(activeMonth.dataQuality)}>{formatDataQualityLabel(activeMonth.dataQuality)}</Badge>
          </>
        ) : (
          <span>Selecione um mês para inspecionar valor, pagamentos e cobertura.</span>
        )}
      </div>
      <details>
        <summary style={{ fontSize: '0.8rem', color: colors.textSecondary, cursor: 'pointer', minHeight: '44px' }}>Ver evolução mensal e acumulada em tabela</summary>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem' }}>
                <th style={{ padding: '6px 8px' }}>Mês</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>Recebido</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>Acumulado registrado</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>Pagamentos</th>
                <th style={{ padding: '6px 8px' }}>Qualidade</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.competence} style={{ borderBottom: `1px solid ${colors.border}` }}>
                  <td style={{ padding: '6px 8px' }}>{formatCompetencePt(m.competence)}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right' }}>{m.dataQuality === 'INSUFFICIENT_DATA' ? 'Dados insuficientes' : money(m.receivedNet, currency)}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(m.cumulativeReceivedNet, currency)}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right' }}>{m.paymentCount}</td>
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

function CumulativeLine({ months, currency }: { months: readonly AnalyticsMonthDto[]; currency: string }) {
  const max = useMemo(() => Math.max(1, ...months.map((m) => scaledUnits(m.cumulativeReceivedNet))), [months]);
  if (!months.length) return <p style={{ color: colors.textSecondary }}>Sem meses no período.</p>;
  const W = 720;
  const H = 180;
  const padL = 74;
  const padR = 12;
  const padT = 12;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const x = (i: number) => padL + (months.length <= 1 ? innerW / 2 : (i / (months.length - 1)) * innerW);
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const points = months.map((m, i) => `${x(i)},${y(scaledUnits(m.cumulativeReceivedNet))}`).join(' ');
  const tickVals = [0, 0.5, 1].map((r) => {
    const scaled = Math.round(max * r);
    return `${Math.floor(scaled / 100)}.${String(scaled % 100).padStart(2, '0')}`;
  });
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block', minWidth: '520px' }} role="img" aria-label="Renda acumulada registrada por mês">
        {[0, 0.5, 1].map((r, i) => (
          <g key={r}>
            <line x1={padL} y1={padT + innerH * (1 - r)} x2={W - padR} y2={padT + innerH * (1 - r)} stroke={colors.border} strokeDasharray={r === 1 ? undefined : '3 3'} />
            <text x={padL - 8} y={padT + innerH * (1 - r) + 4} textAnchor="end" fill={colors.textMuted} fontSize="10">
              {formatCurrency(tickVals[i]!, { currencyCode: currency, decimalPlaces: 0 })}
            </text>
          </g>
        ))}
        <polyline points={points} fill="none" stroke={colors.accent} strokeWidth="2.5" />
        {months.map((m, i) => (
          <g key={m.competence}>
            <circle cx={x(i)} cy={y(scaledUnits(m.cumulativeReceivedNet))} r="4" fill={m.dataQuality === 'INSUFFICIENT_DATA' ? colors.surface : colors.accent} stroke={colors.accent} strokeWidth="1.5" strokeDasharray={m.dataQuality === 'INSUFFICIENT_DATA' ? '2 2' : undefined}>
              <title>{`${formatCompetencePt(m.competence)}: acumulado registrado ${money(m.cumulativeReceivedNet, currency)} (${formatDataQualityLabel(m.dataQuality)})`}</title>
            </circle>
            {i % Math.ceil(months.length / 8 || 1) === 0 && (
              <text x={x(i)} y={H - 12} textAnchor="middle" fill={colors.textSecondary} fontSize="10">
                {MONTH_SHORT_PT[Number(m.competence.slice(5, 7)) - 1]}/{m.competence.slice(2, 4)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <p style={{ fontSize: '0.78rem', color: colors.textMuted, margin: '4px 0 0' }}>
        Série acumulada **registrada**: meses sem cobertura (pontos tracejados) não foram interpolados como zero nem como crescimento — o acumulado conhecido é mantido e sinalizado.
      </p>
    </div>
  );
}

export const AnalyticsSection: React.FC<{
  portfolioId: string;
  onViewAssetHistory: (ticker: string) => void;
}> = ({ portfolioId, onViewAssetHistory }) => {
  const currentYear = new Date().getFullYear();
  const [preset, setPreset] = useState('currentYear');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [currency, setCurrency] = useState('BRL');
  const [goalInput, setGoalInput] = useState('1000');
  const [rateInput, setRateInput] = useState('');
  const [calendarYear, setCalendarYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [rankSearch, setRankSearch] = useState('');
  const [rankTop, setRankTop] = useState('10');
  const [rankSort, setRankSort] = useState<'value' | 'count'>('value');
  const [rankClass, setRankClass] = useState('');
  const [rankView, setRankView] = useState<'table' | 'chart' | 'both'>('both');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [heatSearch, setHeatSearch] = useState('');
  const [heatClass, setHeatClass] = useState('');
  const [heatShowAll, setHeatShowAll] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ ticker: string; competence: string } | null>(null);
  const [activeSection, setActiveSection] = useState('resumo');

  // APP-26H/G08 — internal section navigation (anchors within the tab; no new routes/queries).
  const ANALYTICS_SECTIONS = [
    { id: 'resumo', label: 'Resumo' },
    { id: 'evolucao', label: 'Evolução' },
    { id: 'pagadores', label: 'Pagadores' },
    { id: 'composicao', label: 'Composição' },
    { id: 'regularidade', label: 'Regularidade' },
    { id: 'rendimentos', label: 'Rendimentos' },
    { id: 'metas', label: 'Metas' },
    { id: 'calendario', label: 'Calendário' },
  ] as const;
  useEffect(() => {
    const main = document.querySelector('[data-testid="main-content"]');
    if (!main) return;
    const onScroll = () => {
      const mainTop = main.getBoundingClientRect().top;
      let current = 'resumo';
      for (const sec of ANALYTICS_SECTIONS) {
        const el = document.getElementById(`analytics-sec-${sec.id}`);
        if (el && el.getBoundingClientRect().top <= mainTop + 180) current = sec.id;
      }
      setActiveSection(current);
    };
    main.addEventListener('scroll', onScroll, { passive: true });
    return () => main.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goalDecimal = /^\d+(\.\d+)?$/.test(goalInput.trim()) ? goalInput.trim() : null;
  const goalInvalid = goalInput.trim() !== '' && goalDecimal === null;
  const goalNonPositive = goalDecimal !== null && /^0+(\.0+)?$/.test(goalDecimal);
  const rateDecimal = /^\d+(\.\d+)?$/.test(rateInput.trim()) ? rateInput.trim() : null;
  const rateInvalid = rateInput.trim() !== '' && rateDecimal === null;
  const rateZero = rateDecimal !== null && /^0+(\.0+)?$/.test(rateDecimal);

  const params: IncomeAnalyticsParams = {
    currency,
    preset,
    from: preset === 'custom' ? from || undefined : undefined,
    to: preset === 'custom' ? to || undefined : undefined,
    calendarYear,
    goalMonthlyNet: goalDecimal && !goalNonPositive ? goalDecimal : null,
    hypotheticalRatePercent: rateDecimal,
  };

  const summary = useIncomeAnalyticsSummary(portfolioId, params);
  const timeline = useIncomeAnalyticsTimeline(portfolioId, params);
  const rankingQ = useIncomeAnalyticsRanking(portfolioId, params);
  const compositionQ = useIncomeAnalyticsComposition(portfolioId, params);
  const calendarQ = useIncomeAnalyticsCalendar(portfolioId, params);
  const assetDetailQ = useIncomeAnalyticsAssetDetail(portfolioId, selectedAssetId, params);
  const economicQ = useEconomicAnalytics(portfolioId, params);
  const economicAssetsQ = useEconomicAssets(portfolioId, params);
  const economicDetailQ = useEconomicAssetDetail(portfolioId, selectedAssetId, params);
  const pendingQ = usePendingMarketQuotes(portfolioId);
  const taxonomyQ = useTaxonomyQuality(portfolioId, params.referenceDate);
  const coverageQ = useIncomeCoverage(portfolioId, params);
  const [taxPeriod, setTaxPeriod] = useState('ALL');
  const [taxView, setTaxView] = useState<'applied' | 'simulated'>('applied');
  const [pendingReason, setPendingReason] = useState('');
  const [ecoSearch, setEcoSearch] = useState('');
  const [ecoClass, setEcoClass] = useState('');
  const [ecoPosition, setEcoPosition] = useState('');
  const [ecoQuality, setEcoQuality] = useState('');
  const [ecoSort, setEcoSort] = useState<'yoc' | 'dy' | 'ttm' | 'marketValue' | 'totalCost' | 'ticker'>('ttm');
  const [ecoSortDir, setEcoSortDir] = useState<'desc' | 'asc'>('desc');
  const ecoRows = useMemo(() => {
    let rows = [...(economicAssetsQ.data?.rows ?? [])];
    const search = ecoSearch.trim().toLowerCase();
    if (search) rows = rows.filter((r) => r.ticker.toLowerCase().includes(search));
    if (ecoClass) rows = rows.filter((r) => r.assetClass === ecoClass);
    if (ecoPosition === 'OPEN') rows = rows.filter((r) => r.positionStatus === 'OPEN');
    if (ecoPosition === 'CLOSED') rows = rows.filter((r) => r.positionStatus !== 'OPEN');
    if (ecoQuality === 'COST_UNKNOWN') rows = rows.filter((r) => r.gapReasons?.includes('COST_UNKNOWN'));
    else if (ecoQuality === 'NO_QUOTE') rows = rows.filter((r) => r.quoteFreshness === 'MISSING');
    else if (ecoQuality === 'QUOTE_FRESH') rows = rows.filter((r) => r.quoteFreshness === 'FRESH');
    else if (ecoQuality === 'QUOTE_STALE') rows = rows.filter((r) => r.quoteFreshness === 'STALE');
    else if (ecoQuality === 'QUOTE_UNPROVEN') rows = rows.filter((r) => r.gapReasons?.includes('QUOTE_FRESHNESS_UNPROVEN'));
    else if (ecoQuality === 'QUOTE_INCONSISTENT') rows = rows.filter((r) => r.quoteFreshness === 'INVALID' || r.quoteFreshness === 'FUTURE_DATED');
    else if (ecoQuality === 'PER_UNIT') rows = rows.filter((r) => r.gapReasons?.includes('PER_UNIT_NOT_PROVEN'));
    else if (ecoQuality === 'CORPORATE_PENDING') rows = rows.filter((r) => r.gapReasons?.includes('CORPORATE_PENDING'));
    else if (ecoQuality === 'CLASSIFICATION_UNKNOWN') rows = rows.filter((r) => r.gapReasons?.includes('CLASSIFICATION_UNKNOWN'));
    else if (ecoQuality === 'YOC_UNAVAILABLE') rows = rows.filter((r) => r.yieldOnCost.valuePercent === null);
    else if (ecoQuality === 'DY_UNAVAILABLE') rows = rows.filter((r) => r.dividendYield.valuePercent === null);
    const num = (v: string | null) => (v === null ? null : Number(v.replace('.', '').replace(',', '.')));
    const keyOf = (r: (typeof rows)[number]): number | null =>
      ecoSort === 'yoc' ? num(r.yieldOnCost.valuePercent) : ecoSort === 'dy' ? num(r.dividendYield.valuePercent) : ecoSort === 'marketValue' ? num(r.marketValue) : ecoSort === 'totalCost' ? num(r.totalCost) : ecoSort === 'ticker' ? null : num(r.ttmReceivedNet);
    rows.sort((a, b) => {
      if (ecoSort === 'ticker') return ecoSortDir === 'asc' ? (a.ticker < b.ticker ? -1 : 1) : a.ticker < b.ticker ? 1 : -1;
      const ka = keyOf(a);
      const kb = keyOf(b);
      if (ka === null && kb === null) return a.ticker < b.ticker ? -1 : 1;
      if (ka === null) return 1; // unavailable always last, both directions
      if (kb === null) return -1;
      return ecoSortDir === 'asc' ? ka - kb || (a.ticker < b.ticker ? -1 : 1) : kb - ka || (a.ticker < b.ticker ? -1 : 1);
    });
    return rows;
  }, [economicAssetsQ.data, ecoSearch, ecoClass, ecoPosition, ecoSort, ecoQuality, ecoSortDir]);
  const ecoClasses = useMemo(() => [...new Set((economicAssetsQ.data?.rows ?? []).map((r) => r.assetClass))].sort(), [economicAssetsQ.data]);

  const s = summary.data;
  const isLoading = summary.isLoading || timeline.isLoading;
  const firstError = summary.error ?? timeline.error ?? rankingQ.error ?? compositionQ.error ?? calendarQ.error;

  const rankClasses = useMemo(
    () => [...new Set((rankingQ.data?.ranking ?? []).map((r) => r.assetClass))].sort(),
    [rankingQ.data],
  );
  const rankRows: AnalyticsRankingRowDto[] = useMemo(() => {
    let rows = [...(rankingQ.data?.ranking ?? [])];
    const search = rankSearch.trim().toLowerCase();
    if (search) rows = rows.filter((r) => r.ticker.toLowerCase().includes(search));
    if (rankClass) rows = rows.filter((r) => r.assetClass === rankClass);
    if (rankSort === 'count') rows.sort((a, b) => b.paymentCount - a.paymentCount);
    if (rankTop !== 'all') rows = rows.slice(0, Number(rankTop));
    return rows;
  }, [rankingQ.data, rankSearch, rankSort, rankTop, rankClass]);

  const rangeInvalid = preset === 'custom' && !!from && !!to && from > to;
  const cal = calendarQ.data?.calendar;
  const selectedCalMonth = cal?.months.find((m) => m.competence === selectedMonth) ?? null;
  const detail = assetDetailQ.data?.assetDetail ?? null;

  const heatRows = useMemo(() => {
    const all = rankingQ.data?.regularityHeatmap.rows ?? [];
    let rows = all;
    const search = heatSearch.trim().toLowerCase();
    if (search) rows = rows.filter((r) => r.ticker.toLowerCase().includes(search));
    if (heatClass) rows = rows.filter((r) => r.assetClass === heatClass);
    return heatShowAll ? rows : rows.slice(0, 15);
  }, [rankingQ.data, heatSearch, heatClass, heatShowAll]);
  const heatFilteredCount = useMemo(() => {
    let rows = rankingQ.data?.regularityHeatmap.rows ?? [];
    const search = heatSearch.trim().toLowerCase();
    if (search) rows = rows.filter((r) => r.ticker.toLowerCase().includes(search));
    if (heatClass) rows = rows.filter((r) => r.assetClass === heatClass);
    return rows.length;
  }, [rankingQ.data, heatSearch, heatClass]);
  const selectedCellData = useMemo(() => {
    if (!selectedCell) return null;
    const row = rankingQ.data?.regularityHeatmap.rows.find((r) => r.ticker === selectedCell.ticker);
    const cell = row?.cells.find((c) => c.competence === selectedCell.competence);
    return row && cell ? { row, cell } : null;
  }, [rankingQ.data, selectedCell]);

  const handleExport = async () => {
    setExportBusy(true);
    setExportError(null);
    try {
      await incomeApi.exportAnalyticsXlsx(portfolioId, params);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Falha ao exportar análises.');
    } finally {
      setExportBusy(false);
    }
  };

  const ttmAvgHint = s
    ? s.trailing12Months.monthlyAverageNet !== null
      ? s.trailing12Months.monthlyAverageKind === 'COMPLETE_AVERAGE'
        ? `Janela ${formatCompetencePt(s.trailing12Months.windowStart)} a ${formatCompetencePt(s.trailing12Months.windowEnd)} · média ${money(s.trailing12Months.monthlyAverageNet, s.currency)}/mês (cobertura completa)`
        : `Janela ${formatCompetencePt(s.trailing12Months.windowStart)} a ${formatCompetencePt(s.trailing12Months.windowEnd)} · média registrada ${money(s.trailing12Months.monthlyAverageNet, s.currency)}/mês (${s.trailing12Months.coveredMonths} de 12 meses com registros)`
      : `Janela ${formatCompetencePt(s.trailing12Months.windowStart)} a ${formatCompetencePt(s.trailing12Months.windowEnd)} · média indisponível`
    : undefined;

  return (
    <div role="tabpanel" aria-label="Análises" data-testid="income-analytics-tab" style={{ display: 'flex', flexDirection: 'column' }}>
      <SectionTitle>Análises de renda passiva</SectionTitle>
      <p style={{ fontSize: '0.82rem', color: colors.textSecondary, margin: '0 0 8px' }}>
        Indicadores calculados sobre proventos canônicos recebidos registrados. Valores parciais ou indisponíveis são identificados — nunca apresentados como zero confirmado.
      </p>

      <Card style={{ padding: spacing.md }} data-testid="analytics-filters">
        <div style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ width: '210px' }}>
            <Select
              label="Período"
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
              options={[
                { value: 'currentYear', label: 'Ano atual' },
                { value: 'previousYear', label: 'Ano anterior' },
                { value: 'last3', label: 'Últimos 3 meses' },
                { value: 'last6', label: 'Últimos 6 meses' },
                { value: 'last12', label: 'Últimos 12 meses' },
                { value: 'last24', label: 'Últimos 24 meses' },
                { value: 'all', label: 'Todo o histórico disponível' },
                { value: 'custom', label: 'Período personalizado' },
              ]}
            />
          </div>
          {preset === 'custom' && (
            <>
              <div style={{ width: '170px' }}>
                <Input label="De (pagamento)" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div style={{ width: '170px' }}>
                <Input label="Até (pagamento)" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </>
          )}
          <div style={{ width: '120px' }}>
            <Select
              label="Moeda"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              options={[
                { value: 'BRL', label: 'BRL' },
                { value: 'USD', label: 'USD' },
              ]}
            />
          </div>
          <Button type="button" variant="primary" disabled={exportBusy} onClick={handleExport} style={{ minHeight: '44px', marginBottom: spacing.sm }} data-testid="analytics-export">
            {exportBusy ? 'Exportando…' : 'Exportar XLSX'}
          </Button>
        </div>
        {s && (
          <p style={{ fontSize: '0.78rem', color: colors.textMuted, margin: '6px 0 0' }}>
            Período efetivo: {formatCivilDateBr(s.periodFrom)} a {formatCivilDateBr(s.periodTo)} · referência {formatCivilDateBr(s.referenceDate)} ·{' '}
            {s.quality.completeMonths} mês(es) completo(s), {s.quality.partialMonths} parcial(is), {s.quality.insufficientMonths} sem cobertura.
          </p>
        )}
        {rangeInvalid && (
          <p role="alert" style={{ color: colors.warning, fontSize: '0.85rem' }}>
            A data inicial é posterior à data final — ajuste o intervalo.
          </p>
        )}
        {exportError && (
          <p role="alert" style={{ color: colors.negative, fontSize: '0.85rem' }}>
            {exportError}
          </p>
        )}
      </Card>

      <nav
        aria-label="Seções das Análises"
        data-testid="analytics-section-nav"
        style={{
          position: 'sticky', top: 0, zIndex: 5, display: 'flex', gap: spacing.xs, flexWrap: 'wrap',
          backgroundColor: colors.background, padding: `${spacing.xs}px 0`, borderBottom: `1px solid ${colors.border}`,
        }}
      >
        {ANALYTICS_SECTIONS.map((sec) => {
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              aria-current={active ? 'true' : undefined}
              onClick={() => {
                setActiveSection(sec.id);
                document.getElementById(`analytics-sec-${sec.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              style={{
                minHeight: '44px', padding: '0 14px', borderRadius: `${borderRadius.full}px`,
                border: `1px solid ${active ? colors.accent : colors.border}`,
                backgroundColor: active ? colors.accentSubtle : colors.surfaceElevated,
                color: active ? colors.accent : colors.textSecondary,
                fontWeight: active ? 700 : 500, fontSize: '0.82rem', cursor: 'pointer',
              }}
            >
              {sec.label}
            </button>
          );
        })}
      </nav>

      {isLoading && <p style={{ color: colors.textSecondary }}>Carregando análises…</p>}
      {firstError && (
        <p role="alert" style={{ color: colors.negative }}>
          Não foi possível carregar as análises. Verifique a carteira selecionada e tente novamente.
        </p>
      )}

      {s && (
        <>
          <div id="analytics-sec-resumo" data-testid="analytics-kpis" style={{ scrollMarginTop: 56 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
              gap: spacing.md,
              marginTop: spacing.md,
            }}
          >
            <KpiCard testId="kpi-total-received" label="Total recebido no período" value={money(s.totalReceivedNet, s.currency)} hint={`${s.paymentCount} pagamento(s) · ${s.payingAssetsCount} ativo(s) pagador(es)`} />
            <KpiCard
              testId="kpi-monthly-average"
              label={
                s.monthlyAverage.kind === 'COMPLETE_AVERAGE'
                  ? 'Média mensal (cobertura completa)'
                  : s.monthlyAverage.kind === 'REGISTERED_AVERAGE'
                    ? 'Média mensal registrada'
                    : 'Média mensal'
              }
              value={s.monthlyAverage.value !== null ? money(s.monthlyAverage.value, s.currency) : 'Indisponível'}
              hint={`${s.monthlyAverage.coveredMonths} de ${s.monthlyAverage.totalMonthsInPeriod} meses com registros · ${formatDataQualityLabel(s.quality.overallDataQuality).toLowerCase()}`}
              tooltip={s.monthlyAverage.formula}
            />
            <KpiCard
              testId="kpi-best-month"
              label={s.bestMonthLabel ?? 'Maior recebimento mensal observado'}
              value={s.bestMonth ? money(s.bestMonth.receivedNet, s.currency) : '—'}
              hint={s.bestMonth ? `${formatCompetencePt(s.bestMonth.competence)} · ${formatDataQualityLabel(s.bestMonth.dataQuality)}` : 'Sem recebimentos no período'}
              quality={s.bestMonth?.dataQuality}
            />
            <KpiCard testId="kpi-paying-assets" label="Ativos pagadores observados" value={String(s.payingAssetsCount)} hint={`Ativos com recebimento registrado · ${s.paymentCount} pagamento(s) no período`} />
            <KpiCard
              testId="kpi-ttm"
              label="Últimos 12 meses (janela fixa)"
              value={money(s.trailing12Months.receivedNet, s.currency)}
              hint={ttmAvgHint}
              quality={s.trailing12Months.dataQuality}
              tooltip="Janela de 12 meses-calendário terminando na competência de referência; definição preservada."
            />
          </div>
          </div>

          <div id="analytics-sec-evolucao"><SectionTitle>Evolução da renda</SectionTitle></div>
          <Card style={{ padding: spacing.md }} data-testid="analytics-monthly-chart">
            <MonthlyBars months={timeline.data?.monthlySeries ?? []} currency={s.currency} />
          </Card>

          <Card style={{ padding: spacing.md, marginTop: spacing.md }} data-testid="analytics-cumulative">
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: colors.textPrimary, marginBottom: spacing.sm }}>Renda acumulada registrada</div>
            <CumulativeLine months={timeline.data?.monthlySeries ?? []} currency={s.currency} />
          </Card>

          <Card style={{ padding: spacing.md, marginTop: spacing.md }} data-testid="analytics-annual">
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: colors.textPrimary, marginBottom: spacing.sm }}>Evolução anual (valores registrados)</div>
            {(timeline.data?.annualSeries ?? []).length === 0 ? (
              <p style={{ color: colors.textSecondary, margin: 0 }}>Sem anos no período selecionado.</p>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: spacing.md, height: 110, marginBottom: spacing.md }} role="img" aria-label="Recebido registrado por ano">
                  {(timeline.data?.annualSeries ?? []).map((y) => {
                    const maxA = Math.max(1, ...(timeline.data?.annualSeries ?? []).map((v) => scaledUnits(v.receivedNet ?? '0')));
                    const h = y.receivedNet === null ? 10 : Math.max(6, Math.round((scaledUnits(y.receivedNet) / maxA) * 90));
                    return (
                      <div key={y.year} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }} title={`${y.year}: ${y.receivedNet === null ? 'Dados insuficientes' : money(y.receivedNet, s.currency)} (${formatDataQualityLabel(y.dataQuality)})`}>
                        <div
                          style={{
                            width: 64,
                            height: h,
                            borderRadius: 4,
                            backgroundColor: y.receivedNet === null ? 'transparent' : colors.positive,
                            border: y.receivedNet === null ? `1px dashed ${colors.border}` : 'none',
                            opacity: y.dataQuality === 'PARTIAL' ? 0.85 : 1,
                          }}
                        />
                        <span style={{ fontSize: '0.75rem', color: colors.textSecondary, marginTop: 4 }}>{y.year}</span>
                      </div>
                    );
                  })}
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem' }}>
                        <th style={{ padding: '6px 8px' }}>Ano</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Recebido registrado</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Pagamentos</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Ativos</th>
                        <th style={{ padding: '6px 8px' }}>Qualidade</th>
                        <th style={{ padding: '6px 8px' }}>Comparação com ano anterior</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(timeline.data?.annualSeries ?? []).map((y) => (
                        <tr key={y.year} style={{ borderBottom: `1px solid ${colors.border}` }}>
                          <td style={{ padding: '6px 8px', fontWeight: 600 }}>{y.year}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{y.receivedNet === null ? 'Dados insuficientes' : money(y.receivedNet, s.currency)}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{y.paymentCount}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{y.payingAssetsCount}</td>
                          <td style={{ padding: '6px 8px' }}>
                            <Badge variant={qualityVariant(y.dataQuality)}>{formatDataQualityLabel(y.dataQuality)}</Badge>
                          </td>
                          <td style={{ padding: '6px 8px', color: colors.textSecondary }}>
                            {y.comparable && y.percentChange !== null
                              ? `${pct(y.percentChange)} (cobertura completa nos dois anos)`
                              : (y.comparisonReason ?? '—')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '8px 0 0' }}>
              Anos com cobertura incompleta não geram variação percentual: a diferença pode refletir apenas o histórico importado disponível.
            </p>
          </Card>

          <div id="analytics-sec-pagadores"><SectionTitle>Maiores pagadores</SectionTitle></div>
          <div style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end' }} data-testid="ranking-filters">
            <div style={{ width: '180px' }}>
              <Input label="Buscar por ativo" placeholder="Ex.: PETR4" value={rankSearch} onChange={(e) => setRankSearch(e.target.value)} />
            </div>
            <div style={{ width: '150px' }}>
              <Select
                label="Exibir"
                value={rankTop}
                onChange={(e) => setRankTop(e.target.value)}
                options={[
                  { value: '5', label: 'Top 5' },
                  { value: '10', label: 'Top 10' },
                  { value: '20', label: 'Top 20' },
                  { value: 'all', label: 'Todos' },
                ]}
              />
            </div>
            <div style={{ width: '180px' }}>
              <Select
                label="Ordenar por"
                value={rankSort}
                onChange={(e) => setRankSort(e.target.value as 'value' | 'count')}
                options={[
                  { value: 'value', label: 'Valor recebido' },
                  { value: 'count', label: 'Quantidade de pagamentos' },
                ]}
              />
            </div>
            <div style={{ width: '180px' }}>
              <Select
                label="Classe"
                value={rankClass}
                onChange={(e) => setRankClass(e.target.value)}
                options={[
                  { value: '', label: 'Todas as classes' },
                  ...rankClasses.map((c) => ({ value: c, label: classLabel(c) })),
                ]}
              />
            </div>
            <div style={{ width: '170px' }}>
              <Select
                label="Visualização"
                value={rankView}
                onChange={(e) => setRankView(e.target.value as 'table' | 'chart' | 'both')}
                options={[
                  { value: 'both', label: 'Gráfico + tabela' },
                  { value: 'chart', label: 'Somente gráfico' },
                  { value: 'table', label: 'Somente tabela' },
                ]}
              />
            </div>
          </div>

          {(rankView === 'chart' || rankView === 'both') && (
            <Card style={{ padding: spacing.md, marginTop: spacing.sm }} data-testid="analytics-ranking-chart">
              {rankRows.length === 0 ? (
                <p style={{ color: colors.textSecondary, margin: 0 }}>Nenhum recebimento registrado para os filtros selecionados.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {rankRows.map((r) => {
                    const maxR = Math.max(1, ...rankRows.map((x) => scaledUnits(x.receivedNet)));
                    const w = Math.max(2, Math.round((scaledUnits(r.receivedNet) / maxR) * 100));
                    return (
                      <button
                        key={r.assetId}
                        type="button"
                        onClick={() => setSelectedAssetId(r.assetId)}
                        aria-label={`${r.ticker}: ${money(r.receivedNet, s.currency)}, ${pct(r.sharePercent)} da renda registrada`}
                        style={{
                          display: 'flex', alignItems: 'center', gap: spacing.sm, width: '100%', textAlign: 'left',
                          background: 'transparent', border: 'none', padding: '2px 0', cursor: 'pointer', minHeight: '44px',
                        }}
                      >
                        <span style={{ width: 76, flexShrink: 0, fontWeight: 600, color: colors.textPrimary, fontSize: '0.82rem' }}>{r.ticker}</span>
                        <span style={{ flex: 1, height: 14, backgroundColor: colors.surfaceElevated, borderRadius: 4, overflow: 'hidden' }}>
                          <span style={{ display: 'block', height: '100%', width: `${w}%`, backgroundColor: colors.positive, borderRadius: 4 }} />
                        </span>
                        <span style={{ width: 190, flexShrink: 0, textAlign: 'right', fontSize: '0.82rem', color: colors.textSecondary }}>
                          {money(r.receivedNet, s.currency)} · {pct(r.sharePercent)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {(rankView === 'table' || rankView === 'both') && (
            <Card style={{ padding: spacing.md, marginTop: spacing.sm }} data-testid="analytics-ranking">
              {rankRows.length === 0 ? (
                <p style={{ color: colors.textSecondary, margin: 0 }}>Nenhum recebimento registrado para os filtros selecionados.</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem' }}>
                        <th style={{ padding: '6px 8px' }}>#</th>
                        <th style={{ padding: '6px 8px' }}>Ativo</th>
                        <th style={{ padding: '6px 8px' }}>Classe</th>
                        <th style={{ padding: '6px 8px' }}>Posição</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Recebido</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Participação</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Pagamentos</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Meses com recebimento</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Média registrada/mês</th>
                        <th style={{ padding: '6px 8px' }}>Último pagamento</th>
                        <th style={{ padding: '6px 8px' }}>Detalhes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rankRows.map((r, i) => (
                        <tr key={r.assetId} style={{ borderBottom: `1px solid ${colors.border}` }}>
                          <td style={{ padding: '6px 8px' }}>{i + 1}</td>
                          <td style={{ padding: '6px 8px', fontWeight: 600 }}>{r.ticker}</td>
                          <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{classLabel(r.assetClass)}</td>
                          <td style={{ padding: '6px 8px', color: colors.textSecondary }}>
                            {r.positionStatus === 'OPEN' ? 'Em carteira' : r.positionStatus === 'NOT_IN_CURRENT_POSITIONS' ? 'Encerrada/não mantida' : 'Indeterminada'}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(r.receivedNet, s.currency)}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{pct(r.sharePercent)}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{r.paymentCount}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{r.monthsWithPayment}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(r.registeredMonthlyAverageNet, s.currency)}</td>
                          <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{formatCivilDateBr(r.lastPaymentDate)}</td>
                          <td style={{ padding: '6px 8px' }}>
                            <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedAssetId(r.assetId)} style={{ minHeight: '44px' }}>
                              Detalhes
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '8px 0 0' }}>
                Participação usa o total recebido do período/moeda selecionados (busca, Top N e ordenação não alteram o denominador). Média por ativo = recebido ÷ meses com pagamento observado naquele ativo. Ranking de recebimentos registrados — não é recomendação de investimento.
              </p>
            </Card>
          )}

          <div id="analytics-sec-composicao"><SectionTitle>Composição e concentração</SectionTitle></div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: spacing.md,
            }}
            data-testid="analytics-composition"
          >
            {[
              ['Por tipo de provento', compositionQ.data?.compositionByType ?? []],
              ['Por classe de ativo', compositionQ.data?.compositionByClass ?? []],
            ].map(([title, buckets]) => (
              <Card key={title as string} style={{ padding: spacing.md, minWidth: 0 }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: colors.textPrimary, marginBottom: spacing.sm }}>{title as string}</div>
                {(buckets as readonly { key: string; label: string; netTotal: string; sharePercent: string | null; eventCount: number }[]).length === 0 ? (
                  <p style={{ color: colors.textSecondary, margin: 0 }}>Sem registros no período.</p>
                ) : (
                  (buckets as readonly { key: string; label: string; netTotal: string; sharePercent: string | null; eventCount: number }[]).map((b) => (
                    <div key={b.key} style={{ marginBottom: spacing.sm }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: spacing.sm, fontSize: '0.82rem' }}>
                        <span style={{ color: colors.textPrimary }}>{b.label}</span>
                        <span style={{ color: colors.textSecondary, whiteSpace: 'nowrap' }}>
                          {money(b.netTotal, s.currency)} · {pct(b.sharePercent)} · {b.eventCount} evento(s)
                        </span>
                      </div>
                      <div style={{ height: '8px', borderRadius: '4px', backgroundColor: colors.surfaceElevated, marginTop: '4px', display: 'flex' }} role="img" aria-label={`${b.label}: ${pct(b.sharePercent)}`}>
                        <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, b.sharePercent ? Number(b.sharePercent) : 0))}%`, backgroundColor: colors.accent, borderRadius: '4px' }} />
                      </div>
                    </div>
                  ))
                )}
              </Card>
            ))}
          </div>

          {rankingQ.data && (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
                  gap: spacing.md,
                  marginTop: spacing.md,
                }}
                data-testid="analytics-concentration"
              >
                <KpiCard testId="conc-top1" label="Maior pagador" value={pct(rankingQ.data.concentration.top1SharePercent)} hint="Participação do maior pagador na renda registrada" />
                <KpiCard testId="conc-top3" label="Três maiores pagadores" value={pct(rankingQ.data.concentration.top3SharePercent)} hint="Participação conjunta dos 3 maiores pagadores" />
                <KpiCard testId="conc-top5" label="Cinco maiores pagadores" value={pct(rankingQ.data.concentration.top5SharePercent)} hint="Participação conjunta dos 5 maiores pagadores" />
                <KpiCard testId="conc-top10" label="Dez maiores pagadores" value={pct(rankingQ.data.concentration.top10SharePercent)} hint="Participação conjunta dos 10 maiores pagadores" />
                <KpiCard
                  testId="conc-50-80"
                  label="Ativos para 50% / 80%"
                  value={`${rankingQ.data.concentration.assetsFor50Percent ?? '—'} / ${rankingQ.data.concentration.assetsFor80Percent ?? '—'}`}
                  hint="Quantidade de ativos que concentra 50% / 80% da renda registrada"
                />
              </div>
              <p style={{ fontSize: '0.8rem', color: colors.textSecondary, margin: '8px 0 0' }}>
                HHI (detalhe): <strong style={{ color: colors.textPrimary }}>{formatDecimalBr(rankingQ.data.concentration.hhi)}</strong> — escala descritiva de concentração sobre os registros disponíveis, sem classificação de risco ou recomendação.
              </p>
            </>
          )}

          <div id="analytics-sec-regularidade"><SectionTitle>Mapa de regularidade</SectionTitle></div>
          <div style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end' }} data-testid="heatmap-filters">
            <div style={{ width: '180px' }}>
              <Input label="Buscar por ativo" placeholder="Ex.: PETR4" value={heatSearch} onChange={(e) => setHeatSearch(e.target.value)} />
            </div>
            <div style={{ width: '180px' }}>
              <Select
                label="Classe"
                value={heatClass}
                onChange={(e) => setHeatClass(e.target.value)}
                options={[
                  { value: '', label: 'Todas as classes' },
                  ...rankClasses.map((c) => ({ value: c, label: classLabel(c) })),
                ]}
              />
            </div>
            <Button type="button" variant="secondary" onClick={() => setHeatShowAll((v) => !v)} style={{ minHeight: '44px', marginBottom: spacing.sm }}>
              {heatShowAll ? 'Mostrar menos ativos' : `Mostrar todos (${heatFilteredCount})`}
            </Button>
          </div>
          <Card style={{ padding: spacing.md, marginTop: spacing.sm }} data-testid="analytics-heatmap">
            {(rankingQ.data?.regularityHeatmap.rows ?? []).length === 0 ? (
              <p style={{ color: colors.textSecondary, margin: 0 }}>Sem pagamentos registrados no período.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                  <thead>
                    <tr style={{ color: colors.textSecondary, textAlign: 'left' }}>
                      <th style={{ padding: '6px 8px', position: 'sticky', left: 0, backgroundColor: colors.surface }}>Ativo</th>
                      {(rankingQ.data?.regularityHeatmap.competences ?? []).map((c) => (
                        <th key={c} style={{ padding: '6px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          {MONTH_SHORT_PT[Number(c.slice(5, 7)) - 1]}/{c.slice(2, 4)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {heatRows.map((row) => (
                      <tr key={row.assetId} style={{ borderBottom: `1px solid ${colors.border}` }}>
                        <td style={{ padding: '6px 8px', fontWeight: 600, position: 'sticky', left: 0, backgroundColor: colors.surface, whiteSpace: 'nowrap' }}>{row.ticker}</td>
                        {row.cells.map((cell) => {
                          const visual =
                            cell.state === 'RECEIVED_COMPLETE'
                              ? { bg: colors.positiveSubtle, fg: colors.positive, sym: '✓' }
                              : cell.state === 'RECEIVED_PARTIAL'
                                ? { bg: colors.warningSubtle, fg: colors.warning, sym: '✓' }
                                : cell.state === 'NONE_COMPLETE'
                                  ? { bg: 'transparent', fg: colors.textMuted, sym: '—' }
                                  : cell.state === 'NONE_PARTIAL'
                                    ? { bg: 'transparent', fg: colors.textMuted, sym: '?' }
                                    : { bg: 'transparent', fg: colors.textMuted, sym: '✕' };
                          const title =
                            cell.state === 'INSUFFICIENT'
                              ? `${row.ticker} · ${formatCompetencePt(cell.competence)}: sem cobertura`
                              : cell.net !== null && cell.paymentCount > 0
                                ? `${row.ticker} · ${formatCompetencePt(cell.competence)}: ${money(cell.net, s.currency)} (${cell.paymentCount} pagamento(s))`
                                : `${row.ticker} · ${formatCompetencePt(cell.competence)}: nenhum registro observado`;
                          return (
                            <td key={cell.competence} style={{ padding: '2px', textAlign: 'center' }}>
                              <button
                                type="button"
                                title={title}
                                aria-label={title}
                                onClick={() => setSelectedCell({ ticker: row.ticker, competence: cell.competence })}
                                style={{
                                  minWidth: '44px', minHeight: '44px', borderRadius: '6px', border: `1px solid ${colors.border}`,
                                  backgroundColor: visual.bg, color: visual.fg, cursor: 'pointer', fontSize: '0.85rem',
                                }}
                              >
                                {visual.sym}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '8px 0 0' }}>
              ✓ recebimento registrado (verde = cobertura completa; âmbar = parcial) · — nenhum recebimento com cobertura completa · ? nenhum registro observado em mês parcial (não comprova ausência) · ✕ mês sem cobertura. Clique numa célula para detalhes. Regularidade apenas observada — sem previsão por frequência.
            </p>
            {selectedCellData && (
              <div style={{ marginTop: spacing.md, borderTop: `1px solid ${colors.border}`, paddingTop: spacing.sm }} data-testid="heatmap-cell-detail">
                <div style={{ fontWeight: 700, color: colors.textPrimary }}>
                  {selectedCellData.row.ticker} · {formatCompetencePt(selectedCellData.cell.competence)}
                </div>
                <div style={{ fontSize: '0.85rem', color: colors.textSecondary, marginTop: '4px' }}>
                  {selectedCellData.cell.state === 'INSUFFICIENT'
                    ? 'Sem cobertura neste mês — nenhum registro pode ser afirmado ou negado.'
                    : selectedCellData.cell.paymentCount > 0
                      ? `Registrado: ${money(selectedCellData.cell.net, s.currency)} em ${selectedCellData.cell.paymentCount} pagamento(s) (${selectedCellData.cell.state === 'RECEIVED_COMPLETE' ? 'cobertura completa' : 'cobertura parcial'}).`
                      : selectedCellData.cell.state === 'NONE_COMPLETE'
                        ? 'Nenhum recebimento registrado com cobertura completa (zero comprovado para este ativo/mês).'
                        : 'Nenhum registro observado em mês de cobertura parcial (não comprova ausência de pagamento).'}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onViewAssetHistory(selectedCellData.row.ticker)}
                  style={{ minHeight: '44px', marginTop: spacing.sm }}
                >
                  Ver histórico deste ativo
                </Button>
              </div>
            )}
            <details style={{ marginTop: spacing.md }}>
              <summary style={{ fontSize: '0.8rem', color: colors.textSecondary, cursor: 'pointer', minHeight: '44px' }}>Intervalos observados entre pagamentos (detalhe)</summary>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem' }}>
                      <th style={{ padding: '6px 8px' }}>Ativo</th>
                      <th style={{ padding: '6px 8px', textAlign: 'right' }}>Pagamentos</th>
                      <th style={{ padding: '6px 8px', textAlign: 'right' }}>Meses com recebimento</th>
                      <th style={{ padding: '6px 8px' }}>Último pagamento</th>
                      <th style={{ padding: '6px 8px' }}>Intervalos observados (meses)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(rankingQ.data?.regularity ?? []).map((r) => (
                      <tr key={r.assetId} style={{ borderBottom: `1px solid ${colors.border}` }}>
                        <td style={{ padding: '6px 8px', fontWeight: 600 }}>{r.ticker}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right' }}>{r.paymentCount}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right' }}>{r.monthsWithPayment}</td>
                        <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{formatCivilDateBr(r.lastPaymentDate)}</td>
                        <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{r.observedIntervalMonths.length ? r.observedIntervalMonths.join(', ') : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>

          <div id="analytics-sec-rendimentos"><SectionTitle>Indicadores de rendimento</SectionTitle></div>
          <p style={{ fontSize: '0.82rem', color: colors.textSecondary, margin: '0 0 8px' }}>
            Janela TTM fixa ({formatCompetencePt(economicQ.data?.ttmWindowStart ?? '')} a {formatCompetencePt(economicQ.data?.ttmWindowEnd ?? '')}) · qualidade {formatDataQualityLabel(economicQ.data?.ttmCoverageQuality ?? 'INSUFFICIENT_DATA')}. Bases comprovadas por ativo; indisponível nunca vira zero.
          </p>
          {economicQ.isLoading ? (
            <p style={{ color: colors.textSecondary }}>Carregando indicadores econômicos…</p>
          ) : economicQ.error ? (
            <p role="alert" style={{ color: colors.negative }}>Não foi possível carregar os indicadores econômicos.</p>
          ) : economicQ.data && (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
                  gap: spacing.md,
                }}
                data-testid="analytics-returns"
              >
                {[
                  { title: 'Yield on Cost consolidado (TTM)', m: economicQ.data.yieldOnCostConsolidated },
                  { title: 'Renda sobre patrimônio atual (total TTM)', m: economicQ.data.incomeOnCurrentPatrimonyTotal },
                  { title: 'Renda sobre patrimônio atual (ativos mantidos)', m: economicQ.data.incomeOnCurrentPatrimonyHeldAssets },
                ].map(({ title, m }) => (
                  <Card key={title} style={{ padding: spacing.md, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: colors.textPrimary }}>{title}</div>
                      <Badge variant={qualityVariant(m.quality)}>{formatDataQualityLabel(m.quality)}</Badge>
                    </div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 700, color: colors.textPrimary, marginTop: '6px' }}>
                      {m.valuePercent !== null ? pct(m.valuePercent) : 'Indisponível'}
                    </div>
                    <p style={{ fontSize: '0.78rem', color: colors.textSecondary, margin: '6px 0 0', lineHeight: 1.45 }}>
                      {m.valuePercent !== null
                        ? `${m.basis ?? ''} · Numerador ${money(m.numerator, economicQ.data!.currency)} / Denominador ${money(m.denominator, economicQ.data!.currency)}`
                        : m.reason}
                    </p>
                  </Card>
                ))}
                <Card style={{ padding: spacing.md, minWidth: 0 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: colors.textPrimary }}>Dividend Yield por unidade</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, color: colors.textPrimary, marginTop: '6px' }}>--</div>
                  <p style={{ fontSize: '0.78rem', color: colors.textSecondary, margin: '6px 0 0', lineHeight: 1.45 }}>
                    Calculado por ativo na tabela abaixo quando a base por unidade está reconciliada com eventos corporativos e há cotação válida. Sem metodologia agregada comprovada, não há DY consolidado único.
                  </p>
                </Card>
              </div>
              {economicQ.data.yieldOnCostConsolidated.eligibleAssetsCount !== undefined && (
                <p style={{ fontSize: '0.78rem', color: colors.textMuted, margin: '8px 0 0' }}>
                  YoC consolidado: {economicQ.data.yieldOnCostConsolidated.eligibleAssetsCount} ativo(s) elegível(is) · {economicQ.data.yieldOnCostConsolidated.excludedAssetsCount} excluído(s) · base elegível {money(economicQ.data.yieldOnCostConsolidated.eligibleCostBase, economicQ.data.currency)}
                  {economicQ.data.yieldOnCostConsolidated.costCoveragePercent !== null
                    ? ` · cobertura de custo ${pct(economicQ.data.yieldOnCostConsolidated.costCoveragePercent)} do custo conhecido`
                    : ' · cobertura de custo patrimonial indisponível (denominador incompleto)'}
                  . Média de percentuais individuais não é utilizada.
                </p>
              )}

              <Card style={{ padding: spacing.md, marginTop: spacing.md }} data-testid="analytics-economic-coverage">
                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: colors.textPrimary, marginBottom: spacing.sm }}>Qualidade dos dados econômicos</div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(170px, 100%), 1fr))',
                    gap: spacing.sm,
                  }}
                >
                  {[
                    { label: 'Custos conhecidos', num: economicQ.data.coverage.costKnownCount, den: economicQ.data.coverage.openPositionsCount, filter: 'COST_UNKNOWN' },
                    { label: 'Cotações estruturalmente válidas', num: economicQ.data.coverage.quoteValidCount, den: economicQ.data.coverage.openPositionsCount, filter: 'NO_QUOTE' },
                    { label: 'Cotações atualizadas', num: economicQ.data.coverage.quoteUpdatedCount, den: economicQ.data.coverage.openPositionsCount, filter: 'QUOTE_FRESH' },
                    { label: 'Bases por unidade comprovadas', num: economicQ.data.coverage.perUnitProvenCount, den: economicQ.data.coverage.payingAssetsTtmCount, filter: 'PER_UNIT' },
                    { label: 'Eventos corporativos reconciliados', num: economicQ.data.coverage.corporateReconciledCount, den: economicQ.data.coverage.payingAssetsTtmCount, filter: 'CORPORATE_PENDING' },
                    { label: 'Classificações conhecidas', num: economicQ.data.coverage.classificationKnownCount, den: economicQ.data.coverage.assetsInScopeCount, filter: 'CLASSIFICATION_UNKNOWN' },
                  ].map((m) => {
                    const pctVal = m.den > 0 ? Math.round((m.num / m.den) * 1000) / 10 : 0;
                    return (
                      <button
                        key={m.label}
                        type="button"
                        title={`Filtrar tabela econômica: ${m.label}`}
                        onClick={() => setEcoQuality(m.filter)}
                        style={{
                          textAlign: 'left', minHeight: '44px', padding: spacing.sm, borderRadius: `${borderRadius.md}px`,
                          border: `1px solid ${ecoQuality === m.filter ? colors.accent : colors.border}`,
                          backgroundColor: ecoQuality === m.filter ? colors.surfaceElevated : colors.surface,
                          color: colors.textPrimary, cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>{m.label}</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '2px' }}>
                          {m.num}/{m.den} <span style={{ fontSize: '0.78rem', color: colors.textSecondary }}>({formatDecimalBr(String(pctVal))}%)</span>
                        </div>
                        <div style={{ height: '6px', borderRadius: '3px', backgroundColor: colors.surfaceElevated, marginTop: '6px' }}>
                          <div style={{ height: '100%', width: `${Math.min(100, pctVal)}%`, backgroundColor: colors.accent, borderRadius: '3px' }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '8px 0 0' }}>
                  Clique num indicador para filtrar a tabela econômica pelos ativos afetados. Cobertura econômica local distinta da cobertura 3/47 de atualização de novos proventos. Custo desconhecido nunca é zero; cotação estruturalmente válida ≠ atual.
                </p>
              </Card>

              <Card style={{ padding: spacing.md, marginTop: spacing.md }} data-testid="analytics-pending">
                <div style={{ fontWeight: 700, marginBottom: '4px' }}>Pendências de cotação para recuperação futura</div>
                <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '0 0 8px' }}>
                  Fila derivada do estado canônico (replay + cotações persistidas). Nenhuma consulta é disparada por esta tela; a recuperação exige autorização operacional própria. Cotações anteriores preservadas são exibidas como referência datada.
                </p>
                {pendingQ.isLoading ? (
                  <div style={{ fontSize: '0.8rem', color: colors.textSecondary }}>Carregando pendências…</div>
                ) : pendingQ.error ? (
                  <div style={{ fontSize: '0.8rem', color: colors.textSecondary }}>Pendências indisponíveis no momento.</div>
                ) : (
                  <>
                    <div style={{ width: '240px', marginBottom: '8px' }}>
                      <Select
                        label="Motivo"
                        value={pendingReason}
                        onChange={(e) => setPendingReason(e.target.value)}
                        options={[
                          { value: '', label: 'Todos os motivos' },
                          { value: 'EFFECTIVE_DATE_UNVERIFIED', label: 'Atualidade não comprovada' },
                          { value: 'QUOTE_STALE', label: 'Desatualizada' },
                          { value: 'NO_QUOTE', label: 'Sem cotação' },
                          { value: 'QUOTE_INVALID', label: 'Inválida' },
                        ]}
                      />
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {(pendingQ.data?.items ?? [])
                        .filter((i) => !pendingReason || i.reasonCode === pendingReason)
                        .map((i) => (
                          <span key={i.assetId} style={{ border: `1px solid ${colors.border}`, borderRadius: `${borderRadius.md}px`, padding: '4px 8px', fontSize: '0.72rem' }} title={`${i.ticker} · ${i.expectedProvider} · preservada: ${i.preservedQuote ? `${i.preservedQuote.close} @${i.preservedQuote.tradingDate}` : '—'}`}>
                            {i.ticker} · {i.reasonCode === 'EFFECTIVE_DATE_UNVERIFIED' ? 'atualidade não comprovada' : i.reasonCode === 'QUOTE_STALE' ? 'desatualizada' : i.reasonCode}
                          </span>
                        ))}
                      {(pendingQ.data?.items ?? []).filter((i) => !pendingReason || i.reasonCode === pendingReason).length === 0 && (
                        <span style={{ fontSize: '0.8rem', color: colors.textSecondary }}>Nenhuma pendência para este filtro.</span>
                      )}
                    </div>
                  </>
                )}
              </Card>

              <Card style={{ padding: spacing.md, marginTop: spacing.md }} data-testid="analytics-taxonomy">
                <div style={{ fontWeight: 700, marginBottom: '4px' }}>Qualidade da classificação dos ativos</div>
                <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '0 0 8px' }}>
                  Simulação de classificação — nenhuma alteração aplicada. Classe carregada não é classe autoritativamente comprovada; proposta é dimensão analítica (fiscal inalterada).
                </p>
                {taxonomyQ.isLoading ? (
                  <div style={{ fontSize: '0.8rem', color: colors.textSecondary }}>Carregando taxonomia…</div>
                ) : taxonomyQ.error || !taxonomyQ.data ? (
                  <div style={{ fontSize: '0.8rem', color: colors.textSecondary }}>Taxonomia indisponível no momento.</div>
                ) : (
                  <>
                    <div style={{ fontSize: '0.8rem', marginBottom: '8px' }}>
                      {taxonomyQ.data.counts.loadedClassifications}/{taxonomyQ.data.counts.totalAssets} carregadas ·{' '}
                      {taxonomyQ.data.counts.authoritativeConfirmed} confirmada(s) autoritativamente ·{' '}
                      {taxonomyQ.data.counts.proposedEconomicReclassifications} reclassificação(ões) econômica(s) proposta(s) ·{' '}
                      {taxonomyQ.data.counts.legacyUnreviewed} legada(s) sem revisão autoritativa
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' }}>
                      {taxonomyQ.data.proposals.map((p) => (
                        <div key={p.ticker} style={{ fontSize: '0.78rem' }} title={p.rationale}>
                          <strong>{p.ticker}</strong>: aplicada {classLabel(p.appliedClass)} → proposta {classLabel(p.proposedClass)}
                          {p.regulatoryCategory ? ` · regulatória: ${p.regulatoryCategory}` : ''} · {p.quality} · {p.reviewStatus}
                        </div>
                      ))}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: colors.textSecondary, marginBottom: '4px' }}>
                      Distribuição exclusiva por ativo: {taxonomyQ.data.counts.exclusiveStatus ? `${taxonomyQ.data.counts.exclusiveStatus.AUTHORITATIVE_CONFIRMED} confirmada(s) · ${taxonomyQ.data.counts.exclusiveStatus.PROPOSED_ECONOMIC} proposta(s) econômica(s) · ${taxonomyQ.data.counts.exclusiveStatus.CONFIRMED_WITH_LIMITATIONS_ONLY} com limitações · ${taxonomyQ.data.counts.exclusiveStatus.LEGACY_CLASSIFICATION} legadas = ${taxonomyQ.data.counts.totalAssets}` : '—'}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      {(taxonomyQ.data.periods ?? []).map((p) => (
                        <Button key={p.key} type="button" variant={taxPeriod === p.key ? 'primary' : 'secondary'} size="sm" onClick={() => setTaxPeriod(p.key)} style={{ minHeight: '44px' }}>
                          {p.label}
                        </Button>
                      ))}
                      <Button type="button" variant="secondary" size="sm" onClick={() => setTaxView(taxView === 'applied' ? 'simulated' : 'applied')} style={{ minHeight: '44px' }}>
                        {taxView === 'applied' ? 'Ver simulação' : 'Ver aplicada'}
                      </Button>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: colors.textSecondary }}>
                      {(() => {
                        const per = (taxonomyQ.data.periods ?? []).find((p) => p.key === taxPeriod);
                        const buckets = taxView === 'applied' ? (per?.applied ?? taxonomyQ.data.preview.applied) : (per?.simulated ?? taxonomyQ.data.preview.simulated);
                        const ccy = params.currency ?? 'BRL';
                        const label = per ? per.label : 'Histórico completo';
                        return `${taxView === 'applied' ? 'Aplicada' : 'Simulada'} (${label}): ${buckets.filter((b) => b.currency === ccy).map((b) => `${classLabel(b.assetClass)} ${money(b.receivedNetTotal, b.currency)}`).join(' · ')}`;
                      })()}
                    </div>
                  </>
                )}
              </Card>

              <Card style={{ padding: spacing.md, marginTop: spacing.md }} data-testid="analytics-income-coverage">
                <div style={{ fontWeight: 700, marginBottom: '4px' }}>Cobertura de proventos por fonte</div>
                <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '0 0 8px' }}>
                  Pago canônico vem somente do ledger/revisões; observações externas nunca são promovidas a recebido. Futuro anunciado e past-due não confirmado ficam separados.
                </p>
                {coverageQ.isLoading ? (
                  <div style={{ fontSize: '0.8rem', color: colors.textSecondary }}>Carregando cobertura…</div>
                ) : coverageQ.error || !coverageQ.data ? (
                  <div style={{ fontSize: '0.8rem', color: colors.textSecondary }}>Cobertura indisponível no momento.</div>
                ) : (
                  <>
                    <div style={{ fontSize: '0.8rem', marginBottom: '6px' }}>
                      {coverageQ.data.summary.withCanonicalPaid}/{coverageQ.data.summary.totalAssets} com pago canônico ·{' '}
                      {coverageQ.data.summary.withProviderCoverage} com cobertura de provider ·{' '}
                      {coverageQ.data.summary.completeForScope} completos · {coverageQ.data.summary.partial} parciais · {coverageQ.data.summary.none} sem cobertura
                    </div>
                    <div style={{ fontSize: '0.75rem', color: colors.textSecondary, marginBottom: '6px' }}>
                      Futuros anunciados: {coverageQ.data.summary.futureEvents} · Past-due não confirmados: {coverageQ.data.summary.pastDueUnconfirmed} · Conflitos: {coverageQ.data.summary.conflicts} · Duplicidades evitadas: {coverageQ.data.summary.duplicatesAvoided} · Observações: {coverageQ.data.observationCount} ({coverageQ.data.providers.join(', ') || 'nenhum provider'})
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {coverageQ.data.assets.filter((a) => a.coverageStatus === 'NONE' || a.coverageStatus === 'PARTIAL').slice(0, 18).map((a) => (
                        <span key={a.ticker} style={{ border: `1px solid ${colors.border}`, borderRadius: `${borderRadius.md}px`, padding: '4px 8px', fontSize: '0.72rem' }} title={`${a.ticker}: ${a.gapReasons.join(', ') || a.coverageStatus}`}>
                          {a.ticker} · {a.coverageStatus}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </Card>

              <div style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: spacing.md }} data-testid="economic-filters">
                <div style={{ width: '180px' }}>
                  <Input label="Buscar por ativo" placeholder="Ex.: PETR4" value={ecoSearch} onChange={(e) => setEcoSearch(e.target.value)} />
                </div>
                <div style={{ width: '170px' }}>
                  <Select label="Classe" value={ecoClass} onChange={(e) => setEcoClass(e.target.value)} options={[{ value: '', label: 'Todas as classes' }, ...ecoClasses.map((c) => ({ value: c, label: classLabel(c) }))]} />
                </div>
                <div style={{ width: '170px' }}>
                  <Select
                    label="Posição"
                    value={ecoPosition}
                    onChange={(e) => setEcoPosition(e.target.value)}
                    options={[
                      { value: '', label: 'Todas' },
                      { value: 'OPEN', label: 'Em carteira' },
                      { value: 'CLOSED', label: 'Encerradas/não mantidas' },
                    ]}
                  />
                </div>
                <div style={{ width: '200px' }}>
                  <Select
                    label="Qualidade econômica"
                    value={ecoQuality}
                    onChange={(e) => setEcoQuality(e.target.value)}
                    options={[
                      { value: '', label: 'Todas as qualidades' },
                      { value: 'COST_UNKNOWN', label: 'Custo desconhecido' },
                      { value: 'NO_QUOTE', label: 'Sem cotação' },
                      { value: 'QUOTE_FRESH', label: 'Cotação atualizada' },
                      { value: 'QUOTE_STALE', label: 'Cotação desatualizada' },
                      { value: 'QUOTE_UNPROVEN', label: 'Atualidade não comprovada' },
                      { value: 'QUOTE_INCONSISTENT', label: 'Cotação inconsistente' },
                      { value: 'PER_UNIT', label: 'Base por unidade insuficiente' },
                      { value: 'CORPORATE_PENDING', label: 'Evento corporativo pendente' },
                      { value: 'CLASSIFICATION_UNKNOWN', label: 'Classificação desconhecida' },
                      { value: 'YOC_UNAVAILABLE', label: 'YoC indisponível' },
                      { value: 'DY_UNAVAILABLE', label: 'DY indisponível' },
                    ]}
                  />
                </div>
                <div style={{ width: '190px' }}>
                  <Select
                    label="Ordenar por"
                    value={ecoSort}
                    onChange={(e) => setEcoSort(e.target.value as typeof ecoSort)}
                    options={[
                      { value: 'ttm', label: 'Proventos TTM' },
                      { value: 'yoc', label: 'Yield on Cost' },
                      { value: 'dy', label: 'Dividend Yield' },
                      { value: 'marketValue', label: 'Patrimônio' },
                      { value: 'totalCost', label: 'Custo total' },
                      { value: 'ticker', label: 'Ticker' },
                    ]}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setEcoSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  style={{ minHeight: '44px', marginBottom: spacing.sm }}
                  aria-label="Alternar direção da ordenação"
                >
                  {ecoSortDir === 'desc' ? 'Maior → menor' : 'Menor → maior'}
                </Button>
              </div>

              <Card style={{ padding: spacing.md, marginTop: spacing.sm }} data-testid="analytics-economic-table">
                {ecoRows.length === 0 ? (
                  <p style={{ color: colors.textSecondary, margin: 0 }}>Nenhum ativo no escopo econômico para os filtros selecionados.</p>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                      <thead>
                        <tr style={{ color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem' }}>
                          <th style={{ padding: '6px 8px' }}>Ativo</th>
                          <th style={{ padding: '6px 8px' }}>Classe</th>
                          <th style={{ padding: '6px 8px' }}>Posição</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Qtd. atual</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Custo médio</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Custo total</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Cotação</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Mercado</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Proventos TTM</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Por unidade TTM</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>YoC</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>DY</th>
                          <th style={{ padding: '6px 8px' }}>Detalhes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ecoRows.map((r) => (
                          <tr key={r.assetId} style={{ borderBottom: `1px solid ${colors.border}` }}>
                            <td style={{ padding: '6px 8px', fontWeight: 600 }}>{r.ticker}</td>
                            <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{classLabel(r.assetClass)}</td>
                            <td style={{ padding: '6px 8px', color: colors.textSecondary }}>
                              {r.positionStatus === 'OPEN' ? 'Em carteira' : r.positionStatus === 'CLOSED' ? 'Encerrada' : 'Indeterminada'}
                            </td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }}>{r.quantityNow ?? '—'}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }}>{r.averageCost !== null ? money(r.averageCost, r.assetCurrency ?? r.currency) : '—'}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }}>{r.totalCost !== null ? money(r.totalCost, r.assetCurrency ?? r.currency) : '—'}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {r.quoteClose !== null ? (
                                <>
                                  {money(r.quoteClose, r.currency)} ({formatCivilDateBr(r.quoteDate)})
                                  <span style={{ display: 'block', fontSize: '0.68rem', color: colors.textMuted }}>
                                    {r.quoteTemporalState === 'CURRENT_EXPECTED_SESSION'
                                      ? 'Atualizada (última sessão esperada)'
                                      : r.quoteTemporalState === 'RECENT_WITHIN_TOLERANCE'
                                        ? 'Recente (tolerância operacional)'
                                        : r.quoteFreshness === 'FRESH'
                                          ? 'Atualizada'
                                          : r.quoteFreshness === 'EFFECTIVE_DATE_UNVERIFIED'
                                        ? 'Atualidade não comprovada'
                                        : r.quoteFreshness === 'STALE'
                                          ? 'Desatualizada'
                                          : r.quoteFreshness === 'INVALID' || r.quoteFreshness === 'FUTURE_DATED'
                                            ? 'Inconsistente'
                                            : 'Indisponível'}
                                  </span>
                                </>
                              ) : r.outOfCurrencyScope ? (
                                <span style={{ fontSize: '0.68rem', color: colors.textMuted }}>— (fora do escopo {r.currency}; ativo em {r.assetCurrency ?? r.currency})</span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(r.marketValue, r.currency)}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(r.ttmReceivedNet, r.currency)}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }}>{r.ttmPerUnitNet !== null ? money(r.ttmPerUnitNet, r.currency) : '—'}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }} title={r.yieldOnCost.reason ?? undefined}>{pct(r.yieldOnCost.valuePercent)}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }} title={r.dividendYield.reason ?? undefined}>{pct(r.dividendYield.valuePercent)}</td>
                            <td style={{ padding: '6px 8px' }}>
                              <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedAssetId(r.assetId)} style={{ minHeight: '44px' }}>
                                Detalhes
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '8px 0 0' }}>
                  "—" = base não comprovada (nunca zero). YoC exige custo médio conhecido + posição aberta + base por unidade reconciliada; DY exige cotação válida e recente. Sem recomendação de investimento.
                </p>
              </Card>
            </>
          )}

          <div id="analytics-sec-metas"><SectionTitle>Metas de renda passiva</SectionTitle></div>
          <Card style={{ padding: spacing.md }} data-testid="analytics-goals">
            <div style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ width: '200px' }}>
                <Input label="Meta mensal (R$)" inputMode="decimal" placeholder="Ex.: 1000" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} />
              </div>
              <div style={{ width: '210px' }}>
                <Input label="Taxa anual hipotética (%)" inputMode="decimal" placeholder="Opcional — simulação patrimonial" value={rateInput} onChange={(e) => setRateInput(e.target.value)} />
              </div>
            </div>
            {goalInvalid && <p role="alert" style={{ color: colors.warning, fontSize: '0.85rem' }}>Meta inválida: informe um número decimal positivo (ex.: 1000 ou 1500.50).</p>}
            {goalNonPositive && <p role="alert" style={{ color: colors.warning, fontSize: '0.85rem' }}>A meta deve ser maior que zero.</p>}
            {rateInvalid && <p role="alert" style={{ color: colors.warning, fontSize: '0.85rem' }}>Taxa inválida: informe um número decimal maior ou igual a zero.</p>}
            <div style={{ display: 'flex', gap: spacing.xs, flexWrap: 'wrap', marginTop: spacing.sm }}>
              {['500', '1000', '2000', '3000', '5000'].map((v) => (
                <Button key={v} type="button" variant={goalInput === v ? 'primary' : 'secondary'} size="sm" onClick={() => setGoalInput(v)} style={{ minHeight: '44px' }}>
                  R$ {Number(v).toLocaleString('pt-BR')}/mês
                </Button>
              ))}
            </div>
            {s.goals.monthlyGoalNet ? (
              <div style={{ marginTop: spacing.md }}>
                <div style={{ fontSize: '0.85rem', color: colors.textPrimary }}>
                  Meta anual equivalente: <strong>{money(s.goals.annualGoalNet, s.currency)}</strong>
                  {s.goals.progressPercent !== null ? (
                    <>
                      {' · '}
                      {s.goals.progressBasisKind === 'COMPLETE_AVERAGE' ? (
                        <>Progresso comprovado: <strong>{pct(s.goals.progressPercent)}</strong></>
                      ) : (
                        <>Progresso indicativo: <strong>{pct(s.goals.progressPercent)}</strong></>
                      )}
                      {s.goals.monthlyDifferenceNet ? ` (diferença mensal ${money(s.goals.monthlyDifferenceNet, s.currency)})` : ''}
                    </>
                  ) : (
                    ' · Progresso indisponível: sem média mensal confiável no período (base insuficiente).'
                  )}
                </div>
                {s.goals.progressPercent !== null && (
                  <div
                    style={{ height: '10px', borderRadius: '5px', backgroundColor: colors.surfaceElevated, marginTop: spacing.sm, overflow: 'hidden' }}
                    role="progressbar"
                    aria-valuenow={Math.min(100, Math.max(0, Number(s.goals.progressPercent)))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Progresso da meta mensal"
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.min(100, Math.max(0, Number(s.goals.progressPercent)))}%`,
                        backgroundColor: s.goals.progressBasisKind === 'COMPLETE_AVERAGE' ? colors.positive : colors.warning,
                      }}
                    />
                  </div>
                )}
                <p style={{ fontSize: '0.78rem', color: colors.textSecondary, margin: '8px 0 0' }}>
                  {s.goals.progressBasisKind === 'COMPLETE_AVERAGE'
                    ? 'Base: média de período com cobertura completa.'
                    : s.goals.progressBasisKind === 'REGISTERED_AVERAGE'
                      ? 'Base: média dos meses registrados (cobertura parcial — progresso indicativo, não comprova renda recorrente).'
                      : 'Base indisponível.'}
                  {rateZero
                    ? ' Taxa zero não produz patrimônio teórico.'
                    : s.goals.hypotheticalWealthNeeded
                      ? ` Patrimônio teórico necessário a ${s.goals.hypotheticalRatePercent}% a.a.: ${money(s.goals.hypotheticalWealthNeeded, s.currency)} (simulação com taxa informada por você; não é recomendação nem garantia).`
                      : ' Informe uma taxa anual hipotética maior que zero para simular o patrimônio necessário.'}
                </p>
              </div>
            ) : (
              !goalInvalid && !goalNonPositive && <p style={{ fontSize: '0.85rem', color: colors.textSecondary }}>Informe uma meta mensal válida (número decimal positivo, ex.: 1000).</p>
            )}
          </Card>

          <div id="analytics-sec-calendario"><SectionTitle>Calendário de proventos</SectionTitle></div>
          <div style={{ display: 'flex', gap: spacing.md, alignItems: 'flex-end' }}>
            <div style={{ width: '150px' }}>
              <Select
                label="Ano do calendário"
                value={String(calendarYear)}
                onChange={(e) => {
                  setCalendarYear(Number(e.target.value));
                  setSelectedMonth(null);
                }}
                options={[currentYear - 1, currentYear, currentYear + 1].map((y) => ({ value: String(y), label: String(y) }))}
              />
            </div>
          </div>
          {cal && (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(190px, 100%), 1fr))',
                  gap: spacing.sm,
                  marginTop: spacing.md,
                }}
                data-testid="analytics-calendar"
              >
                {cal.months.map((m) => {
                  const active = selectedMonth === m.competence;
                  return (
                    <button
                      key={m.competence}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedMonth(active ? null : m.competence)}
                      style={{
                        textAlign: 'left',
                        minHeight: '44px',
                        padding: spacing.sm,
                        borderRadius: `${borderRadius.md}px`,
                        border: `1px solid ${active ? colors.accent : colors.border}`,
                        backgroundColor: active ? colors.surfaceElevated : colors.surface,
                        color: colors.textPrimary,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{formatCompetencePt(m.competence)}</div>
                      <div style={{ fontSize: '0.72rem', color: colors.textSecondary, marginTop: '4px', lineHeight: 1.5 }}>
                        Recebido: {m.receivedNet === null ? 'Dados insuficientes' : `${money(m.receivedNet, s.currency)} (${m.receivedCount})`}
                        <br />
                        Futuro: {money(m.futureNet, s.currency)} ({m.futureCount})
                        <br />
                        Não confirmado: {money(m.pastDueUnconfirmedNet, s.currency)} ({m.pastDueCount})
                        <br />
                        {formatDataQualityLabel(m.dataQuality)}
                      </div>
                    </button>
                  );
                })}
              </div>
              {selectedCalMonth && (
                <Card style={{ padding: spacing.md, marginTop: spacing.md }} data-testid="analytics-calendar-month-detail">
                  <div style={{ fontWeight: 700, color: colors.textPrimary }}>{formatCompetencePt(selectedCalMonth.competence)}</div>
                  {selectedCalMonth.events.length === 0 ? (
                    <p style={{ color: colors.textSecondary }}>
                      {selectedCalMonth.dataQuality === 'INSUFFICIENT_DATA'
                        ? 'Dados insuficientes neste mês — nenhum evento canônico registrado.'
                        : 'Nenhum evento canônico neste mês.'}
                    </p>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', marginTop: spacing.sm }}>
                      <thead>
                        <tr style={{ color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem' }}>
                          <th style={{ padding: '6px 8px' }}>Ativo</th>
                          <th style={{ padding: '6px 8px' }}>Tipo</th>
                          <th style={{ padding: '6px 8px' }}>Pagamento</th>
                          <th style={{ padding: '6px 8px' }}>Situação</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Valor líquido</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedCalMonth.events.map((e) => (
                          <tr key={e.identityKey} style={{ borderBottom: `1px solid ${colors.border}` }}>
                            <td style={{ padding: '6px 8px', fontWeight: 600 }}>{e.ticker}</td>
                            <td style={{ padding: '6px 8px' }}>{formatIncomeTypeLabel(e.incomeType)}</td>
                            <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{formatCivilDateBr(e.paymentDate)}</td>
                            <td style={{ padding: '6px 8px' }}>
                              <Badge variant={e.bucket === 'RECEIVED' ? 'positive' : e.bucket === 'FUTURE' ? 'info' : 'warning'}>
                                {e.bucket === 'RECEIVED' ? 'Recebido' : e.bucket === 'FUTURE' ? 'A receber' : 'Não confirmado'}
                              </Badge>
                            </td>
                            <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(e.netAmount, s.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Card>
              )}
              <Card style={{ padding: spacing.md, marginTop: spacing.md }} data-testid="analytics-calendar-undated">
                <div style={{ fontWeight: 700, color: colors.textPrimary }}>
                  Direitos sem data definida ({cal.undated.length})
                </div>
                {cal.undated.length === 0 ? (
                  <p style={{ color: colors.textSecondary }}>Nenhum direito adquirido sem data definida.</p>
                ) : (
                  <p style={{ fontSize: '0.85rem', color: colors.textSecondary }}>
                    {cal.undated.map((e) => `${e.ticker} ${money(e.netAmount, e.currency)}`).join(' · ')}
                  </p>
                )}
                <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '8px 0 0' }}>
                  Calendário apenas com pagamentos canônicos registrados — candidatos da Revisão não incluídos; sem estimativas por frequência histórica. Cobertura do provedor parcial (3 de 47 ativos na última consulta conhecida) pode ocultar pagamentos ainda não identificados.
                </p>
              </Card>
            </>
          )}

          <SectionTitle>Qualidade e cobertura dos dados</SectionTitle>
          <Card style={{ padding: spacing.md }} data-testid="analytics-quality">
            <div style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', fontSize: '0.85rem', color: colors.textSecondary }}>
              <span>Meses completos: <strong style={{ color: colors.textPrimary }}>{s.quality.completeMonths}</strong></span>
              <span>Parciais: <strong style={{ color: colors.textPrimary }}>{s.quality.partialMonths}</strong></span>
              <span>Sem cobertura: <strong style={{ color: colors.textPrimary }}>{s.quality.insufficientMonths}</strong></span>
              <span>Recebidos sem discriminação de bruto/imposto: <strong style={{ color: colors.textPrimary }}>{s.quality.undiscriminatedGrossCount}</strong></span>
              <span>Provisionados sem data: <strong style={{ color: colors.textPrimary }}>{s.quality.undatedProvisionedCount}</strong></span>
              <span>Moeda estrangeira excluída: <strong style={{ color: colors.textPrimary }}>{s.quality.foreignExcludedCount}</strong></span>
            </div>
            <p style={{ fontSize: '0.78rem', color: colors.textMuted, margin: '8px 0 0' }}>
              Cobertura do período selecionado = {formatDataQualityLabel(s.quality.overallDataQuality)}. Ausência de cobertura não significa ausência de renda; zero comprovado só ocorre com cobertura completa.
            </p>
          </Card>
        </>
      )}

      <Modal
        isOpen={selectedAssetId !== null}
        onClose={() => setSelectedAssetId(null)}
        title={detail ? `${detail.ticker} — análise no período` : 'Detalhe do ativo'}
        maxWidth="760px"
      >
        {assetDetailQ.isLoading ? (
          <p>Carregando detalhe…</p>
        ) : detail ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
            <div style={{ fontSize: '0.9rem', color: colors.textPrimary }}>
              <strong>{detail.ticker}</strong> · {classLabel(detail.assetClass)} · Recebido no período:{' '}
              <strong>{money(detail.totalReceivedNet, s?.currency ?? 'BRL')}</strong> · {detail.paymentCount} pagamento(s) · Último:{' '}
              {formatCivilDateBr(detail.lastPaymentDate)}
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: colors.textSecondary, fontWeight: 700 }}>Composição por tipo</div>
              {detail.compositionByType.map((b) => (
                <div key={b.key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginTop: '4px' }}>
                  <span>{b.label}</span>
                  <span>
                    {money(b.netTotal, s?.currency ?? 'BRL')} · {pct(b.sharePercent)}
                  </span>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: colors.textSecondary, fontWeight: 700 }}>Recebido por ano</div>
              {detail.annualSeries.map((y) => (
                <div key={y.year} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginTop: '4px' }}>
                  <span>{y.year} ({formatDataQualityLabel(y.dataQuality)})</span>
                  <span>{y.receivedNet === null ? 'Dados insuficientes' : money(y.receivedNet, s?.currency ?? 'BRL')}</span>
                </div>
              ))}
            </div>
            {economicDetailQ.data?.row && (
              <div>
                <div style={{ fontSize: '0.72rem', color: colors.textSecondary, fontWeight: 700 }}>Base econômica (TTM)</div>
                <div style={{ fontSize: '0.85rem', color: colors.textSecondary, marginTop: '4px', lineHeight: 1.5 }}>
                  Posição: {economicDetailQ.data.row.positionStatus === 'OPEN' ? 'Em carteira' : economicDetailQ.data.row.positionStatus === 'CLOSED' ? 'Encerrada' : 'Indeterminada'} · Qtd. atual:{' '}
                  {economicDetailQ.data.row.quantityNow ?? '—'}
                  <br />
                  Custo médio: {economicDetailQ.data.row.averageCost !== null ? money(economicDetailQ.data.row.averageCost, economicDetailQ.data.row.currency) : 'Desconhecido'} · Custo total:{' '}
                  {economicDetailQ.data.row.totalCost !== null ? money(economicDetailQ.data.row.totalCost, economicDetailQ.data.row.currency) : 'Desconhecido'}
                  <br />
                  Cotação: {economicDetailQ.data.row.quoteClose !== null ? `${money(economicDetailQ.data.row.quoteClose, economicDetailQ.data.row.currency)} em ${formatCivilDateBr(economicDetailQ.data.row.quoteDate)} (${economicDetailQ.data.row.quoteProvider ?? ''})` : 'Indisponível'}
                  {' · '}Mercado: {money(economicDetailQ.data.row.marketValue, economicDetailQ.data.row.currency)}
                  <br />
                  Proventos TTM por unidade (base atual): {economicDetailQ.data.row.ttmPerUnitNet !== null ? money(economicDetailQ.data.row.ttmPerUnitNet, economicDetailQ.data.row.currency) : 'Não comprovado'}
                  {economicDetailQ.data.row.perUnitBasis ? ` (${economicDetailQ.data.row.perUnitBasis === 'GROSS' ? 'bruto' : 'valor informado pela fonte'})` : ''}
                  <br />
                  Yield on Cost:{' '}
                  {economicDetailQ.data.row.yieldOnCost.valuePercent !== null
                    ? pct(economicDetailQ.data.row.yieldOnCost.valuePercent)
                    : (economicDetailQ.data.row.yieldOnCost.reason ?? 'Indisponível')}
                  <br />
                  Dividend Yield:{' '}
                  {economicDetailQ.data.row.dividendYield.valuePercent !== null
                    ? pct(economicDetailQ.data.row.dividendYield.valuePercent)
                    : (economicDetailQ.data.row.dividendYield.reason ?? 'Indisponível')}
                  {economicDetailQ.data.row.proposedAssetClass && (
                    <>
                      <br />
                      Classificação: aplicada {classLabel(economicDetailQ.data.row.assetClass)} · proposta (não aplicada){' '}
                      {classLabel(economicDetailQ.data.row.proposedAssetClass)}
                      {economicDetailQ.data.row.classificationQuality ? ` · ${economicDetailQ.data.row.classificationQuality}` : ''}
                    </>
                  )}
                </div>
              </div>
            )}
            <div style={{ fontSize: '0.85rem', color: colors.textSecondary }}>
              Próximos pagamentos canônicos: {detail.upcomingCanonical.length} · Sem data definida: {detail.undatedCanonical.length}
              <br />
              Yield on Cost: {detail.yieldOnCostPercent !== null ? pct(detail.yieldOnCostPercent) : detail.yieldOnCostReason}
            </div>
            <div style={{ display: 'flex', gap: spacing.sm, flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  onViewAssetHistory(detail.ticker);
                  setSelectedAssetId(null);
                }}
                style={{ minHeight: '44px' }}
              >
                Ver histórico deste ativo
              </Button>
              <Button type="button" variant="secondary" onClick={() => setSelectedAssetId(null)} style={{ minHeight: '44px' }}>
                Fechar
              </Button>
            </div>
          </div>
        ) : (
          <p>Sem detalhe analítico para este ativo no período.</p>
        )}
      </Modal>
    </div>
  );
};
