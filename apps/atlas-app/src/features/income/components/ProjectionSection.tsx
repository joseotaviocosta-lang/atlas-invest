/**
 * APP-26I — Passive income projection desktop section (read-only).
 * REALIZED / ANNOUNCED / PROJECTED are rendered as strictly separate layers.
 * All amounts come from the server projection DTO; Number() is used ONLY for
 * bar widths and sort ordering of already-computed server values.
 */
import { useMemo, useState } from 'react';
import { colors, spacing, formatCurrency } from '@atlas/ui';
import { Badge, Button, Card, Modal } from '../../../components/ui';
import { usePassiveIncomeProjection } from '../hooks';
import type { PassiveIncomeProjectionDto } from '../types';
import { formatCompetencePt } from '../labels';

type Scenario = 'conservative' | 'base' | 'upper';
const SCENARIO_LABEL: Record<Scenario, string> = {
  conservative: 'Conservador',
  base: 'Base',
  upper: 'Superior',
};

function money(v: string | null | undefined, currency = 'BRL'): string {
  if (v === null || v === undefined) return '—';
  return formatCurrency(v, currency);
}
function widthPct(v: string | null, max: number): number {
  if (v === null || max <= 0) return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(100, (n / max) * 100);
}

export function ProjectionSection({ portfolioId }: { portfolioId: string | null }) {
  const [currency, setCurrency] = useState('BRL');
  const [horizon, setHorizon] = useState(12);
  const [scenario, setScenario] = useState<Scenario>('base');
  const [selected, setSelected] = useState<string | null>(null);
  const q = usePassiveIncomeProjection(portfolioId, { currency, horizonMonths: horizon });
  const data: PassiveIncomeProjectionDto | undefined = q.data;

  const maxMonth = useMemo(() => {
    let m = 0;
    for (const t of data?.timeline ?? []) {
      for (const v of [t.realized, t.announced, t.projected.base]) {
        if (v !== null) m = Math.max(m, Number(v));
      }
    }
    return m;
  }, [data]);

  const sortedAssets = useMemo(() => {
    const rows = [...(data?.assets ?? [])];
    rows.sort((a, b) => {
      const av = a.projectedByScenario[scenario];
      const bv = b.projectedByScenario[scenario];
      if (av === null && bv === null) return a.ticker.localeCompare(b.ticker);
      if (av === null) return 1;
      if (bv === null) return -1;
      return Number(bv) - Number(av);
    });
    return rows;
  }, [data, scenario]);

  const selectedAsset = data?.assets.find((a) => a.ticker === selected) ?? null;

  return (
    <div role="tabpanel" aria-label="Projeções" data-testid="income-projection-tab" style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      <div style={{ display: 'flex', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' }}>
        <strong>Projeções de renda passiva</strong>
        <Badge>ESTIMATIVA ESTATÍSTICA — NÃO É GARANTIA DE RESULTADO</Badge>
        <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>
          Realizado ≠ Anunciado ≠ Projetado.
        </span>
      </div>
      <div style={{ display: 'flex', gap: spacing.sm, flexWrap: 'wrap' }}>
        {(['BRL', 'USD'] as const).map((c) => (
          <Button key={c} type="button" variant={currency === c ? 'primary' : 'secondary'} size="sm" onClick={() => setCurrency(c)} style={{ minHeight: '44px' }}>
            {c}
          </Button>
        ))}
        {[3, 6, 12].map((h) => (
          <Button key={h} type="button" variant={horizon === h ? 'primary' : 'secondary'} size="sm" onClick={() => setHorizon(h)} style={{ minHeight: '44px' }}>
            {h}m
          </Button>
        ))}
        {(Object.keys(SCENARIO_LABEL) as Scenario[]).map((s) => (
          <Button key={s} type="button" variant={scenario === s ? 'primary' : 'secondary'} size="sm" onClick={() => setScenario(s)} style={{ minHeight: '44px' }}>
            {SCENARIO_LABEL[s]}
          </Button>
        ))}
      </div>

      {q.isLoading && <p>Carregando projeções…</p>}
      {q.error && <p role="alert">Projeções indisponíveis no momento.</p>}
      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: spacing.md }}>
            <Card style={{ padding: spacing.md }} data-testid="projection-card-realized">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Realizado (últimos 12m)</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(data.summary.realizedLast12Months, currency)}</div>
            </Card>
            <Card style={{ padding: spacing.md }} data-testid="projection-card-announced">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Anunciado conhecido (horizonte)</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(data.summary.announcedKnownTotal, currency)}</div>
              <div style={{ fontSize: '0.72rem', color: colors.textMuted }}>{data.summary.announcedUnknownCount} com valor desconhecido</div>
            </Card>
            <Card style={{ padding: spacing.md }} data-testid="projection-card-projected">
              <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Projetado ({SCENARIO_LABEL[scenario]} · {horizon}m)</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{money(data.summary.projectedTotals[scenario], currency)}</div>
              <div style={{ fontSize: '0.72rem', color: colors.textMuted }}>
                {data.summary.projectedAssets}/{data.summary.eligibleAssets} ativos projetáveis · {data.summary.insufficientAssets} insuficientes
              </div>
            </Card>
          </div>

          <Card style={{ padding: spacing.md }} data-testid="projection-timeline">
            <div style={{ fontWeight: 700, marginBottom: '6px' }}>Linha do tempo mensal</div>
            <div style={{ fontSize: '0.72rem', color: colors.textMuted, marginBottom: '8px' }}>
              <span style={{ color: colors.positive }}>■ Realizado</span>{' '}
              <span style={{ color: colors.accent }}>■ Anunciado</span>{' '}
              <span style={{ color: colors.warning }}>■ Projetado ({SCENARIO_LABEL[scenario]})</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {data.timeline.map((t) => {
                const future = t.coverage === 'PROJECTED' || t.coverage === 'INSUFFICIENT';
                const proj = t.projected[scenario];
                return (
                  <div key={t.period} data-testid={`projection-month-${t.period}`} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 170px', gap: '8px', alignItems: 'center', fontSize: '0.75rem' }}>
                    <span>{formatCompetencePt(t.period)}</span>
                    <span style={{ display: 'flex', height: '12px', borderRadius: '3px', overflow: 'hidden', backgroundColor: colors.surfaceElevated }}>
                      <span style={{ width: `${widthPct(t.realized, maxMonth)}%`, backgroundColor: colors.positive }} />
                      <span style={{ width: `${widthPct(future ? t.announced : null, maxMonth)}%`, backgroundColor: colors.accent }} />
                      <span style={{ width: `${widthPct(future ? proj : null, maxMonth)}%`, backgroundColor: colors.warning }} />
                    </span>
                    <span style={{ color: colors.textSecondary }}>
                      {future
                        ? proj === null && t.announced === null
                          ? 'Dados insuficientes'
                          : `Proj. ${money(proj, currency)}${t.announced ? ` · Anunc. ${money(t.announced, currency)}` : ''}`
                        : `Real. ${money(t.realized, currency)}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card style={{ padding: spacing.md }} data-testid="projection-assets">
            <div style={{ fontWeight: 700, marginBottom: '6px' }}>Projeção por ativo ({SCENARIO_LABEL[scenario]})</div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: colors.textSecondary }}>
                    <th style={{ padding: '6px 8px' }}>Ativo</th>
                    <th style={{ padding: '6px 8px' }}>Classe</th>
                    <th style={{ padding: '6px 8px' }}>Método</th>
                    <th style={{ padding: '6px 8px' }}>Qualidade</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Histórico 12m</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Anunciado</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Projetado</th>
                    <th style={{ padding: '6px 8px' }}>Detalhe</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAssets.map((a) => (
                    <tr key={a.assetId} style={{ borderBottom: `1px solid ${colors.border}` }}>
                      <td style={{ padding: '6px 8px', fontWeight: 600 }}>{a.ticker}</td>
                      <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{a.appliedClass}</td>
                      <td style={{ padding: '6px 8px', color: colors.textSecondary }}>{a.method}</td>
                      <td style={{ padding: '6px 8px' }}><Badge>{a.quality}</Badge></td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{a.historicalWindow.paymentCount} pag.</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(a.announcedKnownTotal, currency)}</td>
                      <td style={{ padding: '6px 8px', textAlign: 'right' }}>{money(a.projectedByScenario[scenario], currency)}</td>
                      <td style={{ padding: '6px 8px' }}>
                        <Button type="button" variant="secondary" size="sm" onClick={() => setSelected(a.ticker)} style={{ minHeight: '44px' }}>
                          Detalhes
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: '0.72rem', color: colors.textMuted, marginTop: '6px' }}>
              Cobertura por qualidade: {Object.entries(data.summary.coverageByQuality).map(([k, v]) => `${k} ${v}`).join(' · ')} · Referência {formatCompetencePt(data.referenceDate.slice(0, 7))} · Estimativa não é garantia de renda futura.
            </p>
          </Card>
        </>
      )}

      <Modal isOpen={selectedAsset !== null} onClose={() => setSelected(null)} title={selectedAsset ? `${selectedAsset.ticker} — projeção` : ''}>
        {selectedAsset && (
          <div style={{ fontSize: '0.85rem', lineHeight: 1.6 }}>
            <div>Método: {selectedAsset.method} · Qualidade: {selectedAsset.quality}</div>
            <div>Janela histórica: {selectedAsset.historicalWindow.start} a {selectedAsset.historicalWindow.end} ({selectedAsset.historicalWindow.coveredMonths} meses cobertos, {selectedAsset.historicalWindow.paymentCount} pagamentos)</div>
            <div>Anunciado conhecido: {money(selectedAsset.announcedKnownTotal, currency)} ({selectedAsset.announcedUnknownCount} com valor desconhecido)</div>
            <div>
              Projetado — Conservador: {money(selectedAsset.projectedByScenario.conservative, currency)} · Base:{' '}
              {money(selectedAsset.projectedByScenario.base, currency)} · Superior: {money(selectedAsset.projectedByScenario.upper, currency)}
            </div>
            {selectedAsset.limitations.length > 0 && <div>Limitações: {selectedAsset.limitations.join(', ')}</div>}
            <div style={{ color: colors.textMuted, fontSize: '0.75rem' }}>Estimativa determinística a partir do histórico canônico — não é anúncio oficial nem pagamento confirmado.</div>
          </div>
        )}
      </Modal>
    </div>
  );
}
