import { Fragment, useState } from 'react';
import { useMonthlyPortfolioProgress } from '../useDecisionBrief';
import {
  PortfolioMonthlyProgressEntryDto,
} from '../types';
import { Disclosure, SegmentedControl } from '../../../components/ui';
import { formatCurrency, formatPercentage } from '@atlas/ui';

interface MonthlyProgressTimelineSectionProps {
  portfolioId: string | null | undefined;
  defaultView?: 'cards' | 'table';
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function formatCompetence(comp: string): string {
  const [y, m] = comp.split('-');
  const monthIdx = parseInt(m ?? '1', 10) - 1;
  const name = MONTH_NAMES[monthIdx] ?? m;
  return `${name}/${y}`;
}

const STATUS_LABELS: Record<PortfolioMonthlyProgressEntryDto['monthStatus'], string> = {
  NO_GOAL: 'Sem meta',
  GOAL_ONLY: 'Meta definida',
  PLAN_OPEN: 'Plano em aberto',
  PLAN_COMPLETED: 'Plano concluído',
  MULTIPLE_PLANS: 'Múltiplos planos',
};

const STATUS_STYLES: Record<PortfolioMonthlyProgressEntryDto['monthStatus'], string> = {
  NO_GOAL: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30',
  GOAL_ONLY: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
  PLAN_OPEN: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  PLAN_COMPLETED: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  MULTIPLE_PLANS: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30',
};

function formatMoney(currency: string, amount: string | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') return '—';
  const grouped = formatCurrency(amount, 'BRL');
  const numeric = grouped.replace(/^R\$ /, '');
  if (numeric === '—') return numeric;
  const sym = currency === 'BRL' ? 'R$' : currency === 'USD' ? 'US$' : currency === 'EUR' ? '€' : currency;
  return `${sym} ${numeric}`;
}

export function MonthlyProgressTimelineSection({
  portfolioId,
  defaultView = 'cards',
}: MonthlyProgressTimelineSectionProps) {
  const { data: timeline, isLoading, error } = useMonthlyPortfolioProgress(portfolioId);
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<'cards' | 'table'>(defaultView);

  if (!portfolioId) return null;

  if (isLoading) {
    return (
      <div
        data-testid="monthly-progress-loading"
        className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 text-sm text-[var(--text-secondary)]"
      >
        <div className="flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
          <span>Carregando evolução mensal da carteira...</span>
        </div>
      </div>
    );
  }

  if (error || !timeline) {
    return (
      <div
        data-testid="monthly-progress-error"
        className="mt-6 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-sm text-rose-300"
      >
        Não foi possível carregar o histórico de evolução mensal.
      </div>
    );
  }

  const { summary, months, currentPortfolioState, safeCopy } = timeline;

  const sortedPositions = [...(currentPortfolioState?.currentPositions ?? [])].sort(
    (a, b) => b.weightPercent - a.weightPercent,
  );

  const toggleMonth = (comp: string) => {
    setExpandedMonths((prev) => ({ ...prev, [comp]: !prev[comp] }));
  };

  return (
    <section
      data-testid="monthly-progress-timeline-section"
      className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Evolução mensal</h2>
            <span className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-0.5 text-xs text-[var(--text-secondary)]">
              {timeline.fromMonth} a {timeline.toMonth} ({summary.monthsCount} meses)
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Acompanhamento histórico comprovável de metas, planos de aporte e compras registradas.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SegmentedControl
            ariaLabel="Modo de visualização do histórico"
            testId="history-view-toggle"
            activeId={viewMode}
            onChange={(id) => setViewMode(id as 'cards' | 'table')}
            options={[
              { id: 'cards', label: 'Cards', testId: 'history-view-cards-btn' },
              { id: 'table', label: 'Tabela', testId: 'toggle-view-mode-btn' },
            ]}
          />
        </div>
      </div>

      {/* KPI Summary Banner */}
      <div
        data-testid="monthly-progress-summary-banner"
        className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-xs">
          <div className="text-[var(--text-secondary)]">Meta configurada</div>
          {summary.monetaryAggregateMode === 'MULTI_CURRENCY' && summary.totalGoalByCurrency ? (
            <div className="mt-1 space-y-0.5">
              {Object.values(summary.totalGoalByCurrency).map((item) => (
                <div key={item.currency} className="text-xs font-bold text-[var(--text-primary)]">
                  {formatMoney(item.currency, item.amount)}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-1 text-sm font-bold text-[var(--text-primary)]">
              {formatMoney(summary.monetaryCurrency ?? 'BRL', summary.totalGoalAmount ?? '')}
            </div>
          )}
          <div className="text-[10px] text-[var(--text-secondary)]">
            em {summary.goalsConfiguredMonths} de {summary.monthsCount} meses
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-xs">
          <div className="text-[var(--text-secondary)]">Total planejado</div>
          {summary.monetaryAggregateMode === 'MULTI_CURRENCY' && summary.totalPlannedByCurrency ? (
            <div className="mt-1 space-y-0.5">
              {Object.values(summary.totalPlannedByCurrency).map((item) => (
                <div key={item.currency} className="text-xs font-bold text-[var(--text-primary)]">
                  {formatMoney(item.currency, item.amount)}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-1 text-sm font-bold text-[var(--text-primary)]">
              {formatMoney(summary.monetaryCurrency ?? 'BRL', summary.totalPlannedAmount ?? '')}
            </div>
          )}
          <div className="text-[10px] text-[var(--text-secondary)]">
            em {summary.plansCreated} planos criados
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-xs">
          <div className="text-[var(--text-secondary)]">Total confirmado</div>
          {summary.monetaryAggregateMode === 'MULTI_CURRENCY' && summary.totalConfirmedByCurrency ? (
            <div className="mt-1 space-y-0.5">
              {Object.values(summary.totalConfirmedByCurrency).map((item) => (
                <div key={item.currency} className="text-xs font-bold text-emerald-400">
                  {formatMoney(item.currency, item.amount)}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-1 text-sm font-bold text-emerald-400">
              {formatMoney(summary.monetaryCurrency ?? 'BRL', summary.totalConfirmedAmount ?? '')}
            </div>
          )}
          <div className="text-[10px] text-[var(--text-secondary)]">
            em {summary.plansCompleted} planos concluídos
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-xs">
          <div className="text-[var(--text-secondary)]">Compras registradas</div>
          {summary.monetaryAggregateMode === 'MULTI_CURRENCY' && summary.totalPurchaseActivityByCurrency ? (
            <div className="mt-1 space-y-0.5">
              {Object.values(summary.totalPurchaseActivityByCurrency).map((item) => (
                <div key={item.currency} className="text-xs font-bold text-[var(--accent)]">
                  {formatMoney(item.currency, item.amount)}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-1 text-sm font-bold text-[var(--accent)]">
              {formatMoney(summary.monetaryCurrency ?? 'BRL', summary.totalPurchaseActivityAmount ?? '')}
            </div>
          )}
          <div className="text-[10px] text-[var(--text-secondary)]">
            operações BUY registradas · em {months.filter((m) => m.purchaseTransactionCount > 0).length} de {months.length} meses
          </div>
        </div>
      </div>

      {/* Current State Card (Isolated, never conflated with past) */}
      {currentPortfolioState && (
        <div
          data-testid="current-portfolio-state-card"
          className="mt-4 rounded-xl border border-sky-500/20 bg-sky-500/5 p-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-500/20 pb-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-sky-200">Carteira atual</span>
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                Estado atual
              </span>
            </div>
            {currentPortfolioState.totalEquity && (
              <div className="text-xl font-bold tabular-nums text-sky-100">
                {formatCurrency(currentPortfolioState.totalEquity, 'BRL')}
              </div>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
            {currentPortfolioState.totalPositions} posições · Não representa a composição histórica.
          </p>
          {sortedPositions.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-sky-500/20 text-[var(--text-secondary)]">
                    <th className="pb-1.5 font-semibold">Ativo</th>
                    <th className="pb-1.5 text-right font-semibold">Peso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-500/10">
                  {sortedPositions.slice(0, 8).map((pos) => (
                    <tr key={pos.assetId} data-testid={`current-position-row-${pos.ticker}`}>
                      <td className="py-1.5 font-semibold text-[var(--text-primary)]">{pos.ticker}</td>
                      <td className="py-1.5 text-right tabular-nums text-[var(--text-secondary)]">
                        {formatPercentage(String(pos.weightPercent), { decimalPlaces: 1 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {sortedPositions.length > 8 && (
                <div className="mt-2">
                  <Disclosure title={`Ver todas as ${sortedPositions.length} posições`} testId="current-positions-all">
                    <table className="w-full text-left text-[11px]">
                      <tbody className="divide-y divide-sky-500/10">
                        {sortedPositions.slice(8).map((pos) => (
                          <tr key={pos.assetId} data-testid={`current-position-row-${pos.ticker}`}>
                            <td className="py-1.5 font-semibold text-[var(--text-primary)]">{pos.ticker}</td>
                            <td className="py-1.5 text-right tabular-nums text-[var(--text-secondary)]">
                              {formatPercentage(String(pos.weightPercent), { decimalPlaces: 1 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Disclosure>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Safety & Honesty Warnings */}
      <div className="mt-4" data-testid="history-disclaimer-card">
        <Disclosure title="Sobre o histórico" badge="Integridade" testId="history-integrity">
          <ul className="list-inside list-disc space-y-1 text-[11px] text-[var(--text-secondary)]">
            <li>{safeCopy.historicalValuationNote}</li>
            <li>{safeCopy.historicalTargetNote}</li>
            <li>{safeCopy.cashSourceNote}</li>
            {safeCopy.multiCurrencyNote && <li>{safeCopy.multiCurrencyNote}</li>}
          </ul>
        </Disclosure>
      </div>

      {/* View Mode: Cards */}
      {viewMode === 'cards' && (
        <div
          data-testid="monthly-progress-cards-container"
          className="mt-5 space-y-3"
        >
          {months.map((m) => {
            const isExpanded = Boolean(expandedMonths[m.competence]);
            return (
              <div
                key={m.competence}
                data-testid={`month-card-${m.competence}`}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {formatCompetence(m.competence)}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        STATUS_STYLES[m.monthStatus]
                      }`}
                    >
                      {STATUS_LABELS[m.monthStatus]}
                    </span>
                  </div>

                  {m.plans.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleMonth(m.competence)}
                      data-testid={`toggle-plan-details-${m.competence}`}
                      className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                    >
                      {isExpanded
                        ? 'Ocultar planos'
                        : `${m.plans.length} ${m.plans.length === 1 ? 'plano' : 'planos'} ▾`}
                    </button>
                  )}
                </div>

                {/* Metrics Grid */}
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div>
                    <div className="text-[10px] text-[var(--text-secondary)]">Meta mensal</div>
                    <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                      {m.goal ? formatMoney(m.goal.currency, m.goal.amount) : '—'}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] text-[var(--text-secondary)]">Planejado em planos</div>
                    {m.monetaryAggregateMode === 'MULTI_CURRENCY' && m.plannedByCurrency ? (
                      <div className="mt-0.5 space-y-0.5">
                        {Object.values(m.plannedByCurrency).map((item) => (
                          <div key={item.currency} className="font-semibold text-[var(--text-primary)]">
                            {formatMoney(item.currency, item.amount)}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                        {m.totalPlannedCents && m.totalPlannedCents > 0
                          ? formatMoney(m.monetaryCurrency ?? 'BRL', m.totalPlannedAmount ?? '')
                          : '—'}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-[10px] text-[var(--text-secondary)]">Confirmado</div>
                    {m.monetaryAggregateMode === 'MULTI_CURRENCY' && m.confirmedByCurrency ? (
                      <div className="mt-0.5 space-y-0.5">
                        {Object.values(m.confirmedByCurrency).map((item) => (
                          <div key={item.currency} className="font-semibold text-emerald-400">
                            {formatMoney(item.currency, item.amount)}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-0.5 font-semibold text-emerald-400">
                        {formatMoney(m.monetaryCurrency ?? 'BRL', m.totalConfirmedAmount ?? '0.00')}
                      </div>
                    )}
                    {m.monetaryAggregateMode === 'MULTI_CURRENCY' && m.candidateByCurrency && Object.keys(m.candidateByCurrency).length > 0 ? (
                      <div className="text-[9px] text-amber-400" data-testid={`month-candidates-${m.competence}`}>
                        Possíveis correspondências:
                        {Object.values(m.candidateByCurrency).map((item) => (
                          <span key={item.currency} className="ml-1">
                            {formatMoney(item.currency, item.amount)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      m.totalCandidateCents !== null && m.totalCandidateCents > 0 && (
                        <div className="text-[9px] text-amber-400" data-testid={`month-candidates-${m.competence}`}>
                          {`Possíveis correspondências: ${formatMoney(m.monetaryCurrency ?? 'BRL', m.totalCandidateAmount)}`}
                        </div>
                      )
                    )}
                  </div>

                  <div>
                    <div className="text-[10px] text-[var(--text-secondary)]">Compras registradas</div>
                    {m.monetaryAggregateMode === 'MULTI_CURRENCY' && m.purchaseActivityByCurrency ? (
                      <div className="mt-0.5 space-y-0.5">
                        {Object.values(m.purchaseActivityByCurrency).map((item) => (
                          <div key={item.currency} className="font-semibold text-[var(--accent)]">
                            {formatMoney(item.currency, item.amount)}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-0.5 font-semibold text-[var(--accent)]">
                        {formatMoney(m.monetaryCurrency ?? 'BRL', m.purchaseActivityAmount ?? '0.00')}
                      </div>
                    )}
                    <div className="text-[9px] text-[var(--text-secondary)]">
                      {m.purchaseTransactionCount} {m.purchaseTransactionCount === 1 ? 'compra' : 'compras'}
                    </div>
                  </div>
                </div>

                {/* Plans List when Expanded or when 1 plan */}
                {isExpanded && m.plans.length > 0 && (
                  <div
                    data-testid={`plans-list-${m.competence}`}
                    className="mt-3 space-y-2 border-t border-[var(--border)] pt-3"
                  >
                    {m.plans.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">{p.name}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                                p.status === 'COMPLETED'
                                  ? 'bg-emerald-500/10 text-emerald-400'
                                  : 'bg-amber-500/10 text-amber-400'
                              }`}
                            >
                              {p.status === 'COMPLETED' ? 'Concluído' : 'Em aberto'}
                            </span>
                          </div>
                          <div className="mt-1 text-[10px] text-[var(--text-secondary)]">
                            Planejado: {formatMoney(p.currency, p.plannedAmount)} • Confirmado: {formatMoney(p.currency, p.confirmedAmount)} ({p.completionPercent}%)
                            {p.candidateCents > 0 && (
                              <span className="text-amber-400" data-testid={`plan-candidate-${p.id}`}>
                                {` • Possíveis correspondências: ${formatMoney(p.currency, p.candidateAmount)}`}
                              </span>
                            )}
                            {p.completedAt && ` • Encerrado em ${p.completedAt.slice(0, 10)}`}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Informative Month Warning */}
                {m.warnings.length > 0 && (
                  <div className="mt-2 text-[10px] text-[var(--text-secondary)]">
                    {m.warnings[0]}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* View Mode: Table Fallback (Accessibility) */}
      {viewMode === 'table' && (
        <div className="mt-5 overflow-x-auto">
          <table
            data-testid="monthly-progress-table"
            className="w-full text-left text-xs"
          >
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-secondary)]">
                <th className="pb-2 font-semibold">Competência</th>
                <th className="pb-2 font-semibold">Meta</th>
                <th className="pb-2 font-semibold">Planejado</th>
                <th className="pb-2 font-semibold">Confirmado</th>
                <th className="pb-2 font-semibold">Compras registradas</th>
                <th className="pb-2 font-semibold">Planos</th>
                <th className="pb-2 font-semibold">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {months.map((m) => (
                <Fragment key={m.competence}>
                <tr className="hover:bg-[var(--surface-elevated)]">
                  <td className="py-2.5 font-medium text-[var(--text-primary)]">
                    <button
                      type="button"
                      aria-expanded={Boolean(expandedMonths[m.competence])}
                      aria-label={expandedMonths[m.competence] ? `Recolher ${m.competence}` : `Expandir ${m.competence}`}
                      data-testid={`month-expand-${m.competence}`}
                      onClick={() =>
                        setExpandedMonths((prev) => ({ ...prev, [m.competence]: !prev[m.competence] }))
                      }
                      style={{
                        minWidth: '44px',
                        minHeight: '44px',
                        marginRight: '4px',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--text-secondary)',
                        fontSize: '0.75rem',
                      }}
                    >
                      {expandedMonths[m.competence] ? '▾' : '▸'}
                    </button>
                    {formatCompetence(m.competence)}
                  </td>
                  <td className="py-2.5 text-[var(--text-secondary)]">
                    {m.goal ? formatMoney(m.goal.currency, m.goal.amount) : '—'}
                  </td>
                  <td className="py-2.5 text-[var(--text-secondary)]">
                    {m.monetaryAggregateMode === 'MULTI_CURRENCY' && m.plannedByCurrency
                      ? Object.values(m.plannedByCurrency)
                          .map((i) => formatMoney(i.currency, i.amount))
                          .join(' / ')
                      : m.totalPlannedCents && m.totalPlannedCents > 0
                      ? formatMoney(m.monetaryCurrency ?? 'BRL', m.totalPlannedAmount ?? '')
                      : '—'}
                  </td>
                  <td className="py-2.5 font-semibold text-emerald-400">
                    {m.monetaryAggregateMode === 'MULTI_CURRENCY' && m.confirmedByCurrency
                      ? Object.values(m.confirmedByCurrency)
                          .map((i) => formatMoney(i.currency, i.amount))
                          .join(' / ')
                      : formatMoney(m.monetaryCurrency ?? 'BRL', m.totalConfirmedAmount ?? '0.00')}
                  </td>
                  <td className="py-2.5 text-[var(--text-primary)]">
                    {m.monetaryAggregateMode === 'MULTI_CURRENCY' && m.purchaseActivityByCurrency
                      ? Object.values(m.purchaseActivityByCurrency)
                          .map((i) => formatMoney(i.currency, i.amount))
                          .join(' / ')
                      : formatMoney(m.monetaryCurrency ?? 'BRL', m.purchaseActivityAmount ?? '0.00')}{' '}
                    ({m.purchaseTransactionCount})
                  </td>
                  <td className="py-2.5 text-[var(--text-secondary)]">
                    {m.completedPlanCount}/{m.plans.length}
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        STATUS_STYLES[m.monthStatus]
                      }`}
                    >
                      {STATUS_LABELS[m.monthStatus]}
                    </span>
                  </td>
                </tr>
                {Boolean(expandedMonths[m.competence]) && (
                  <tr key={`${m.competence}-detail`}>
                    <td colSpan={7} className="pb-3">
                      <div data-testid={`month-plans-${m.competence}`} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                        <div className="mb-2 text-[11px] font-semibold text-[var(--text-primary)]">
                          Planos de {formatCompetence(m.competence)} ({m.plans.length})
                        </div>
                        {m.plans.length === 0 ? (
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            Nenhum plano nesta competência.
                          </div>
                        ) : (
                          <ul className="space-y-1.5">
                            {m.plans.map((plan) => (
                              <li
                                key={plan.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="text-[var(--text-primary)]">{plan.name}</span>
                                <span className="text-[var(--text-secondary)]">
                                  {plan.status} · planejado {formatMoney(plan.currency, plan.plannedAmount)} ·
                                  confirmado {formatMoney(plan.currency, plan.confirmedAmount)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {!m.dataQuality.valuationHistoryAvailable && (
                          <div className="mt-2">
                            <span
                              data-testid={`month-valuation-${m.competence}`}
                              title="Não há valuation histórico auditável para esta competência."
                              className="inline-block rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300"
                            >
                              Sem valuation
                            </span>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
