import { useState } from 'react';
import { useHistoricalContributionInsights } from '../useDecisionBrief';

interface HistoricalContributionInsightsSectionProps {
  portfolioId: string | null | undefined;
}

function formatCurrencySymbol(curr: string): string {
  if (curr === 'BRL') return 'R$';
  if (curr === 'USD') return 'US$';
  if (curr === 'EUR') return '€';
  return curr;
}

export function HistoricalContributionInsightsSection({
  portfolioId,
}: HistoricalContributionInsightsSectionProps) {
  const { data: insights, isLoading, error } = useHistoricalContributionInsights(portfolioId);
  const [showAllInsights, setShowAllInsights] = useState(false);

  if (!portfolioId) return null;

  if (isLoading) {
    return (
      <div
        data-testid="contribution-insights-loading"
        className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 text-sm text-[var(--text-secondary)]"
      >
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span>Carregando padrões históricos de aportes...</span>
        </div>
      </div>
    );
  }

  if (error || !insights) {
    return (
      <div
        data-testid="contribution-insights-error"
        className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 text-sm text-amber-400"
      >
        Não foi possível carregar os insights históricos de aportes.
      </div>
    );
  }

  const {
    period,
    overview,
    goalCoverage,
    planCoverage,
    planCompletion,
    executionDistribution,
    activityConsistency,
    candidateReview,
    moneyByCurrency,
    streaks,
    insights: insightItems,
    dataQuality,
    safeCopy,
  } = insights;

  // Empty state check
  if (period.monthsInRange === 0) {
    return (
      <section
        data-testid="contribution-insights-empty"
        aria-label="Padrões históricos de aportes"
        className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 text-sm"
      >
        <h3 className="text-base font-semibold text-[var(--text-primary)]">
          Padrões de Aportes e Execução
        </h3>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Ainda não há competências suficientes para identificar padrões históricos.
        </p>
      </section>
    );
  }

  const currencies = Object.keys(moneyByCurrency.confirmedToPlannedPercentByCurrency);

  return (
    <section
      data-testid="contribution-insights-section"
      aria-label="Padrões históricos de aportes e execução"
      className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 md:p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Padrões de Aportes e Execução
            </h3>
            <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
              {`${period.fromMonth} a ${period.toMonth} (${period.monthsInRange} meses)`}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Análise descritiva factual da regularidade de planos e compras registradas no ledger.
          </p>
        </div>
      </div>

      {/* Limited History Notice if < 3 months */}
      {!overview.patternInsightsAvailable && (
        <div
          data-testid="limited-history-notice"
          className="mt-4 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-xs text-sky-300"
        >
          Histórico inferior a 3 competências: dados consolidados de forma pontual; identificação de
          padrões recorrentes requer ao menos 3 meses analisados.
        </div>
      )}

      {/* Summary Cards */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* Meses Analisados */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Meses analisados
          </span>
          <div className="mt-1 text-xl font-bold text-[var(--text-primary)]">
            {period.monthsInRange}
          </div>
          <span className="text-[10px] text-[var(--text-secondary)]">
            {period.fromMonth} a {period.toMonth}
          </span>
        </div>

        {/* Meses com Meta */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Meses com meta
          </span>
          <div className="mt-1 text-xl font-bold text-[var(--text-primary)]">
            {goalCoverage.monthsWithGoal}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              de {goalCoverage.monthsInRange}
            </span>
          </div>
          <span className="text-[10px] text-sky-400 font-medium">
            {goalCoverage.coveragePercent}% de cobertura
          </span>
        </div>

        {/* Meses com Compras */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Compras registradas
          </span>
          <div className="mt-1 text-xl font-bold text-[var(--text-primary)]">
            {activityConsistency.monthsWithPurchaseActivity}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              de {period.monthsInRange}
            </span>
          </div>
          <span className="text-[10px] text-[var(--text-secondary)]">
            Maior seq: {streaks.longestPurchaseActivityStreak} mês(es)
          </span>
        </div>

        {/* Planos Concluídos */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Planos concluídos
          </span>
          <div className="mt-1 text-xl font-bold text-[var(--text-primary)]">
            {planCompletion.plansCompleted}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              de {planCompletion.plansCreated}
            </span>
          </div>
          <span className="text-[10px] text-emerald-400 font-medium">
            {planCoverage.monthsWithPlan} meses com plano ({planCompletion.plansOpen} abertos)
          </span>
        </div>
      </div>

      {/* Plan Execution Distribution Card */}
      <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Distribuição de Execução Financeira dos Planos
          </h4>
          <span className="text-[11px] text-[var(--text-secondary)]">
            {executionDistribution.totalPlansEvaluated} plano(s) avaliado(s)
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {/* Sem atividade */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5">
            <span className="text-[10px] font-medium text-zinc-400">Sem atividade</span>
            <div className="mt-0.5 text-base font-bold text-zinc-300">
              {executionDistribution.noConfirmedActivityCount}
            </div>
            <span className="text-[9px] text-zinc-500">0% confirmado</span>
          </div>

          {/* Abaixo */}
          <div className="rounded-lg border border-rose-950/60 bg-rose-950/20 p-2.5">
            <span className="text-[10px] font-medium text-rose-400">Abaixo do planejado</span>
            <div className="mt-0.5 text-base font-bold text-rose-300">
              {executionDistribution.belowPlanCount}
            </div>
            <span className="text-[9px] text-rose-400/70">&lt; 90% da meta</span>
          </div>

          {/* Próximo */}
          <div className="rounded-lg border border-amber-950/60 bg-amber-950/20 p-2.5">
            <span className="text-[10px] font-medium text-amber-400">Próximo do planejado</span>
            <div className="mt-0.5 text-base font-bold text-amber-300">
              {executionDistribution.nearPlanCount}
            </div>
            <span className="text-[9px] text-amber-400/70">90% a 99%</span>
          </div>

          {/* Na faixa */}
          <div className="rounded-lg border border-emerald-950/60 bg-emerald-950/20 p-2.5">
            <span className="text-[10px] font-medium text-emerald-400">Dentro da faixa</span>
            <div className="mt-0.5 text-base font-bold text-emerald-300">
              {executionDistribution.atPlanCount}
            </div>
            <span className="text-[9px] text-emerald-400/70">100% a 110%</span>
          </div>

          {/* Acima */}
          <div className="rounded-lg border border-sky-950/60 bg-sky-950/20 p-2.5">
            <span className="text-[10px] font-medium text-sky-400">Acima do planejado</span>
            <div className="mt-0.5 text-base font-bold text-sky-300">
              {executionDistribution.abovePlanCount}
            </div>
            <span className="text-[9px] text-sky-400/70">&gt; 110% da meta</span>
          </div>
        </div>
      </div>

      {/* Multi-Currency & Totals by Currency */}
      {currencies.length > 0 && (
        <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Execução e Totais por Moeda
          </h4>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Valores mantidos estritamente isolados por moeda original (sem conversão FX).
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {currencies.map((curr) => {
              const exec = moneyByCurrency.confirmedToPlannedPercentByCurrency[curr];
              const planned = moneyByCurrency.plannedByCurrency[curr]?.amount ?? '0.00';
              const confirmed = moneyByCurrency.confirmedByCurrency[curr]?.amount ?? '0.00';
              const purchases =
                moneyByCurrency.purchaseActivityByCurrency[curr]?.amount ?? '0.00';
              const sym = formatCurrencySymbol(curr);

              return (
                <div
                  key={curr}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--text-primary)]">{curr}</span>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                      {exec ? `${exec.percent}% executado` : '—'}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] text-[var(--text-secondary)]">
                    <div className="flex justify-between">
                      <span>Planejado em planos:</span>
                      <span className="font-medium text-[var(--text-primary)]">
                        {sym} {planned}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Confirmado em planos:</span>
                      <span className="font-medium text-emerald-400">
                        {sym} {confirmed}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-zinc-800/60 pt-1">
                      <span>Compras totais registradas:</span>
                      <span className="font-medium text-[var(--text-primary)]">
                        {sym} {purchases}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Candidate Backlog Card (if any candidates exist) */}
      {(candidateReview.openPlansWithCandidates > 0 ||
        candidateReview.completedPlansWithCandidates > 0) && (
        <div
          data-testid="candidate-review-card"
          className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs"
        >
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
            <h4 className="font-semibold text-amber-300">
              Revisão de Transações Candidatas
            </h4>
          </div>
          <div className="mt-2 space-y-1.5 text-zinc-300">
            {candidateReview.openPlansWithCandidates > 0 && (
              <p>
                • <strong>{candidateReview.openPlansWithCandidates} plano(s) aberto(s)</strong>{' '}
                possuem correspondências pendentes de revisão ou confirmação.
              </p>
            )}
            {candidateReview.completedPlansWithCandidates > 0 && (
              <p className="text-zinc-400">
                • <strong>{candidateReview.completedPlansWithCandidates} plano(s) concluído(s)</strong>{' '}
                tiveram possíveis compras na mesma competência não vinculadas antes do encerramento.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Deterministic Insights List */}
      <div className="mt-5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Observações e Padrões Históricos ({insightItems.length})
          </h4>
          {insightItems.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllInsights((prev) => !prev)}
              className="text-xs text-primary hover:underline"
            >
              {showAllInsights ? 'Recolher' : 'Ver todos'}
            </button>
          )}
        </div>

        <div className="mt-2.5 space-y-2">
          {(showAllInsights ? insightItems : insightItems.slice(0, 4)).map((item) => {
            const isAttention = item.severity === 'ATTENTION';
            return (
              <div
                key={item.code}
                data-testid={`insight-item-${item.code}`}
                className={`rounded-xl border p-3 text-xs ${
                  isAttention
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                    : 'border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      isAttention
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-sky-400/20 text-sky-300'
                    }`}
                  >
                    {isAttention ? 'ATENÇÃO' : 'INFO'}
                  </span>
                  <span className="font-semibold">{item.title}</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Safety & Integrity Footer */}
      <div className="mt-5 border-t border-[var(--border)] pt-3 text-[10px] text-[var(--text-secondary)]">
        <p>• {safeCopy.behavioralScoringNote}</p>
        <p>• {safeCopy.cashSourceNote}</p>
        {dataQuality.currencyMismatchCount > 0 && (
          <p className="text-amber-400">• Atenção: {dataQuality.currencyMismatchCount} divergência(s) de moeda registrada(s) no histórico.</p>
        )}
      </div>
    </section>
  );
}
