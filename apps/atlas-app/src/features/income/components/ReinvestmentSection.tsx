/**
 * APP-26J — Dividend reinvestment simulator (desktop, read-only).
 * Every value is server-computed; the client only formats and scales visuals.
 * SIMULATED results are hypothetical and never canonical portfolio facts.
 */
import { useMemo, useState } from 'react';
import { colors, spacing, formatCurrency } from '@atlas/ui';
import { Badge, Card, Input, Select } from '../../../components/ui';
import { useReinvestmentSimulation, useReinvestmentComparison } from '../hooks';
import { formatCompetencePt } from '../labels';

function money(v: string | null | undefined, currency = 'BRL'): string {
  if (v === null || v === undefined) return '—';
  return formatCurrency(v, currency);
}

export function ReinvestmentSection({ portfolioId }: { portfolioId: string | null }) {
  const [currency, setCurrency] = useState('BRL');
  const [horizon, setHorizon] = useState(12);
  const [scenario, setScenario] = useState('BASE');
  const [rate, setRate] = useState('100');
  const [contribution, setContribution] = useState('0');
  const [granularity, setGranularity] = useState('FRACTIONAL_HYPOTHETICAL');
  const [pricePolicy, setPricePolicy] = useState('STRICT');
  const params = {
    currency,
    horizonMonths: horizon,
    scenario,
    reinvestmentRatePercent: rate,
    monthlyContribution: contribution || '0',
    strategy: rate === '0' ? 'NO_REINVESTMENT' : 'CURRENT_PORTFOLIO_PROPORTIONAL',
    granularity,
    pricePolicy,
  };
  const q = useReinvestmentSimulation(portfolioId, params);
  const cmp = useReinvestmentComparison(portfolioId, params);
  const sim = q.data?.simulation;

  const maxIncome = useMemo(() => {
    let m = 0;
    for (const mo of sim?.months ?? []) m = Math.max(m, Number(mo.income));
    return m;
  }, [sim]);

  return (
    <div role="tabpanel" aria-label="Reinvestimento" data-testid="income-reinvestment-tab" style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      <div style={{ display: 'flex', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' }}>
        <strong>Simulador de reinvestimento</strong>
        <Badge>SIMULAÇÃO HIPOTÉTICA</Badge>
        <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>
          Valores simulados — não são operações reais nem saldos da carteira.
        </span>
      </div>

      <Card style={{ padding: spacing.md }} data-testid="reinvestment-config">
        <div style={{ display: 'flex', gap: spacing.md, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ width: '120px' }}>
            <Select label="Moeda" value={currency} onChange={(e) => setCurrency(e.target.value)} options={[{ value: 'BRL', label: 'BRL' }, { value: 'USD', label: 'USD' }]} />
          </div>
          <div style={{ width: '150px' }}>
            <Select label="Horizonte" value={String(horizon)} onChange={(e) => setHorizon(Number(e.target.value))} options={[12, 36, 60, 120].map((h) => ({ value: String(h), label: `${h} meses` }))} />
          </div>
          <div style={{ width: '160px' }}>
            <Select label="Cenário (26I)" value={scenario} onChange={(e) => setScenario(e.target.value)} options={[{ value: 'CONSERVATIVE', label: 'Conservador' }, { value: 'BASE', label: 'Base' }, { value: 'UPPER', label: 'Superior' }]} />
          </div>
          <div style={{ width: '180px' }}>
            <Select label="Reinvestimento" value={rate} onChange={(e) => setRate(e.target.value)} options={['0', '25', '50', '75', '100'].map((r) => ({ value: r, label: `${r}%` }))} />
          </div>
          <div style={{ width: '180px' }}>
            <Input label="Aporte mensal (hipotético)" inputMode="decimal" placeholder="0" value={contribution} onChange={(e) => setContribution(e.target.value)} />
          </div>
          <div style={{ width: '200px' }}>
            <Select label="Granularidade" value={granularity} onChange={(e) => setGranularity(e.target.value)} options={[{ value: 'WHOLE_UNITS', label: 'Unidades inteiras' }, { value: 'FRACTIONAL_HYPOTHETICAL', label: 'Fracionária hipotética' }]} />
          </div>
          <div style={{ width: '220px' }}>
            <Select label="Política de preços" value={pricePolicy} onChange={(e) => setPricePolicy(e.target.value)} options={[{ value: 'STRICT', label: 'Estrita (atual/recente)' }, { value: 'DATED_ALLOWED', label: 'Datados permitidos (qualificado)' }]} />
          </div>
        </div>
        <p style={{ fontSize: '0.72rem', color: colors.textMuted, marginTop: '6px' }}>
          Preço constante na referência (sem crescimento presumido) · crescimento de renda/preço 0% · sem custos modelados · aportes não são renda.
        </p>
      </Card>

      {q.isLoading && <p>Carregando simulação…</p>}
      {q.error && <p role="alert">Simulação indisponível para estes parâmetros.</p>}
      {sim && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: spacing.md }}>
            <Card style={{ padding: spacing.md }} data-testid="reinv-card-initial">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Patrimônio inicial (referência)</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(sim.totals.initialInvestedValue, currency)}</div>
            </Card>
            <Card style={{ padding: spacing.md }} data-testid="reinv-card-final">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Patrimônio virtual final</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(sim.totals.finalVirtualWealth, currency)}</div>
              <div style={{ fontSize: '0.72rem', color: colors.textMuted }}>Investido {money(sim.totals.finalInvestedValue, currency)} · Caixa {money(sim.totals.finalCash, currency)}</div>
            </Card>
            <Card style={{ padding: spacing.md }} data-testid="reinv-card-income">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Renda simulada acumulada</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(sim.totals.cumulativeIncome, currency)}</div>
              <div style={{ fontSize: '0.72rem', color: colors.textMuted }}>
                Reinvestida {money(sim.totals.cumulativeReinvested, currency)} · Retirada {money(sim.totals.cumulativeWithdrawn, currency)} · Aportes {money(sim.totals.cumulativeContributions, currency)}
              </div>
            </Card>
            <Card style={{ padding: spacing.md }} data-testid="reinv-card-month">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Renda do último mês</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(sim.totals.lastMonthIncome, currency)}</div>
              <div style={{ fontSize: '0.72rem', color: colors.textMuted }}>Média 12m finais {money(sim.totals.avgMonthlyIncomeLast12, currency)}</div>
            </Card>
          </div>

          <Card style={{ padding: spacing.md }} data-testid="reinv-chart">
            <div style={{ fontWeight: 700, marginBottom: '6px' }}>Renda simulada mensal</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {sim.months.slice(-24).map((m) => (
                <div key={m.period} style={{ display: 'grid', gridTemplateColumns: '80px 1fr 130px', gap: '8px', alignItems: 'center', fontSize: '0.72rem' }}>
                  <span>{formatCompetencePt(m.period)}</span>
                  <span style={{ display: 'block', height: '10px', borderRadius: '3px', backgroundColor: colors.accent, width: `${maxIncome > 0 ? Math.min(100, (Number(m.income) / maxIncome) * 100) : 0}%` }} />
                  <span style={{ color: colors.textSecondary }}>{money(m.income, currency)}</span>
                </div>
              ))}
            </div>
            {sim.coverage.longHorizonAssumptionDependent && (
              <div style={{ fontSize: '0.72rem', color: colors.warning, marginTop: '6px' }}>LONG_HORIZON_ASSUMPTION_DEPENDENT — extensão além de 12m usa média da projeção-base.</div>
            )}
          </Card>

          {cmp.data && (
            <Card style={{ padding: spacing.md }} data-testid="reinv-comparison">
              <div style={{ fontWeight: 700, marginBottom: '6px' }}>Comparação de cenários (mesmas premissas)</div>
              <div style={{ fontSize: '0.8rem' }}>
                {cmp.data.scenarios.map((s) => (
                  <div key={s.ratePercent}>Reinvestimento {s.ratePercent}% → patrimônio final {money(s.finalVirtualWealth, currency)} (renda acumulada {money(s.cumulativeIncome, currency)})</div>
                ))}
                <div style={{ color: colors.textSecondary }}>Incremental 100% vs 0%: {money(cmp.data.incremental100vs0Wealth, currency)}</div>
              </div>
            </Card>
          )}

          <Card style={{ padding: spacing.md }} data-testid="reinv-assets">
            <div style={{ fontWeight: 700, marginBottom: '6px' }}>Resultado por ativo</div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: colors.textSecondary }}>
                    <th style={{ padding: '6px 8px' }}>Ativo</th>
                    <th style={{ padding: '6px 8px' }}>Classe</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Qtd. inicial</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Qtd. virtual final</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Adicionadas</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Renda simulada</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Patrimônio virtual</th>
                    <th style={{ padding: '6px 8px' }}>Compra</th>
                  </tr>
                </thead>
                <tbody>
                  {[...sim.assets].map((a) => (
                    <tr key={a.ticker} style={{ borderBottom: `1px solid ${colors.border}` }}>
                      <td style={{ padding: '6px 8px', fontWeight: 600 }}>{a.ticker}</td>
                      <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{a.appliedClass}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{a.initialQuantity}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{a.finalQuantity}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{a.unitsAdded}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(a.totalIncomeSimulated, currency)}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(a.finalMarketValue, currency)}</td>
                      <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{a.purchaseEligible ? 'elegível' : 'inelegível'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: '0.72rem', color: colors.textMuted, marginTop: '6px' }}>
              Cobertura: {sim.coverage.eligiblePurchaseAssets} elegíveis para compra · {sim.coverage.incomeScalingAssets} com base unitária · {sim.coverage.excludedAssets} excluídos · renormalização {sim.coverage.renormalized ? 'sim' : 'não'}
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
