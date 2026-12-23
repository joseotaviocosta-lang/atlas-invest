/**
 * APP-26K — Financial goal planner (desktop, read-only simulation).
 * TARGET / SIMULATED_PATH / ACHIEVEMENT_POINT / SUSTAINABILITY_CHECK are
 * kept distinct; first crossing is never presented as sustainable achievement.
 */
import { useMemo, useState } from 'react';
import { colors, spacing, formatCurrency } from '@atlas/ui';
import { Badge, Button, Card, Input, Modal, Select } from '../../../components/ui';
import { useFinancialGoalEvaluation, useFinancialGoalComparison } from '../hooks';
import { formatCompetencePt } from '../labels';

function money(v: string | null | undefined, currency = 'BRL'): string {
  if (v === null || v === undefined) return '—';
  return formatCurrency(v, currency);
}

export function FinancialGoalSection({ portfolioId }: { portfolioId: string | null }) {
  const [goalType, setGoalType] = useState('MONTHLY_PASSIVE_INCOME');
  const [target, setTarget] = useState('5000');
  const [currency, setCurrency] = useState('BRL');
  const [horizon, setHorizon] = useState(120);
  const [rule, setRule] = useState('TRAILING_12M_AVERAGE');
  const [scenario, setScenario] = useState('BASE');
  const [rate, setRate] = useState('100');
  const [contribution, setContribution] = useState('0');
  const [pricePolicy, setPricePolicy] = useState('STRICT');
  const [showCompare, setShowCompare] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  const goalBody = useMemo(
    () => ({
      goal: {
        goalType,
        targetAmount: target || '0',
        currency,
        referenceDate: new Date().toISOString().slice(0, 10),
        maxHorizonMonths: horizon,
        sustainabilityRule: rule,
        consecutiveMonths: rule === 'N_CONSECUTIVE_MONTHS' ? 6 : undefined,
        incomeMetric: 'TOTAL_SIMULATED',
      },
      scenario,
      reinvestmentRatePercent: rate,
      monthlyContribution: contribution || '0',
      strategy: rate === '0' ? 'NO_REINVESTMENT' : 'CURRENT_PORTFOLIO_PROPORTIONAL',
      granularity: 'FRACTIONAL_HYPOTHETICAL',
      pricePolicy,
    }),
    [goalType, target, currency, horizon, rule, scenario, rate, contribution, pricePolicy],
  );

  const evaluation = useFinancialGoalEvaluation();
  const comparison = useFinancialGoalComparison(portfolioId, showCompare, goalBody);
  const result = evaluation.data;
  const ev = result?.evaluation;

  const maxIncome = useMemo(() => {
    let m = 0;
    for (const mo of ev?.months ?? []) m = Math.max(m, Number(mo.income));
    return m;
  }, [ev]);

  const run = () => {
    if (!portfolioId) return;
    evaluation.mutate({ portfolioId, body: goalBody as never });
  };

  return (
    <div role="tabpanel" aria-label="Metas" data-testid="income-goals-tab" style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      <div style={{ display: 'flex', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' }}>
        <strong>Planejador de metas</strong>
        <Badge>SIMULAÇÃO HIPOTÉTICA — NÃO É GARANTIA DE RESULTADO</Badge>
      </div>

      <Card style={{ padding: spacing.md }} data-testid="goal-config">
        <div style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ width: '210px' }}>
            <Select label="Tipo de meta" value={goalType} onChange={(e) => setGoalType(e.target.value)} options={[
              { value: 'MONTHLY_PASSIVE_INCOME', label: 'Renda mensal' },
              { value: 'ANNUAL_PASSIVE_INCOME', label: 'Renda anual' },
              { value: 'VIRTUAL_PORTFOLIO_VALUE', label: 'Patrimônio virtual' },
            ]} />
          </div>
          <div style={{ width: '160px' }}>
            <Input label="Valor da meta" inputMode="decimal" placeholder="5000" value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
          <div style={{ width: '110px' }}>
            <Select label="Moeda" value={currency} onChange={(e) => setCurrency(e.target.value)} options={[{ value: 'BRL', label: 'BRL' }, { value: 'USD', label: 'USD' }]} />
          </div>
          <div style={{ width: '160px' }}>
            <Select label="Horizonte máximo" value={String(horizon)} onChange={(e) => setHorizon(Number(e.target.value))} options={[12, 36, 60, 120, 240].map((h) => ({ value: String(h), label: `${h} meses` }))} />
          </div>
          <div style={{ width: '230px' }}>
            <Select label="Sustentabilidade" value={rule} onChange={(e) => setRule(e.target.value)} options={[
              { value: 'TRAILING_12M_AVERAGE', label: 'Média 12m ≥ meta' },
              { value: 'FIRST_CROSSING', label: 'Primeiro cruzamento' },
              { value: 'N_CONSECUTIVE_MONTHS', label: '6 meses consecutivos' },
              { value: 'ANNUAL_TOTAL', label: 'Anual ≥ 12× meta' },
            ]} />
          </div>
          <div style={{ width: '150px' }}>
            <Select label="Cenário" value={scenario} onChange={(e) => setScenario(e.target.value)} options={[{ value: 'CONSERVATIVE', label: 'Conservador' }, { value: 'BASE', label: 'Base' }, { value: 'UPPER', label: 'Superior' }]} />
          </div>
          <div style={{ width: '150px' }}>
            <Select label="Reinvestimento" value={rate} onChange={(e) => setRate(e.target.value)} options={['0', '25', '50', '75', '100'].map((r) => ({ value: r, label: `${r}%` }))} />
          </div>
          <div style={{ width: '150px' }}>
            <Input label="Aporte mensal" inputMode="decimal" placeholder="0" value={contribution} onChange={(e) => setContribution(e.target.value)} />
          </div>
          <div style={{ width: '200px' }}>
            <Select label="Política de preços" value={pricePolicy} onChange={(e) => setPricePolicy(e.target.value)} options={[{ value: 'STRICT', label: 'Estrita' }, { value: 'DATED_ALLOWED', label: 'Datados permitidos' }]} />
          </div>
          <Button type="button" variant="primary" onClick={run} disabled={!portfolioId || evaluation.isPending} style={{ minHeight: '44px' }}>
            {evaluation.isPending ? 'Simulando…' : 'Simular meta'}
          </Button>
          <Button type="button" variant="secondary" onClick={() => setShowCompare(true)} disabled={!portfolioId} style={{ minHeight: '44px' }}>
            Comparar cenários
          </Button>
        </div>
      </Card>

      {evaluation.error && <p role="alert" data-testid="goal-error">Não foi possível avaliar a meta com estes parâmetros.</p>}

      {result && ev && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: spacing.md }}>
            <Card style={{ padding: spacing.md }} data-testid="goal-card-status">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Resultado simulado</div>
              <div style={{ fontWeight: 700, marginTop: '4px' }}>
                {result.status === 'INSUFFICIENT_PROJECTION_FOUNDATION'
                  ? 'Fundação insuficiente nesta moeda'
                  : ev.reachedSustainable
                    ? 'Meta sustentável atingida na simulação'
                    : ev.reachedFirstCrossing
                      ? 'Apenas primeiro cruzamento (sem sustentabilidade)'
                      : 'META NÃO ATINGIDA NO HORIZONTE SIMULADO'}
              </div>
              <div style={{ fontSize: '0.72rem', color: colors.textMuted }}>{result.label}</div>
            </Card>
            <Card style={{ padding: spacing.md }} data-testid="goal-card-gap">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Gap ao final do horizonte</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(ev.gapAtEnd, currency)}</div>
              <div style={{ fontSize: '0.72rem', color: colors.textMuted }}>Métrica final {money(ev.finalMetric, currency)} · Meta {money(target, currency)}</div>
            </Card>
            <Card style={{ padding: spacing.md }} data-testid="goal-card-dates">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>First crossing</div>
              <div style={{ fontWeight: 700 }}>{ev.firstCrossingPeriod ? formatCompetencePt(ev.firstCrossingPeriod) : '—'}</div>
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary, marginTop: '6px' }}>Sustentável</div>
              <div style={{ fontWeight: 700 }}>{ev.sustainablePeriod ? formatCompetencePt(ev.sustainablePeriod) : '—'}</div>
            </Card>
            <Card style={{ padding: spacing.md }} data-testid="goal-card-wealth">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Patrimônio virtual final</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(result.simulationTotals.finalVirtualWealth, currency)}</div>
              <div style={{ fontSize: '0.72rem', color: colors.textMuted }}>Aportes acumulados {money(result.simulationTotals.cumulativeContributions, currency)}</div>
            </Card>
          </div>

          <Card style={{ padding: spacing.md }} data-testid="goal-timeline">
            <div style={{ fontWeight: 700, marginBottom: '6px' }}>Trajetória simulada × meta</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {ev.months.slice(0, 36).map((m) => (
                <div key={m.period} style={{ display: 'grid', gridTemplateColumns: '80px 1fr 150px', gap: '8px', alignItems: 'center', fontSize: '0.72rem' }}>
                  <span>{formatCompetencePt(m.period)}</span>
                  <span style={{ display: 'block', height: '10px', borderRadius: '3px', backgroundColor: m.sustainable ? colors.positive : m.firstCrossing ? colors.warning : colors.accent, width: `${maxIncome > 0 ? Math.min(100, (Number(m.income) / maxIncome) * 100) : 0}%` }} />
                  <span style={{ color: colors.textSecondary }}>{money(m.income, currency)}{m.sustainable ? ' · sustentável' : m.firstCrossing ? ' · cruzou' : ''}</span>
                </div>
              ))}
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => setDetailOpen(true)} style={{ minHeight: '44px', marginTop: '8px' }}>
              Detalhes da simulação
            </Button>
          </Card>

          {comparison.data && (
            <Card style={{ padding: spacing.md }} data-testid="goal-comparison">
              <div style={{ fontWeight: 700, marginBottom: '6px' }}>Sensibilidade (mesmas demais premissas)</div>
              <div style={{ fontSize: '0.8rem' }}>
                <div style={{ color: colors.textSecondary }}>Por aporte mensal:</div>
                {comparison.data.byContribution.map((r) => (
                  <div key={r.label}>{r.label}: sustentável {r.sustainablePeriod ? formatCompetencePt(r.sustainablePeriod) : '—'} · gap {money(r.gapAtEnd, currency)}</div>
                ))}
                <div style={{ color: colors.textSecondary, marginTop: '6px' }}>Por reinvestimento:</div>
                {comparison.data.byRate.map((r) => (
                  <div key={r.label}>{r.label}: sustentável {r.sustainablePeriod ? formatCompetencePt(r.sustainablePeriod) : '—'} · gap {money(r.gapAtEnd, currency)}</div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      <Modal isOpen={detailOpen} onClose={() => setDetailOpen(false)} title="Detalhe da simulação de meta">
        {ev ? (
          <div style={{ fontSize: '0.85rem', lineHeight: 1.6 }}>
            <div>Meta: {money(target, currency)} ({goalType}) · Regra: {rule}</div>
            <div>First crossing: {ev.firstCrossingPeriod ? formatCompetencePt(ev.firstCrossingPeriod) : '—'} · Sustentável: {ev.sustainablePeriod ? formatCompetencePt(ev.sustainablePeriod) : '—'}</div>
            <div>Métrica inicial: {money(ev.initialMetric, currency)} · Final: {money(ev.finalMetric, currency)}</div>
            <div>Fingerprint: {ev.fingerprint}</div>
            <div>Limitações: {ev.limitations.join(', ')}</div>
            <div style={{ color: colors.textMuted, fontSize: '0.75rem' }}>Simulação hipotética sob premissas explícitas — não é garantia de resultado.</div>
          </div>
        ) : (
          <p>Execute uma simulação primeiro.</p>
        )}
      </Modal>
    </div>
  );
}
