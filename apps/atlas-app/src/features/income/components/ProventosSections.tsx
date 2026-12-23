/**
 * APP-26E-HV01-R1/R2 — Desktop Proventos workspace.
 * Four internal tabs (Visão geral / Agenda / Histórico / Revisão) over the
 * canonical income APIs. Zero financial computation in the client: server
 * decimal strings are rendered via formatters; history totals and agenda
 * subtotals come from the server; review filtering/pagination/sorting is
 * presentation-only over the already-fetched candidate projection.
 * Approve/reject/apply remain individual, fingerprint-bound and server-gated
 * (Owner schema 65 always denies; scratch positive guard unchanged).
 */
import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { colors, borderRadius, spacing, formatCurrency, formatPercentage } from '@atlas/ui';
import { Badge, Button, Card, Input, Modal, Select } from '../../../components/ui';
import { incomeApi, type IncomeHistoryFilters } from '../api';
import {
  useAssistedCandidates,
  useIncomeHistory,
  useIncomeHistoryTotals,
  useIncomeMonthly,
  useIncomeSummary,
  useIncomeUpcoming,
} from '../hooks';
import type {
  AssistedCandidateDto,
  IncomeComparativeDto,
  IncomeEventDto,
} from '../types';
import {
  formatBlockingReason,
  formatBlockingReasonShort,
  formatCandidateTypeLabel,
  formatCivilDateBr,
  formatComparativePeriod,
  formatComparativeReasonCopy,
  formatCompetencePt,
  formatDataQualityLabel,
  formatIncomeStatusLabel,
  formatIncomeTypeLabel,
  formatTemporalClassificationLabel,
} from '../labels';
import { IncomeMonthlyChartDesktop } from './IncomeMonthlyChartDesktop';
import { AnalyticsSection } from './AnalyticsSection';
import { ProjectionSection } from './ProjectionSection';
import { ReinvestmentSection } from './ReinvestmentSection';
import { FinancialGoalSection } from './FinancialGoalSection';

function money(v: string | null | undefined, currency = 'BRL'): string {
  if (v === null || v === undefined) return '—';
  return formatCurrency(v, currency);
}

function qualityVariant(quality: string): 'positive' | 'warning' | 'neutral' {
  return quality === 'COMPLETE' ? 'positive' : quality === 'PARTIAL' ? 'warning' : 'neutral';
}

function DataQualityBadgeDesktop({ quality }: { quality: string }) {
  return <Badge variant={qualityVariant(quality)}>{formatDataQualityLabel(quality)}</Badge>;
}

/** Distinguishes source tranches of identical rows (e.g. ISAE4 T1/T2/T3). */
function sourceTrancheRef(e: IncomeEventDto): string | null {
  const ref = e.provenance?.sourceReference ?? null;
  if (!ref) return null;
  const parts = ref.split(':');
  return parts[parts.length - 1] ?? null;
}

const SOURCE_LABELS: Record<string, string> = {
  B3_FILE: 'B3',
  XP_FILE: 'XP (corretora)',
  PROVIDER: 'Provedor comercial',
  MANUAL: 'Manual',
  LEDGER_TRANSACTION: 'Extrato/ledger',
  AVENUE: 'Avenue',
};

/**
 * APP-26E-HV01-R2 — XP gross/net semantics (proven in b3-income.ts:519):
 * the XP PDF reports a provisioned value WITHOUT a separate IRRF column, so
 * gross is not discriminated. B3 JCP rows are likewise net-credited without
 * separated withholding. Presentation must never claim known gross/zero tax.
 */
function isUndiscriminatedGross(e: IncomeEventDto): boolean {
  if (e.withholdingTax !== null) return false;
  const src = e.provenance?.sourceType;
  return src === 'XP_FILE' || (src === 'B3_FILE' && e.incomeType === 'JCP');
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: colors.textPrimary, margin: `${spacing.lg}px 0 ${spacing.sm}px` }}>
      {children}
    </h2>
  );
}

function StatCard({
  testId,
  label,
  value,
  hint,
  quality,
  mutedValue = false,
}: {
  testId: string;
  label: string;
  value: string;
  hint?: string;
  quality?: string;
  mutedValue?: boolean;
}) {
  return (
    <Card style={{ padding: spacing.md, minWidth: 0 }} data-testid={testId}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: colors.textSecondary }}>{label}</span>
        {quality && <DataQualityBadgeDesktop quality={quality} />}
      </div>
      <div
        style={{
          fontSize: mutedValue ? '1.125rem' : '1.5rem',
          fontWeight: 700,
          letterSpacing: '-0.3px',
          color: mutedValue ? colors.textMuted : colors.textPrimary,
          marginTop: '8px',
        }}
      >
        {value}
      </div>
      {hint && (
        <div style={{ fontSize: '0.75rem', color: colors.textSecondary, lineHeight: 1.35, marginTop: '4px' }}>{hint}</div>
      )}
    </Card>
  );
}

function ComparativeCardDesktop({
  title,
  metric,
  currency,
}: {
  title: string;
  metric: IncomeComparativeDto;
  currency: string;
}) {
  const comparable = metric.comparable && metric.deltaPercent !== null;
  const positive = comparable && !metric.deltaPercent!.startsWith('-') && metric.deltaPercent !== '0.00';
  const negative = comparable && metric.deltaPercent!.startsWith('-');
  return (
    <Card style={{ padding: spacing.md, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>{title}:</span>
        <DataQualityBadgeDesktop quality={metric.dataQuality} />
      </div>
      <div style={{ fontSize: '0.75rem', color: colors.textSecondary, marginTop: '4px' }}>
        {formatComparativePeriod(metric.currentPeriod)} vs. {formatComparativePeriod(metric.priorPeriod)}
      </div>
      {comparable ? (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: spacing.sm, marginTop: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '1.25rem',
              fontWeight: 700,
              color: positive ? colors.positive : negative ? colors.negative : colors.textPrimary,
            }}
          >
            {positive ? '↑ ' : negative ? '↓ ' : ''}
            {formatPercentage(metric.deltaPercent, { showSign: true })}
          </span>
          <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            ({formatCurrency(metric.deltaNet, currency)})
          </span>
        </div>
      ) : (
        <div style={{ marginTop: '8px' }}>
          <span style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textSecondary }}>Comparação indisponível</span>
          <p style={{ fontSize: '0.75rem', color: colors.textMuted, lineHeight: 1.4, margin: '4px 0 0' }}>
            {formatComparativeReasonCopy(metric.reason, metric.note)}
          </p>
        </div>
      )}
    </Card>
  );
}

function DetailRows({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
        gap: '8px 24px',
        margin: '12px 0 0',
        fontSize: '0.85rem',
      }}
    >
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt style={{ color: colors.textSecondary, fontSize: '0.72rem' }}>{k}</dt>
          <dd style={{ margin: '2px 0 0', color: colors.textPrimary, wordBreak: 'break-all' }}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function EventDetailPanel({ event, onClose }: { event: IncomeEventDto; onClose: () => void }) {
  const undiscriminated = isUndiscriminatedGross(event);
  const rows: Array<[string, string]> = [
    ['Ativo', event.ticker],
    ['Tipo', formatIncomeTypeLabel(event.incomeType)],
    ['Situação', formatIncomeStatusLabel(event.status)],
    ['Declaração', formatCivilDateBr(event.declaredDate)],
    ['Data COM', formatCivilDateBr(event.recordDate)],
    ['Data ex', formatCivilDateBr(event.exDate)],
    ['Pagamento', formatCivilDateBr(event.paymentDate)],
    ['Quantidade elegível', event.eligibleQuantity ?? 'Não informado'],
    ['Valor por unidade', event.amountPerUnit ?? 'Não informado'],
    ['Valor bruto', undiscriminated ? 'Não informado (valor da corretora)' : money(event.grossAmount, event.currency)],
    [
      'Imposto retido',
      undiscriminated ? 'Não informado (sem discriminação na fonte)' : event.withholdingTax !== null ? money(event.withholdingTax, event.currency) : '—',
    ],
    ['Valor líquido', money(event.netAmount, event.currency)],
    [
      'Fonte',
      event.provenance
        ? `${SOURCE_LABELS[event.provenance.sourceType] ?? event.provenance.sourceType} — ${event.provenance.sourceName}`
        : '—',
    ],
    ['Referência da fonte', event.provenance?.sourceReference ?? '—'],
    ['Identificador externo', event.provenance?.externalId ?? '—'],
    ['Identidade do evento', event.identityKey],
    ['Revisão canônica', String(event.latestRevisionNumber)],
  ];
  return (
    <Card style={{ padding: spacing.md, marginTop: spacing.sm }} data-testid="desktop-event-detail">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <h3 style={{ margin: 0, fontSize: '1rem', color: colors.textPrimary }}>{event.ticker} — detalhe do evento</h3>
        <Button type="button" variant="secondary" size="sm" onClick={onClose} style={{ minHeight: '44px' }}>
          Fechar
        </Button>
      </div>
      {undiscriminated && (
        <p style={{ fontSize: '0.8rem', color: colors.textSecondary, margin: '8px 0 0' }}>
          Valor informado pela corretora, sem discriminação de bruto e imposto na fonte. O líquido exibido é o valor informado.
        </p>
      )}
      <DetailRows rows={rows} />
    </Card>
  );
}

function AgendaTable({
  events,
  emptyText,
  pastDue = false,
  onSelect,
}: {
  events: readonly IncomeEventDto[];
  emptyText: string;
  pastDue?: boolean;
  onSelect: (e: IncomeEventDto) => void;
}) {
  if (events.length === 0) return <p style={{ color: colors.textSecondary, margin: 0 }}>{emptyText}</p>;
  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
        <thead>
          <tr style={{ borderBottom: `1px solid ${colors.border}`, color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem' }}>
            <th style={{ padding: '0.625rem 0.75rem' }}>Pagamento previsto</th>
            <th style={{ padding: '0.625rem 0.75rem' }}>Ativo</th>
            <th style={{ padding: '0.625rem 0.75rem' }}>Tipo</th>
            <th style={{ padding: '0.625rem 0.75rem' }}>Data COM</th>
            <th style={{ padding: '0.625rem 0.75rem' }}>Situação</th>
            <th style={{ padding: '0.625rem 0.75rem', textAlign: 'right' }}>Valor líquido</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => {
            const tranche = sourceTrancheRef(e);
            return (
              <tr
                key={e.identityKey}
                tabIndex={0}
                role="button"
                aria-label={`${e.ticker}, ${formatIncomeTypeLabel(e.incomeType)}, pagamento ${formatCivilDateBr(e.paymentDate)}`}
                onClick={() => onSelect(e)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    onSelect(e);
                  }
                }}
                style={{ borderBottom: `1px solid ${colors.border}`, cursor: 'pointer' }}
              >
                <td style={{ padding: '0.75rem', whiteSpace: 'nowrap', color: colors.textPrimary }}>{formatCivilDateBr(e.paymentDate)}</td>
                <td style={{ padding: '0.75rem', fontWeight: 600, color: colors.textPrimary }}>
                  {e.ticker}
                  {tranche && (
                    <span
                      style={{ display: 'block', fontSize: '0.68rem', fontWeight: 400, color: colors.textMuted }}
                      title={e.provenance?.sourceReference ?? undefined}
                    >
                      ref. {tranche}
                    </span>
                  )}
                </td>
                <td style={{ padding: '0.75rem', color: colors.textSecondary }}>{formatIncomeTypeLabel(e.incomeType)}</td>
                <td style={{ padding: '0.75rem', color: colors.textSecondary, whiteSpace: 'nowrap' }}>{formatCivilDateBr(e.recordDate)}</td>
                <td style={{ padding: '0.75rem' }}>
                  <Badge variant={pastDue ? 'warning' : 'info'}>
                    {pastDue ? 'Recebimento não confirmado' : formatIncomeStatusLabel(e.status)}
                  </Badge>
                </td>
                <td style={{ padding: '0.75rem', textAlign: 'right', fontWeight: 600, color: colors.textPrimary, whiteSpace: 'nowrap' }}>
                  {money(e.netAmount, e.currency)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type WorkspaceTab = 'overview' | 'agenda' | 'history' | 'analytics' | 'projection' | 'reinvestment' | 'goals' | 'review';

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'history', label: 'Histórico' },
  { id: 'analytics', label: 'Análises' },
  { id: 'projection', label: 'Projeções' },
  { id: 'reinvestment', label: 'Reinvestimento' },
  { id: 'goals', label: 'Metas' },
  { id: 'review', label: 'Revisão' },
];

// ---------- Review queue helpers (presentation-only) ----------
type ReviewSegment = 'relevant' | 'announced' | 'blocked' | 'applied' | 'rejected' | 'all';

function candidateDecisionStatus(c: AssistedCandidateDto): string {
  const fromDecision = (c.latestDecision?.status ?? '').toUpperCase();
  if (fromDecision) return fromDecision;
  return (c.applicationStatus ?? '').toUpperCase();
}

function reviewSegmentOf(c: AssistedCandidateDto): ReviewSegment[] {
  const segs: ReviewSegment[] = ['all'];
  const decision = candidateDecisionStatus(c);
  const applied = decision.includes('APPLIED') || decision.includes('INCORPORAD');
  const rejected = decision.includes('REJECTED') || decision.includes('REJEITAD');
  if (applied) segs.push('applied');
  if (rejected) segs.push('rejected');
  if (c.approvable) segs.push('relevant');
  if (c.temporalClassification === 'FUTURE_RECORD_DATE' || c.proposedCanonicalStatus === 'ANNOUNCED') {
    segs.push('announced');
  }
  if (!applied && !rejected && !c.approvable && c.blockingReasons.length > 0) segs.push('blocked');
  return segs;
}

const TEMPORAL_RANK: Record<string, number> = {
  ENTITLED_FUTURE_PAYMENT: 0,
  ENTITLED_PAYMENT_DATE_UNKNOWN: 1,
  FUTURE_RECORD_DATE: 2,
  PAST_DUE_UNCONFIRMED_PAYMENT: 3,
  HISTORICAL_PAYMENT_CONFIRMED: 4,
};

export const ProventosDesktop: React.FC<{ portfolioId: string }> = ({ portfolioId }) => {
  const queryClient = useQueryClient();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');

  const summary = useIncomeSummary(portfolioId);
  const monthly = useIncomeMonthly(portfolioId, year);
  const upcoming = useIncomeUpcoming(portfolioId);
  const [historyFilters, setHistoryFilters] = useState<IncomeHistoryFilters>({});
  const history = useIncomeHistory(portfolioId, historyFilters);
  const historyTotals = useIncomeHistoryTotals(portfolioId, historyFilters);
  const candidates = useAssistedCandidates(portfolioId);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmApproveId, setConfirmApproveId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<IncomeEventDto | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [closedAgendaGroups, setClosedAgendaGroups] = useState<ReadonlySet<string>>(new Set());

  // Review workspace state (presentation-only filtering/pagination/sorting)
  const [reviewSegment, setReviewSegment] = useState<ReviewSegment>('relevant');
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewType, setReviewType] = useState('');
  const [reviewTemporal, setReviewTemporal] = useState('');
  const [reviewReason, setReviewReason] = useState('');
  const [reviewPeriod, setReviewPeriod] = useState('');
  const [reviewSort, setReviewSort] = useState<'priority' | 'payment' | 'ticker'>('priority');
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewPageSize, setReviewPageSize] = useState(25);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['desktop-income-summary', portfolioId] });
    void queryClient.invalidateQueries({ queryKey: ['desktop-income-monthly', portfolioId] });
    void queryClient.invalidateQueries({ queryKey: ['desktop-income-upcoming', portfolioId] });
    void queryClient.invalidateQueries({ queryKey: ['desktop-income-history', portfolioId] });
    void queryClient.invalidateQueries({ queryKey: ['desktop-income-history-totals', portfolioId] });
    void queryClient.invalidateQueries({ queryKey: ['desktop-income-candidates', portfolioId] });
  };

  const approveMut = useMutation({
    mutationFn: (c: AssistedCandidateDto) =>
      incomeApi.approve(portfolioId, c.candidateId, c.previewFingerprint, `desktop-approve-${c.candidateId}`),
    onSuccess: async (d, c) => {
      try {
        await incomeApi.apply(portfolioId, c.candidateId, d.decisionId, `desktop-apply-${c.candidateId}`);
        setActionError(null);
        invalidateAll();
      } catch (e) {
        setActionError(e instanceof Error ? e.message : 'Falha ao aplicar candidato.');
      }
    },
    onError: (e) => setActionError(e instanceof Error ? e.message : 'Falha ao aprovar candidato.'),
    onSettled: () => setBusyId(null),
  });
  const rejectMut = useMutation({
    mutationFn: (c: AssistedCandidateDto) =>
      incomeApi.reject(portfolioId, c.candidateId, `desktop-reject-${c.candidateId}`),
    onSuccess: () => invalidateAll(),
    onError: (e) => setActionError(e instanceof Error ? e.message : 'Falha ao rejeitar candidato.'),
    onSettled: () => setBusyId(null),
  });

  const months = monthly.data?.months ?? [];
  const s = summary.data;
  const currentMonthBucket = months.find((m) => m.competence === s?.currentMonth);
  const currentMonthQuality =
    currentMonthBucket?.dataQuality ?? s?.comparatives.monthOverMonth.dataQuality ?? s?.dataQuality ?? 'INSUFFICIENT_DATA';
  const currentMonthIsMissing =
    currentMonthQuality === 'INSUFFICIENT_DATA' && (!s || s.monthReceived.eventCount === 0);
  const ytdIsMissing =
    s !== undefined && s.annualSummary.dataQuality === 'INSUFFICIENT_DATA' && s.ytdReceived.eventCount === 0;
  const ttmIsMissing =
    s !== undefined && s.trailing12Months.dataQuality === 'INSUFFICIENT_DATA' && s.trailing12Months.payingAssetsCount === 0;
  const totalProvisionedCount = s ? s.receivableBalance.datedCount + s.receivableBalance.unknownPaymentDateCount : 0;

  const up = upcoming.data;
  const futureDated = useMemo(() => {
    if (!up) return [];
    if (up.futureDated) return [...up.futureDated];
    return up.dated.filter((e) => e.paymentDate !== null && e.paymentDate >= up.referenceDate);
  }, [up]);
  const pastDueUnconfirmed = useMemo(() => {
    if (!up) return [];
    if (up.pastDueUnconfirmed) return [...up.pastDueUnconfirmed];
    return up.dated.filter((e) => e.paymentDate !== null && e.paymentDate < up.referenceDate);
  }, [up]);

  const historyEvents = useMemo(() => (history.data?.pages ?? []).flatMap((p) => p.data), [history.data]);
  const historyTotalCount = history.data?.pages[0]?.meta.totalCount ?? 0;

  const cand = candidates.data;
  const selected = cand?.candidates.find((c) => c.candidateId === selectedId) ?? null;
  const isLoading = summary.isLoading || monthly.isLoading;
  const firstError = summary.error ?? monthly.error ?? upcoming.error ?? history.error ?? candidates.error;

  // ----- Review derived presentation state -----
  const reviewSegments = useMemo(() => {
    const all = cand?.candidates ?? [];
    const count = (seg: ReviewSegment) => all.filter((c) => reviewSegmentOf(c).includes(seg)).length;
    return [
      { id: 'relevant' as ReviewSegment, label: 'Para revisão', count: count('relevant') },
      { id: 'announced' as ReviewSegment, label: 'Anunciados', count: count('announced') },
      { id: 'blocked' as ReviewSegment, label: 'Bloqueados', count: count('blocked') },
      { id: 'applied' as ReviewSegment, label: 'Incorporados', count: count('applied') },
      { id: 'rejected' as ReviewSegment, label: 'Rejeitados', count: count('rejected') },
      { id: 'all' as ReviewSegment, label: 'Todos', count: all.length },
    ];
  }, [cand]);

  const reviewReasonOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of cand?.candidates ?? []) for (const r of c.blockingReasons) set.add(r.split(':')[0] ?? r);
    return [...set].sort();
  }, [cand]);

  const reviewPeriodOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of cand?.candidates ?? []) if (c.paymentDate) set.add(c.paymentDate.slice(0, 7));
    return [...set].sort();
  }, [cand]);

  const filteredCandidates = useMemo(() => {
    const all = cand?.candidates ?? [];
    const search = reviewSearch.trim().toLowerCase();
    const filtered = all.filter((c) => {
      if (!reviewSegmentOf(c).includes(reviewSegment)) return false;
      if (search && !c.ticker.toLowerCase().includes(search)) return false;
      if (reviewType && c.incomeType !== reviewType) return false;
      if (reviewTemporal && c.temporalClassification !== reviewTemporal) return false;
      if (reviewReason && !c.blockingReasons.some((r) => (r.split(':')[0] ?? r) === reviewReason)) return false;
      if (reviewPeriod && !(c.paymentDate ?? '').startsWith(reviewPeriod)) return false;
      return true;
    });
    const byPriority = (a: AssistedCandidateDto, b: AssistedCandidateDto): number => {
      if (a.approvable !== b.approvable) return a.approvable ? -1 : 1;
      const ra = TEMPORAL_RANK[a.temporalClassification] ?? 9;
      const rb = TEMPORAL_RANK[b.temporalClassification] ?? 9;
      if (ra !== rb) return ra - rb;
      const pa = a.paymentDate ?? '9999-99-99';
      const pb = b.paymentDate ?? '9999-99-99';
      if (pa !== pb) return pa < pb ? -1 : 1;
      if (a.ticker !== b.ticker) return a.ticker < b.ticker ? -1 : 1;
      return a.candidateId < b.candidateId ? -1 : 1;
    };
    const sorted = [...filtered];
    if (reviewSort === 'priority') sorted.sort(byPriority);
    else if (reviewSort === 'payment')
      sorted.sort((a, b) => {
        const pa = a.paymentDate ?? '9999-99-99';
        const pb = b.paymentDate ?? '9999-99-99';
        if (pa !== pb) return pa < pb ? -1 : 1;
        return byPriority(a, b);
      });
    else
      sorted.sort((a, b) => {
        if (a.ticker !== b.ticker) return a.ticker < b.ticker ? -1 : 1;
        return byPriority(a, b);
      });
    return sorted;
  }, [cand, reviewSegment, reviewSearch, reviewType, reviewTemporal, reviewReason, reviewPeriod, reviewSort]);

  const reviewPageCount = Math.max(1, Math.ceil(filteredCandidates.length / reviewPageSize));
  const safeReviewPage = Math.min(reviewPage, reviewPageCount);
  const reviewPageItems = filteredCandidates.slice((safeReviewPage - 1) * reviewPageSize, safeReviewPage * reviewPageSize);

  const resetReviewPage = () => setReviewPage(1);

  const toggleAgendaGroup = (id: string) =>
    setClosedAgendaGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderAgendaGroup = (params: {
    id: string;
    testId: string;
    title: string;
    description: string;
    events: readonly IncomeEventDto[];
    subtotalLabel?: string;
    subtotalValue?: string;
    pastDue?: boolean;
    currency: string;
  }) => {
    const closed = closedAgendaGroups.has(params.id);
    return (
      <div key={params.id}>
        <SectionTitle>{params.title}</SectionTitle>
        <p style={{ fontSize: '0.82rem', color: colors.textSecondary, margin: '0 0 8px' }}>{params.description}</p>
        <Card style={{ padding: spacing.md }} data-testid={params.testId}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap', marginBottom: spacing.sm }}>
            <span style={{ fontSize: '0.85rem', color: colors.textSecondary }}>
              {params.events.length} evento(s)
              {params.subtotalValue ? (
                <>
                  {' · '}
                  {params.subtotalLabel ?? 'Subtotal'}: <strong style={{ color: colors.textPrimary }}>{params.subtotalValue}</strong>
                </>
              ) : null}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => toggleAgendaGroup(params.id)}
              aria-expanded={!closed}
              style={{ minHeight: '44px' }}
            >
              {closed ? 'Expandir' : 'Recolher'}
            </Button>
          </div>
          {!closed && (
            <AgendaTable events={params.events} emptyText="Nenhum evento neste grupo." pastDue={params.pastDue} onSelect={setSelectedEvent} />
          )}
        </Card>
      </div>
    );
  };

  const totals = historyTotals.data;

  return (
    <div
      data-testid="desktop-proventos"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.md,
        padding: spacing.lg,
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        overflowX: 'hidden',
      }}
    >
      <div>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: colors.textPrimary, margin: 0 }}>Proventos</h1>
        <p style={{ color: colors.textSecondary, fontSize: '0.85rem', margin: '4px 0 0' }}>
          Rendimentos recebidos, pagamentos previstos e revisão de novos eventos da carteira.
        </p>
      </div>

      {cand?.writeEnabled && (
        <div
          role="note"
          data-testid="scratch-environment-banner"
          style={{ border: `1px solid ${colors.border}`, borderRadius: borderRadius.md, padding: spacing.md, fontWeight: 700 }}
        >
          AMBIENTE DE TESTES — DADOS SINTÉTICOS
        </div>
      )}

      {/* APP-26E-HV01-R2 — internal workspace navigation (local state; filters/query cache preserved across tabs) */}
      <div
        role="tablist"
        aria-label="Seções de Proventos"
        data-testid="income-workspace-tabs"
        style={{ display: 'flex', gap: spacing.xs, flexWrap: 'wrap', borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing.xs }}
      >
        {WORKSPACE_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`income-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              style={{
                minHeight: '44px',
                padding: '0 18px',
                borderRadius: `${borderRadius.md}px ${borderRadius.md}px 0 0`,
                border: `1px solid ${active ? colors.border : 'transparent'}`,
                borderBottom: active ? `2px solid ${colors.accent}` : '2px solid transparent',
                backgroundColor: active ? colors.surfaceElevated : 'transparent',
                color: active ? colors.textPrimary : colors.textSecondary,
                fontWeight: active ? 700 : 500,
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {isLoading && <p>Carregando proventos…</p>}
      {firstError && (
        <div role="alert" data-testid="desktop-proventos-error">
          <p>Não foi possível carregar os dados de proventos.</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void queryClient.invalidateQueries({ queryKey: ['desktop-income-summary', portfolioId] })}
            style={{ minHeight: '44px' }}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {summary.data && activeTab === 'overview' && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
              gap: spacing.md,
              width: '100%',
            }}
            data-testid="income-cards"
            role="tabpanel"
            aria-label="Visão geral"
          >
            <StatCard
              testId="card-month-received"
              label="Recebido no mês"
              quality={currentMonthIsMissing ? undefined : currentMonthQuality}
              mutedValue={currentMonthIsMissing}
              value={
                currentMonthIsMissing
                  ? 'Dados insuficientes'
                  : money(summary.data.monthReceived.netTotal, summary.data.scopeCurrency)
              }
              hint={
                currentMonthIsMissing
                  ? `Sem cobertura completa para ${formatCompetencePt(summary.data.currentMonth)}`
                  : `${summary.data.monthReceived.eventCount} pagamento(s) recebido(s) em ${formatCompetencePt(summary.data.currentMonth)}`
              }
            />
            <StatCard
              testId="card-provisioned"
              label="A receber"
              value={money(summary.data.receivableBalance.netTotal, summary.data.scopeCurrency)}
              hint={
                totalProvisionedCount > 0
                  ? `${totalProvisionedCount} proventos registrados, ainda sem liquidação confirmada.${up?.futureDatedNetTotal !== undefined ? ` Futuros ${money(up.futureDatedNetTotal, summary.data.scopeCurrency)} · Não confirmados ${money(up.pastDueUnconfirmedNetTotal, summary.data.scopeCurrency)} · Sem data ${money(summary.data.receivableBalance.unknownPaymentDateNet, summary.data.scopeCurrency)}.` : ''}`
                  : 'Nenhum pagamento confirmado pendente'
              }
            />
            <StatCard
              testId="card-ytd-received"
              label="Recebido no ano"
              quality={summary.data.annualSummary.dataQuality}
              mutedValue={ytdIsMissing}
              value={
                ytdIsMissing ? 'Dados insuficientes' : money(summary.data.ytdReceived.netTotal, summary.data.scopeCurrency)
              }
              hint={`${summary.data.ytdReceived.eventCount} provento(s) recebido(s) em ${summary.data.annualSummary.year}`}
            />
            <StatCard
              testId="card-ttm"
              label="Últimos 12 meses"
              quality={summary.data.trailing12Months.dataQuality}
              mutedValue={ttmIsMissing}
              value={
                ttmIsMissing
                  ? 'Dados insuficientes'
                  : money(summary.data.trailing12Months.netIncome, summary.data.scopeCurrency)
              }
              hint={`Janela ${formatCompetencePt(summary.data.trailing12Months.windowStart)} a ${formatCompetencePt(summary.data.trailing12Months.windowEnd)} · ${summary.data.trailing12Months.payingAssetsCount} ativo(s)`}
            />
          </div>
          {summary.data.excludedForeignEventsCount > 0 && (
            <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: 0 }}>
              Exibindo proventos em {summary.data.scopeCurrency}. {summary.data.excludedForeignEventsCount} evento(s) em
              moeda estrangeira ({summary.data.excludedCurrencies.join(', ')}) permanecem separados, sem conversão automática.
            </p>
          )}

          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap', marginTop: spacing.lg }}>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: colors.textPrimary, margin: 0 }}>Evolução mensal</h2>
              <p style={{ fontSize: '0.82rem', color: colors.textSecondary, margin: '4px 0 0' }}>
                Valores recebidos e provisionados confirmados por mês, com indicação de cobertura.
              </p>
            </div>
            <div style={{ width: '150px' }}>
              <Select
                label="Ano"
                value={String(year)}
                onChange={(e) => setYear(Number(e.target.value))}
                options={[currentYear - 1, currentYear].map((y) => ({ value: String(y), label: String(y) }))}
              />
            </div>
          </div>
          <Card style={{ padding: spacing.md }} data-testid="income-monthly-chart">
            {monthly.isLoading ? (
              <p style={{ color: colors.textSecondary }}>Carregando gráfico mensal…</p>
            ) : months.length === 0 ? (
              <p style={{ color: colors.textSecondary }}>Sem dados mensais.</p>
            ) : (
              <IncomeMonthlyChartDesktop year={year} months={months} currency={summary.data.scopeCurrency} />
            )}
          </Card>

          <SectionTitle>Comparação entre períodos</SectionTitle>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
              gap: spacing.md,
              width: '100%',
            }}
            data-testid="income-comparatives"
          >
            <ComparativeCardDesktop
              title="Ano atual versus ano anterior"
              metric={summary.data.comparatives.ytdYoY}
              currency={summary.data.scopeCurrency}
            />
            <ComparativeCardDesktop
              title="Mês atual versus mês anterior"
              metric={summary.data.comparatives.monthOverMonth}
              currency={summary.data.scopeCurrency}
            />
          </div>

          <SectionTitle>Resumos rápidos</SectionTitle>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
              gap: spacing.md,
              width: '100%',
            }}
            data-testid="income-quick-summaries"
          >
            <Card style={{ padding: spacing.md, minWidth: 0 }}>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>Agenda</div>
              <p style={{ fontSize: '0.82rem', color: colors.textSecondary, margin: '6px 0' }}>
                {futureDated.length} pagamento(s) futuro(s)
                {up?.futureDatedNetTotal !== undefined ? ` · ${money(up.futureDatedNetTotal, summary.data.scopeCurrency)}` : ''}.
                <br />
                {pastDueUnconfirmed.length} recebimento(s) não confirmado(s)
                {up?.pastDueUnconfirmedNetTotal !== undefined ? ` · ${money(up.pastDueUnconfirmedNetTotal, summary.data.scopeCurrency)}` : ''}.
              </p>
              <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab('agenda')} style={{ minHeight: '44px' }}>
                Ver agenda
              </Button>
            </Card>
            <Card style={{ padding: spacing.md, minWidth: 0 }}>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>Revisão de proventos</div>
              <p style={{ fontSize: '0.82rem', color: colors.textSecondary, margin: '6px 0' }}>
                {cand
                  ? `${cand.candidates.filter((c) => c.approvable).length} candidato(s) para revisão · ${cand.coverage.succeededTickers.length} de ${cand.coverage.requestedCount} ativos consultados com sucesso.`
                  : 'Carregando cobertura…'}
              </p>
              <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab('review')} style={{ minHeight: '44px' }}>
                Ver revisão
              </Button>
            </Card>
          </div>
        </>
      )}

      {activeTab === 'agenda' && (
        <div role="tabpanel" aria-label="Agenda" data-testid="income-agenda-tab" style={{ display: 'flex', flexDirection: 'column' }}>
          {renderAgendaGroup({
            id: 'future',
            testId: 'income-upcoming',
            title: 'Próximos pagamentos',
            description: 'Pagamentos com data prevista futura ou para hoje, ainda não liquidados.',
            events: futureDated,
            subtotalLabel: 'Subtotal a receber (pagamentos futuros)',
            subtotalValue: up?.futureDatedNetTotal !== undefined ? money(up.futureDatedNetTotal, s?.scopeCurrency ?? 'BRL') : undefined,
            currency: s?.scopeCurrency ?? 'BRL',
          })}
          <p style={{ fontSize: '0.82rem', color: colors.textSecondary, margin: `${spacing.md}px 0 0` }}>
            Pagamentos cuja data prevista já transcorreu, mas cujo recebimento não está comprovado. O Atlas não marca
            esses valores como recebidos automaticamente.
          </p>
          {renderAgendaGroup({
            id: 'pastdue',
            testId: 'income-past-due',
            title: 'Recebimentos não confirmados',
            description: 'Data prevista já transcorrida, sem comprovação individual de liquidação.',
            events: pastDueUnconfirmed,
            subtotalLabel: 'Subtotal com recebimento não confirmado',
            subtotalValue: up?.pastDueUnconfirmedNetTotal !== undefined ? money(up.pastDueUnconfirmedNetTotal, s?.scopeCurrency ?? 'BRL') : undefined,
            pastDue: true,
            currency: s?.scopeCurrency ?? 'BRL',
          })}
          {renderAgendaGroup({
            id: 'unknown',
            testId: 'income-unknown-date',
            title: 'Pagamentos sem data definida',
            description: 'Direitos adquiridos ou valores registrados cuja data de pagamento ainda não foi informada.',
            events: up?.paymentDateUnknown ?? [],
            subtotalLabel: 'Subtotal sem data definida',
            subtotalValue: up ? money(up.receivableBalance.unknownPaymentDateNet, s?.scopeCurrency ?? 'BRL') : undefined,
            currency: s?.scopeCurrency ?? 'BRL',
          })}
          {selectedEvent && <EventDetailPanel event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
        </div>
      )}

      {activeTab === 'history' && (
        <div role="tabpanel" aria-label="Histórico" data-testid="income-history-tab" style={{ display: 'flex', flexDirection: 'column' }}>
          <SectionTitle>Histórico de proventos</SectionTitle>
          <div
            style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end' }}
            data-testid="income-history-filters"
          >
            <div style={{ width: '180px' }}>
              <Input
                label="Buscar por ativo"
                placeholder="Ex.: PETR4"
                value={historyFilters.ticker ?? ''}
                onChange={(e) => setHistoryFilters((f) => ({ ...f, ticker: e.target.value.trim() || undefined }))}
              />
            </div>
            <div style={{ width: '190px' }}>
              <Select
                label="Tipo"
                value={historyFilters.type ?? ''}
                onChange={(e) => setHistoryFilters((f) => ({ ...f, type: e.target.value || undefined }))}
                options={[
                  { value: '', label: 'Todos os tipos' },
                  { value: 'DIVIDEND', label: 'Dividendos' },
                  { value: 'JCP', label: 'Juros sobre capital próprio' },
                  { value: 'FII_INCOME', label: 'Rendimentos de FII' },
                ]}
              />
            </div>
            <div style={{ width: '170px' }}>
              <Select
                label="Situação"
                value={historyFilters.status ?? 'ALL'}
                onChange={(e) => setHistoryFilters((f) => ({ ...f, status: e.target.value }))}
                options={[
                  { value: 'ALL', label: 'Todas' },
                  { value: 'RECEIVED', label: 'Recebido' },
                  { value: 'PROVISIONED', label: 'A receber' },
                ]}
              />
            </div>
            <div style={{ width: '140px' }}>
              <Select
                label="Ano"
                value={historyFilters.year ? String(historyFilters.year) : ''}
                onChange={(e) =>
                  setHistoryFilters((f) => ({ ...f, year: e.target.value ? Number(e.target.value) : undefined }))
                }
                options={[
                  { value: '', label: 'Todos os anos' },
                  ...[currentYear - 2, currentYear - 1, currentYear].map((y) => ({ value: String(y), label: String(y) })),
                ]}
              />
            </div>
            <div style={{ width: '170px' }}>
              <Input
                label="Pagamento de"
                type="date"
                value={historyFilters.from ?? ''}
                onChange={(e) => setHistoryFilters((f) => ({ ...f, from: e.target.value || undefined }))}
              />
            </div>
            <div style={{ width: '170px' }}>
              <Input
                label="Pagamento até"
                type="date"
                value={historyFilters.to ?? ''}
                onChange={(e) => setHistoryFilters((f) => ({ ...f, to: e.target.value || undefined }))}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setHistoryFilters({})}
              style={{ minHeight: '44px', marginBottom: spacing.sm }}
            >
              Limpar filtros
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={exportBusy}
              onClick={async () => {
                setExportBusy(true);
                setExportError(null);
                try {
                  await incomeApi.exportHistoryXlsx(portfolioId, historyFilters);
                } catch (e) {
                  setExportError(e instanceof Error ? e.message : 'Falha ao exportar histórico.');
                } finally {
                  setExportBusy(false);
                }
              }}
              style={{ minHeight: '44px', marginBottom: spacing.sm }}
              data-testid="income-history-export"
            >
              {exportBusy ? 'Exportando…' : 'Exportar XLSX'}
            </Button>
          </div>
          <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '4px 0 0' }}>
            O intervalo filtra pela data de pagamento (inclusiva). Eventos sem data de pagamento só aparecem sem intervalo definido.
          </p>
          {exportError && (
            <p role="alert" style={{ color: colors.negative, fontSize: '0.85rem' }}>
              {exportError}
            </p>
          )}
          {historyFilters.from && historyFilters.to && historyFilters.from > historyFilters.to && (
            <p role="alert" style={{ color: colors.warning, fontSize: '0.85rem' }}>
              A data inicial é posterior à data final — ajuste o intervalo.
            </p>
          )}

          {totals && (
            <Card style={{ padding: spacing.md, marginTop: spacing.sm }} data-testid="income-history-totals">
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary, marginBottom: spacing.sm }}>
                Totais dos registros filtrados ({totals.filteredCount} evento(s) em {totals.currency})
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
                  gap: spacing.md,
                }}
              >
                {[
                  ['Recebido', totals.received],
                  ['A receber (futuros)', totals.provisionedFuture],
                  ['Não confirmado (vencidos)', totals.provisionedPastDueUnconfirmed],
                  ['Sem data definida', totals.provisionedNoDate],
                ].map(([label, b]) => (
                  <div key={label as string}>
                    <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>{label as string}</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: colors.textPrimary }}>
                      {money((b as typeof totals.received).netTotal, totals.currency)}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: colors.textSecondary }}>
                      {(b as typeof totals.received).eventCount} evento(s)
                      {(b as typeof totals.received).grossKnownTotal !== null
                        ? ` · Bruto conhecido ${money((b as typeof totals.received).grossKnownTotal, totals.currency)}`
                        : ''}
                      {(b as typeof totals.received).undiscriminatedCount > 0
                        ? ` · ${(b as typeof totals.received).undiscriminatedCount} sem discriminação de bruto/imposto na fonte`
                        : ''}
                    </div>
                  </div>
                ))}
              </div>
              {totals.excludedForeignEventsCount > 0 && (
                <p style={{ fontSize: '0.72rem', color: colors.textMuted, margin: '8px 0 0' }}>
                  {totals.excludedForeignEventsCount} evento(s) em outra moeda não somados (sem conversão automática).
                </p>
              )}
            </Card>
          )}

          <Card style={{ padding: spacing.md, marginTop: spacing.sm }} data-testid="income-history">
            {history.isLoading ? (
              <p style={{ color: colors.textSecondary }}>Carregando histórico…</p>
            ) : historyEvents.length === 0 ? (
              <p style={{ color: colors.textSecondary }}>Nenhum evento no histórico para os filtros selecionados.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem' }}>
                      <th style={{ padding: '6px 8px' }}>Ativo</th>
                      <th style={{ padding: '6px 8px' }}>Tipo</th>
                      <th style={{ padding: '6px 8px' }}>Data COM</th>
                      <th style={{ padding: '6px 8px' }}>Pagamento</th>
                      <th style={{ padding: '6px 8px', textAlign: 'right' }}>Quantidade</th>
                      <th style={{ padding: '6px 8px', textAlign: 'right' }}>Valor bruto</th>
                      <th style={{ padding: '6px 8px', textAlign: 'right' }}>Imposto</th>
                      <th style={{ padding: '6px 8px', textAlign: 'right' }}>Valor líquido</th>
                      <th style={{ padding: '6px 8px' }}>Origem · Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyEvents.map((e) => {
                      const tranche = sourceTrancheRef(e);
                      const undiscriminated = isUndiscriminatedGross(e);
                      return (
                        <tr
                          key={e.identityKey}
                          tabIndex={0}
                          role="button"
                          aria-label={`${e.ticker}, ${formatIncomeTypeLabel(e.incomeType)}, detalhe`}
                          onClick={() => setSelectedEvent(e)}
                          onKeyDown={(ev) => {
                            if (ev.key === 'Enter' || ev.key === ' ') {
                              ev.preventDefault();
                              setSelectedEvent(e);
                            }
                          }}
                          style={{ borderBottom: `1px solid ${colors.border}`, cursor: 'pointer' }}
                        >
                          <td style={{ padding: '6px 8px', fontWeight: 600 }}>
                            {e.ticker}
                            {tranche && (
                              <span
                                style={{ display: 'block', fontSize: '0.68rem', fontWeight: 400, color: colors.textMuted }}
                                title={e.provenance?.sourceReference ?? undefined}
                              >
                                ref. {tranche}
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '6px 8px' }}>{formatIncomeTypeLabel(e.incomeType)}</td>
                          <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{formatCivilDateBr(e.recordDate)}</td>
                          <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{formatCivilDateBr(e.paymentDate)}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{e.eligibleQuantity ?? '—'}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                            {undiscriminated ? '—' : money(e.grossAmount, e.currency)}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                            {undiscriminated || e.withholdingTax === null ? '—' : money(e.withholdingTax, e.currency)}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(e.netAmount, e.currency)}</td>
                          <td style={{ padding: '6px 8px' }}>
                            {e.provenance ? (SOURCE_LABELS[e.provenance.sourceType] ?? e.provenance.sourceType) : '—'} ·{' '}
                            {formatIncomeStatusLabel(e.status)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p style={{ fontSize: '0.78rem', color: colors.textSecondary }}>
              Exibindo {historyEvents.length} de {historyTotalCount} evento(s) filtrados.
            </p>
            {history.hasNextPage && (
              <Button
                type="button"
                variant="secondary"
                data-testid="income-history-load-more"
                disabled={history.isFetchingNextPage}
                onClick={() => void history.fetchNextPage()}
                style={{ minHeight: '44px', marginTop: spacing.sm }}
              >
                {history.isFetchingNextPage ? 'Carregando…' : 'Carregar mais eventos'}
              </Button>
            )}
          </Card>
          {selectedEvent && <EventDetailPanel event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
        </div>
      )}

      {activeTab === 'analytics' && (
        <AnalyticsSection
          portfolioId={portfolioId}
          onViewAssetHistory={(ticker) => {
            setHistoryFilters({ ticker });
            setActiveTab('history');
          }}
        />
      )}

      {activeTab === 'projection' && <ProjectionSection portfolioId={portfolioId} />}

      {activeTab === 'reinvestment' && <ReinvestmentSection portfolioId={portfolioId} />}

      {activeTab === 'goals' && <FinancialGoalSection portfolioId={portfolioId} />}

      {activeTab === 'review' && (
        <div role="tabpanel" aria-label="Revisão" data-testid="income-review-tab" style={{ display: 'flex', flexDirection: 'column' }}>
          <SectionTitle>Revisão de proventos</SectionTitle>
          {cand && (
            <div data-testid="desktop-review-queue" style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
              <div style={{ border: `1px solid ${colors.border}`, borderRadius: borderRadius.md, padding: spacing.md }}>
                <strong>Cobertura da consulta ao provedor</strong>
                <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: colors.textSecondary }}>
                  {cand.coverage.succeededTickers.length} de {cand.coverage.requestedCount} ativos consultados com sucesso.
                  Os demais podem possuir proventos ainda não identificados.
                </p>
                <div
                  role="progressbar"
                  aria-valuenow={cand.coverage.requestedCount > 0 ? Math.round((cand.coverage.succeededTickers.length / cand.coverage.requestedCount) * 100) : 0}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Cobertura da consulta ao provedor"
                  style={{ height: '8px', borderRadius: '4px', backgroundColor: colors.surfaceElevated, marginTop: spacing.sm, overflow: 'hidden' }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${cand.coverage.requestedCount > 0 ? (cand.coverage.succeededTickers.length / cand.coverage.requestedCount) * 100 : 0}%`,
                      backgroundColor: colors.warning,
                    }}
                  />
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.75rem', color: colors.textMuted }}>
                  Data de referência da análise: {formatCivilDateBr(cand.referenceDate)}. A atualização automática possui
                  cobertura parcial; ativos sem cobertura podem ter proventos ainda não identificados. Isso não significa
                  ausência de pagamentos previstos.
                </p>
              </div>

              <div
                role="note"
                data-testid="review-mode-note"
                style={{ border: `1px solid ${colors.border}`, borderRadius: borderRadius.md, padding: spacing.md, fontSize: '0.85rem', color: colors.textSecondary }}
              >
                {cand.writeEnabled
                  ? 'Ambiente de testes autorizado: aprovação e rejeição individuais com prévia confirmada.'
                  : 'Somente leitura — a incorporação de novos eventos à carteira real ainda não foi habilitada.'}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
                  gap: spacing.md,
                }}
                data-testid="review-category-cards"
              >
                {[
                  ['Direitos adquiridos identificados', cand.breakdown.entitledReceivableNet],
                  ['Eventos anunciados com Data COM futura', cand.breakdown.futureRecordAnnouncedNet],
                  ['Históricos sem recebimento comprovado', cand.breakdown.pastDueUnconfirmedNet],
                  ['Recebimentos comprovados nesta revisão', cand.breakdown.confirmedReceivedNet],
                ].map(([label, value]) => (
                  <Card key={label} style={{ padding: spacing.md, minWidth: 0 }}>
                    <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>{label}</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 700, color: colors.textPrimary, marginTop: '4px' }}>
                      {money(value, cand.breakdown.currency)}
                    </div>
                  </Card>
                ))}
              </div>
              <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: 0 }}>
                Categorias indicativas da revisão do provedor. Não somadas como saldo disponível nem incluídas no saldo canônico a receber.
              </p>

              {/* Segment chips — APP-26F presentation clarity: operational state vs temporal dimension */}
              <div data-testid="review-segments" role="group" aria-label="Segmentos da revisão">
                <div style={{ display: 'flex', gap: spacing.xs, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', color: colors.textMuted, marginRight: '4px' }}>Estado operacional:</span>
                  {reviewSegments
                    .filter((seg) => seg.id !== 'announced' && seg.id !== 'all')
                    .map((seg) => {
                      const active = reviewSegment === seg.id;
                      return (
                        <button
                          key={seg.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setReviewSegment(seg.id);
                            resetReviewPage();
                          }}
                          style={{
                            minHeight: '44px',
                            padding: '0 14px',
                            borderRadius: `${borderRadius.full}px`,
                            border: `1px solid ${active ? colors.accent : colors.border}`,
                            backgroundColor: active ? colors.accentSubtle : colors.surfaceElevated,
                            color: active ? colors.accent : colors.textSecondary,
                            fontWeight: active ? 700 : 500,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          {seg.label} ({seg.count})
                        </button>
                      );
                    })}
                </div>
                <div style={{ display: 'flex', gap: spacing.xs, flexWrap: 'wrap', alignItems: 'center', marginTop: '6px' }}>
                  <span style={{ fontSize: '0.72rem', color: colors.textMuted, marginRight: '4px' }}>Classificação temporal:</span>
                  {reviewSegments
                    .filter((seg) => seg.id === 'announced' || seg.id === 'all')
                    .map((seg) => {
                      const active = reviewSegment === seg.id;
                      const isTemporal = seg.id === 'announced';
                      return (
                        <button
                          key={seg.id}
                          type="button"
                          aria-pressed={active}
                          title={
                            isTemporal
                              ? 'Anunciados é uma classificação temporal: pode se sobrepor a Para revisão e a Bloqueados. Os segmentos não são mutuamente exclusivos.'
                              : 'Todos os candidatos avaliados, sem filtro de segmento.'
                          }
                          onClick={() => {
                            setReviewSegment(seg.id);
                            resetReviewPage();
                          }}
                          style={{
                            minHeight: '44px',
                            padding: '0 14px',
                            borderRadius: `${borderRadius.full}px`,
                            border: `1px dashed ${active ? colors.accent : colors.border}`,
                            backgroundColor: active ? colors.accentSubtle : 'transparent',
                            color: active ? colors.accent : colors.textSecondary,
                            fontWeight: active ? 700 : 500,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          {seg.label} ({seg.count})
                        </button>
                      );
                    })}
                </div>
                <p style={{ fontSize: '0.75rem', color: colors.textMuted, margin: '6px 0 0' }}>
                  "Anunciados" é uma classificação temporal e pode se sobrepor aos segmentos operacionais — os contadores não se somam.
                </p>
              </div>

              {/* Filters */}
              <div
                style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end' }}
                data-testid="review-filters"
              >
                <div style={{ width: '180px' }}>
                  <Input
                    label="Buscar por ativo"
                    placeholder="Ex.: PETR4"
                    value={reviewSearch}
                    onChange={(e) => {
                      setReviewSearch(e.target.value);
                      resetReviewPage();
                    }}
                  />
                </div>
                <div style={{ width: '190px' }}>
                  <Select
                    label="Tipo"
                    value={reviewType}
                    onChange={(e) => {
                      setReviewType(e.target.value);
                      resetReviewPage();
                    }}
                    options={[
                      { value: '', label: 'Todos os tipos' },
                      { value: 'DIVIDEND', label: 'Dividendos' },
                      { value: 'JCP', label: 'Juros sobre capital próprio' },
                      { value: 'FII_INCOME', label: 'Rendimentos de FII' },
                    ]}
                  />
                </div>
                <div style={{ width: '210px' }}>
                  <Select
                    label="Classificação temporal"
                    value={reviewTemporal}
                    onChange={(e) => {
                      setReviewTemporal(e.target.value);
                      resetReviewPage();
                    }}
                    options={[
                      { value: '', label: 'Todas' },
                      { value: 'ENTITLED_FUTURE_PAYMENT', label: 'Direito adquirido · pagamento futuro' },
                      { value: 'ENTITLED_PAYMENT_DATE_UNKNOWN', label: 'Direito adquirido · pagamento sem data' },
                      { value: 'FUTURE_RECORD_DATE', label: 'Anunciado (Data COM futura)' },
                      { value: 'PAST_DUE_UNCONFIRMED_PAYMENT', label: 'Pagamento vencido sem comprovação' },
                      { value: 'HISTORICAL_PAYMENT_CONFIRMED', label: 'Pagamento histórico comprovado' },
                    ]}
                  />
                </div>
                <div style={{ width: '210px' }}>
                  <Select
                    label="Motivo"
                    value={reviewReason}
                    onChange={(e) => {
                      setReviewReason(e.target.value);
                      resetReviewPage();
                    }}
                    options={[
                      { value: '', label: 'Todos os motivos' },
                      ...reviewReasonOptions.map((r) => ({ value: r, label: formatBlockingReasonShort(r) })),
                    ]}
                  />
                </div>
                <div style={{ width: '160px' }}>
                  <Select
                    label="Pagamento em"
                    value={reviewPeriod}
                    onChange={(e) => {
                      setReviewPeriod(e.target.value);
                      resetReviewPage();
                    }}
                    options={[
                      { value: '', label: 'Qualquer período' },
                      ...reviewPeriodOptions.map((p) => ({ value: p, label: formatCompetencePt(p) })),
                    ]}
                  />
                </div>
                <div style={{ width: '170px' }}>
                  <Select
                    label="Ordenar por"
                    value={reviewSort}
                    onChange={(e) => {
                      setReviewSort(e.target.value as typeof reviewSort);
                      resetReviewPage();
                    }}
                    options={[
                      { value: 'priority', label: 'Relevância' },
                      { value: 'payment', label: 'Pagamento' },
                      { value: 'ticker', label: 'Ativo' },
                    ]}
                  />
                </div>
                <div style={{ width: '120px' }}>
                  <Select
                    label="Por página"
                    value={String(reviewPageSize)}
                    onChange={(e) => {
                      setReviewPageSize(Number(e.target.value));
                      resetReviewPage();
                    }}
                    options={[25, 50, 100].map((n) => ({ value: String(n), label: String(n) }))}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setReviewSearch('');
                    setReviewType('');
                    setReviewTemporal('');
                    setReviewReason('');
                    setReviewPeriod('');
                    setReviewSegment('relevant');
                    resetReviewPage();
                  }}
                  style={{ minHeight: '44px', marginBottom: spacing.sm }}
                >
                  Limpar filtros
                </Button>
              </div>

              {actionError && (
                <div role="alert" data-testid="desktop-review-action-error" style={{ color: colors.negative }}>
                  {actionError}
                </div>
              )}

              <p style={{ fontSize: '0.8rem', color: colors.textSecondary, margin: 0 }} data-testid="review-result-count">
                {filteredCandidates.length} de {cand.candidates.length} candidato(s) no segmento atual
                {filteredCandidates.length !== cand.candidates.length ? ' (filtros aplicados)' : ''}.
              </p>

              {reviewPageItems.length === 0 ? (
                <p style={{ color: colors.textSecondary }}>Nenhum candidato para os filtros selecionados.</p>
              ) : (
                <Card style={{ padding: spacing.md }} data-testid="review-candidates-table">
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                      <thead>
                        <tr style={{ color: colors.textSecondary, textAlign: 'left', fontSize: '0.75rem', borderBottom: `1px solid ${colors.border}` }}>
                          <th style={{ padding: '6px 8px' }}>Ativo</th>
                          <th style={{ padding: '6px 8px' }}>Tipo</th>
                          <th style={{ padding: '6px 8px' }}>Data COM</th>
                          <th style={{ padding: '6px 8px' }}>Pagamento</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Valor indicativo</th>
                          <th style={{ padding: '6px 8px' }}>Situação</th>
                          <th style={{ padding: '6px 8px' }}>Detalhes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reviewPageItems.map((c) => {
                          const decision = candidateDecisionStatus(c);
                          const situation = decision.includes('APPLIED')
                            ? 'Incorporado'
                            : decision.includes('REJECTED')
                              ? 'Rejeitado'
                              : c.approvable
                                ? 'Para revisão'
                                : 'Bloqueado';
                          return (
                            <tr key={c.candidateId} data-testid={`candidate-${c.ticker}`} style={{ borderBottom: `1px solid ${colors.border}` }}>
                              <td style={{ padding: '6px 8px', fontWeight: 600, color: colors.textPrimary }}>{c.ticker}</td>
                              <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{formatIncomeTypeLabel(c.incomeType)}</td>
                              <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{formatCivilDateBr(c.recordDate)}</td>
                              <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{formatCivilDateBr(c.paymentDate)}</td>
                              <td style={{ padding: '6px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>{money(c.netAmount, c.currency)}</td>
                              <td style={{ padding: '6px 8px' }}>
                                <Badge variant={situation === 'Para revisão' ? 'info' : situation === 'Bloqueado' ? 'warning' : 'neutral'}>
                                  {situation}
                                </Badge>
                              </td>
                              <td style={{ padding: '6px 8px' }}>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedId(c.candidateId);
                                    setConfirmApproveId(null);
                                  }}
                                  aria-haspopup="dialog"
                                  style={{ minHeight: '44px' }}
                                >
                                  Detalhes
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap', marginTop: spacing.md }}
                    data-testid="review-pagination"
                  >
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={safeReviewPage <= 1}
                      onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                      style={{ minHeight: '44px' }}
                    >
                      Anterior
                    </Button>
                    <span style={{ fontSize: '0.82rem', color: colors.textSecondary }}>
                      Página {safeReviewPage} de {reviewPageCount}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={safeReviewPage >= reviewPageCount}
                      onClick={() => setReviewPage((p) => Math.min(reviewPageCount, p + 1))}
                      style={{ minHeight: '44px' }}
                    >
                      Próxima
                    </Button>
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* Candidate detail + preview modal */}
          <Modal
            isOpen={selected !== null}
            onClose={() => {
              setSelectedId(null);
              setConfirmApproveId(null);
            }}
            title={selected ? `${selected.ticker} — detalhe e prévia` : 'Detalhe do candidato'}
            maxWidth="760px"
          >
            {selected && cand && (
              <div data-testid="candidate-detail" style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: colors.textSecondary, fontWeight: 700 }}>Identificação</div>
                  <DetailRows
                    rows={[
                      ['Ativo', selected.ticker],
                      ['Tipo', formatIncomeTypeLabel(selected.incomeType)],
                      ['Tipo do candidato', formatCandidateTypeLabel(selected.candidateType)],
                      ['Situação proposta', selected.proposedCanonicalStatus ? formatIncomeStatusLabel(selected.proposedCanonicalStatus) : '—'],
                      ['Classificação temporal', formatTemporalClassificationLabel(selected.temporalClassification)],
                      ['Origem', `${selected.sourceProvider} (autoridade ${selected.sourceAuthorityTier})`],
                      ['Data de referência da análise', formatCivilDateBr(cand.referenceDate)],
                    ]}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: colors.textSecondary, fontWeight: 700 }}>Datas</div>
                  <DetailRows
                    rows={[
                      ['Declaração', formatCivilDateBr(selected.declaredDate)],
                      ['Data COM', formatCivilDateBr(selected.recordDate)],
                      ['Pagamento previsto', formatCivilDateBr(selected.paymentDate)],
                    ]}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: colors.textSecondary, fontWeight: 700 }}>Valores</div>
                  <DetailRows
                    rows={[
                      ['Quantidade histórica elegível', selected.eligibleQuantity ?? 'Não informado'],
                      ['Valor por unidade', selected.rawRate ?? 'Não informado'],
                      ['Valor bruto', money(selected.grossAmount, selected.currency)],
                      ['Valor líquido / indicativo', money(selected.netAmount, selected.currency)],
                      ['Moeda', selected.currency],
                    ]}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: colors.textSecondary, fontWeight: 700 }}>Reconciliação</div>
                  <DetailRows
                    rows={[
                      ['Evento canônico correspondente', selected.canonicalIdentityKey ?? 'Nenhum (evento novo)'],
                      ['Elegibilidade técnica', selected.approvable ? 'Aprovável após confirmação explícita' : 'Bloqueado'],
                      [
                        'Impacto',
                        selected.temporalClassification.startsWith('ENTITLED')
                          ? 'Impacto adquirido se incorporado (não é saldo disponível enquanto não incorporado)'
                          : selected.temporalClassification === 'FUTURE_RECORD_DATE'
                            ? 'Impacto condicional — depende da posição na Data COM'
                            : 'Impacto histórico não confirmado',
                      ],
                    ]}
                  />
                </div>
                {!selected.approvable && selected.blockingReasons.length > 0 && (
                  <div>
                    <div style={{ fontSize: '0.72rem', color: colors.textSecondary, fontWeight: 700 }}>Motivo do bloqueio</div>
                    {selected.blockingReasons.map((r) => (
                      <p key={r} style={{ fontSize: '0.85rem', color: colors.textPrimary, margin: '4px 0 0' }}>
                        {formatBlockingReason(r)}
                      </p>
                    ))}
                  </div>
                )}
                <details>
                  <summary style={{ fontSize: '0.8rem', color: colors.textSecondary, cursor: 'pointer', minHeight: '44px' }}>
                    Informações técnicas
                  </summary>
                  <DetailRows
                    rows={[
                      ['Código do tipo', selected.candidateType],
                      ['Classificação temporal (código)', selected.temporalClassification],
                      ['Motivos (códigos)', selected.blockingReasons.join(' | ') || '—'],
                      ['Impressão digital da observação', selected.observationFingerprint],
                      ['Impressão digital da prévia', selected.previewFingerprint],
                      ['Identidade econômica', selected.economicIdentityKey ?? '—'],
                    ]}
                  />
                </details>
                <div style={{ display: 'flex', gap: spacing.sm, flexWrap: 'wrap' }}>
                  {confirmApproveId === selected.candidateId ? (
                    <Button
                      type="button"
                      data-testid="candidate-approve-confirm"
                      disabled={!cand.writeEnabled || !selected.approvable || busyId === selected.candidateId}
                      onClick={() => {
                        setBusyId(selected.candidateId);
                        approveMut.mutate(selected);
                        setConfirmApproveId(null);
                      }}
                      style={{ minHeight: '44px' }}
                    >
                      Confirmar aprovação e incorporação
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      data-testid="candidate-approve"
                      disabled={!cand.writeEnabled || !selected.approvable || busyId === selected.candidateId}
                      onClick={() => setConfirmApproveId(selected.candidateId)}
                      style={{ minHeight: '44px' }}
                    >
                      Aprovar e incorporar
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="danger"
                    data-testid="candidate-reject"
                    disabled={!cand.writeEnabled || busyId === selected.candidateId}
                    onClick={() => {
                      setBusyId(selected.candidateId);
                      rejectMut.mutate(selected);
                    }}
                    style={{ minHeight: '44px' }}
                  >
                    Rejeitar
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setSelectedId(null);
                      setConfirmApproveId(null);
                    }}
                    style={{ minHeight: '44px' }}
                  >
                    Fechar
                  </Button>
                </div>
                {!cand.writeEnabled && (
                  <p style={{ fontSize: '0.85rem', color: colors.textSecondary, margin: 0 }}>
                    Somente leitura — a incorporação de novos eventos à carteira real ainda não foi habilitada.
                  </p>
                )}
              </div>
            )}
          </Modal>
        </div>
      )}

      {selectedEvent && activeTab !== 'agenda' && activeTab !== 'history' && (
        <EventDetailPanel event={selectedEvent} onClose={() => setSelectedEvent(null)} />
      )}
    </div>
  );
};
