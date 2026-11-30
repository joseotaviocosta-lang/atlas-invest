import React, { useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { colors, borderRadius, spacing, formatCurrency, formatPercentage, formatQuantity } from '@atlas/ui';
import { Badge, Button, Card, EmptyState } from '../components/ui';
import { usePortfolio } from '../providers/PortfolioProvider';
import { usePortfolioValuation } from '../features/portfolio/hooks';
import { useOpportunityRadar } from '../features/portfolio/useOpportunityRadar';
import { usePortfolioNews } from '../features/portfolio/usePortfolioNews';
import { useOpenExternalLink } from '../lib/useOpenExternalLink';
import { useAttentionPreferences, useMuteAttentionAsset } from '../features/attention/api';
import {
  allRankedRadarItems,
  explainRadarItem,
  positionForAsset,
  radarConfidenceLabel,
  radarItemForAsset,
} from '../features/assets/view-model';
import {
  useMarketInstrument,
  useMarketInstruments,
  useRadarHistory,
  useToggleWatchlist,
  useWatchlist,
  watchedAssetIds,
} from '../features/assets/hooks';
import { relevantNewsForAsset } from '../features/assets/news-model';
import type { PortfolioNewsEventDto } from '../features/portfolio/types';

/**
 * APP-24A — canonical Asset Hub.
 *
 * One predictable page per asset: what it is, whether the user owns it, what
 * the Radar says and why, and the latest asset-specific news. Every block
 * degrades independently; no financial value is computed here.
 */

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

const SectionTitle: React.FC<{ children: React.ReactNode; id?: string }> = ({ children, id }) => (
  <h3
    id={id}
    style={{
      margin: 0,
      fontSize: '1rem',
      fontWeight: 700,
      color: colors.textPrimary,
    }}
  >
    {children}
  </h3>
);

const sentimentVariant = (
  sentiment: PortfolioNewsEventDto['sentiment'],
): 'positive' | 'negative' | 'neutral' => {
  if (sentiment === 'POSITIVE') return 'positive';
  if (sentiment === 'NEGATIVE') return 'negative';
  return 'neutral';
};

const sentimentLabel: Record<PortfolioNewsEventDto['sentiment'], string> = {
  POSITIVE: 'Positivo',
  NEGATIVE: 'Negativo',
  NEUTRAL: 'Neutro',
  UNKNOWN: 'Não classificado',
};

const QuoteBlock: React.FC<{
  price: string | null;
  change: number | null;
  currency: string;
  asOf: string | null;
  stale: boolean;
}> = ({ price, change, currency, asOf, stale }) => (
  <div>
    <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Preço atual</div>
    <div style={{ fontSize: '1.5rem', fontWeight: 700, color: colors.textPrimary }}>
      {price ? formatCurrency(price, currency) : '—'}
    </div>
    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
      {change != null && (
        <span
          style={{
            fontSize: '0.8125rem',
            fontWeight: 600,
            color: change >= 0 ? colors.positive : colors.negative,
          }}
        >
          {formatPercentage(change)}
        </span>
      )}
      {stale && <Badge variant="warning">Cotação desatualizada</Badge>}
    </div>
    <div style={{ fontSize: '0.6875rem', color: colors.textMuted, marginTop: '2px' }}>
      {asOf ? `Atualizado em ${formatTimestamp(asOf)}` : 'Sem cotação disponível'}
    </div>
  </div>
);

export const AssetHubRoute: React.FC = () => {
  const { assetId = '' } = useParams<{ assetId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { selectedPortfolioId } = usePortfolio();
  const portfolioId = searchParams.get('portfolioId') ?? selectedPortfolioId;

  const { radar, isLoading: radarLoading, isError: radarError, refetch: refetchRadar } =
    useOpportunityRadar(portfolioId);
  const { data: valuationRes } = usePortfolioValuation(portfolioId);
  const { data: newsRes, isLoading: newsLoading, isError: newsError, refetch: refetchNews } =
    usePortfolioNews(portfolioId);
  const { data: watchlistRes } = useWatchlist();
  const { data: attentionPrefsRes } = useAttentionPreferences();
  const muteAttention = useMuteAttentionAsset();
  const toggleWatch = useToggleWatchlist();
  const { data: historyRes, isLoading: historyLoading, isError: historyError } =
    useRadarHistory(portfolioId, assetId);
  const { data: catalogRes } = useMarketInstrument(assetId);
  const { data: catalogListRes } = useMarketInstruments();
  const catalog = catalogRes?.data ?? null;


  const position = useMemo(() => positionForAsset(valuationRes?.data, assetId), [valuationRes?.data, assetId]);
  const radarItem = useMemo(
    () => radarItemForAsset(radar, assetId, position?.ticker),
    [radar, assetId, position?.ticker],
  );
  const ticker = radarItem?.ticker ?? position?.ticker ?? catalog?.ticker ?? null;
  const sector =
    catalog?.sector ??
    (radarItem as { sector?: string | null } | null)?.sector ??
    null;
  const sectorPeers = (catalogListRes?.data ?? [])
    .filter(
      (instrument) =>
        instrument.assetId !== assetId &&
        instrument.status === 'ACTIVE' &&
        instrument.coverageState === 'SUFFICIENT_FOR_RADAR' &&
        sector != null &&
        instrument.sector === sector,
    )
    .slice(0, 4);
  const peerScoreById = new Map(
    (radar?.externalUniverse ?? radar?.externalItems ?? []).map((item) => [
      item.assetId,
      item.marketScore,
    ]),
  );
  const watched = watchedAssetIds(watchlistRes?.data);
  const history = historyRes?.data ?? null;

  const peers = useMemo(
    () =>
      allRankedRadarItems(radar)
        .filter(
          (item) =>
            item.assetId !== assetId &&
            item.assetType === (radarItem?.assetType ?? position?.assetType),
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, 4),
    [radar, assetId, radarItem?.assetType, position?.assetType],
  );
  // APP-24A-R1: PRIMARY + RELATED only; MENTIONED stays on the general page.
  const newsItems = useMemo(
    () => relevantNewsForAsset(newsRes?.data?.events, ticker),
    [newsRes?.data?.events, ticker],
  );
  const news = useMemo(() => newsItems.map((item) => item.event), [newsItems]);
  const { open: openExternal, copyFailedLink, status: linkStatus } = useOpenExternalLink();

  const name = radarItem?.name ?? catalog?.name ?? (ticker ? `${ticker}` : 'Ativo');
  const currency = position?.currency ?? catalog?.currency ?? 'BRL';
  const price =
    position?.quote?.price ?? radarItem?.currentPrice ?? catalog?.latestQuote?.close ?? null;
  const change = radarItem?.dailyChangePercent ?? null;
  const components = radarItem ? explainRadarItem(radarItem) : [];

  // The hub is always renderable for a valid route id: absence of data is a
  // state (unowned / no radar / no news), not a 404 page.
  const notFound = assetId.trim().length === 0;

  return (
    <div data-testid="asset-hub" style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.lg}px` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Button variant="outline" size="sm" onClick={() => navigate(-1)} aria-label="Voltar">
          ← Voltar
        </Button>
        <Link to="/radar" style={{ fontSize: '0.8125rem', color: colors.textSecondary, textDecoration: 'none' }}>
          Radar
        </Link>
        <span style={{ color: colors.textMuted }}>/</span>
        <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>{ticker ?? 'Ativo'}</span>
      </div>

      {notFound ? (
        <EmptyState
          title="Ativo não encontrado neste contexto"
          description="Não há posição, análise do Radar ou notícia para este ativo na carteira selecionada."
          actionLabel="Ir para o Radar"
          onAction={() => navigate('/radar')}
        />
      ) : (
        <>
          <Card style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '20px', flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.625rem', fontWeight: 800, color: colors.textPrimary }}>
                    {ticker ?? '—'}
                  </h2>
                  {position ? (
                    <Badge variant="info">Na carteira</Badge>
                  ) : (
                    <Badge variant="neutral">Fora da carteira</Badge>
                  )}
                  {radarItem?.confidence === 'HIGH' && <Badge variant="positive">Destaque no Radar</Badge>}
                  <button
                    type="button"
                    onClick={() =>
                      toggleWatch.mutate({ assetId, watched: watched.has(assetId) })
                    }
                    aria-label={
                      watched.has(assetId)
                        ? 'Remover da lista de acompanhamento'
                        : 'Adicionar à lista de acompanhamento'
                    }
                    data-testid="asset-watch-toggle"
                    style={{
                      minHeight: '32px',
                      padding: '0 10px',
                      borderRadius: `${borderRadius.full}px`,
                      border: `1px solid ${watched.has(assetId) ? colors.warning : colors.border}`,
                      backgroundColor: watched.has(assetId) ? `${colors.warning}18` : 'transparent',
                      color: watched.has(assetId) ? colors.warning : colors.textSecondary,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {watched.has(assetId) ? '★ Acompanhando' : '☆ Acompanhar'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      muteAttention.mutate({
                        assetId,
                        muted: Boolean(attentionPrefsRes?.data?.mutedAssetIds?.includes(assetId)),
                      })
                    }
                    data-testid="asset-attention-mute"
                    style={{
                      minHeight: '32px',
                      padding: '0 10px',
                      borderRadius: `${borderRadius.full}px`,
                      border: `1px solid ${colors.border}`,
                      backgroundColor: 'transparent',
                      color: colors.textSecondary,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {attentionPrefsRes?.data?.mutedAssetIds?.includes(assetId)
                      ? 'Alertas silenciados'
                      : 'Silenciar alertas'}
                  </button>
                </div>
                <div style={{ fontSize: '0.9375rem', color: colors.textSecondary, marginTop: '2px' }}>{name}</div>
                <div style={{ fontSize: '0.75rem', color: colors.textMuted, marginTop: '4px' }}>
                  {radarItem?.assetType ?? position?.assetType ?? catalog?.assetType ?? '—'} · {currency} · B3
                  {catalog?.sector ? ` · ${catalog.sector}` : ''}
                </div>
              </div>
              <QuoteBlock
                price={price}
                change={change}
                currency={currency}
                asOf={
                  position?.quote?.asOf ??
                  radarItem?.updatedAt ??
                  (catalog?.latestQuote ? `${catalog.latestQuote.date}T00:00:00.000Z` : null)
                }
                stale={position?.quoteFreshness === 'STALE' || radarItem?.dataFreshness === 'STALE'}
              />
            </div>
          </Card>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: `${spacing.base}px`,
            }}
          >
            <Card>
              <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Minha posição</div>
              {position ? (
                <>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>
                    {formatQuantity(position.quantity)} cotas
                  </div>
                  <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                    Custo médio:{' '}
                    {position.costBasisStatus === 'KNOWN' && position.averageCost
                      ? formatCurrency(position.averageCost.amount, position.averageCost.currency)
                      : '—'}
                  </div>
                  {position.costBasisStatus === 'INCOMPLETE' && (
                    <Badge variant="warning">Custo incompleto</Badge>
                  )}
                </>
              ) : (
                <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                  Você não possui este ativo na carteira atual.
                </div>
              )}
            </Card>

            <Card>
              <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Radar</div>
              {radarItem ? (
                <>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>
                    {(radarItem as { source?: string }).source === 'EXTERNAL' ? 'Score de mercado' : 'Score'}{' '}
                    {radarItem.score.toFixed(1)}
                  </div>
                  <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                    {radarConfidenceLabel(radarItem.confidence)} · {formatTimestamp(radarItem.updatedAt)}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                  Sem análise do Radar para este ativo.
                </div>
              )}
            </Card>

            <Card>
              <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Notícias recentes</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>{news.length}</div>
              <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                {news.length > 0 ? 'Vinculadas a este ativo' : 'Nenhuma notícia recente encontrada'}
              </div>
            </Card>
          </div>

          <Card style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} data-testid="asset-hub-history">
            <SectionTitle>Evolução do Radar</SectionTitle>
            {historyLoading ? (
              <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>Carregando histórico…</div>
            ) : historyError ? (
              <div style={{ fontSize: '0.8125rem', color: colors.textMuted }}>
                Não foi possível carregar o histórico do Radar.
              </div>
            ) : !history || !history.sufficientHistory ? (
              <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                Histórico insuficiente. O Radar registra um ponto a cada análise explícita.
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>
                    {history.current ? history.current.score.toFixed(1) : '—'}
                  </span>
                  {history.deltaPoints != null && (
                    <Badge variant={history.deltaPoints > 0 ? 'positive' : history.deltaPoints < 0 ? 'negative' : 'neutral'}>
                      {history.deltaPoints > 0 ? '↑ +' : history.deltaPoints < 0 ? '↓ ' : '→ '}
                      {Math.abs(history.deltaPoints).toFixed(1)} pontos
                      {history.current?.scope === 'EXTERNAL' ? ' no score de mercado' : ''}
                    </Badge>
                  )}
                  <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>
                    desde a análise anterior · modelo {history.modelVersion ?? '—'}
                  </span>
                </div>
                <svg width="100%" height="44" viewBox="0 0 240 44" role="img" aria-label="Evolução do score do Radar">
                  {(() => {
                    const points = history.points.slice(-30);
                    const scores = points.map((point) => point.score);
                    const min = Math.min(...scores);
                    const max = Math.max(...scores);
                    const span = max - min || 1;
                    const coordinates = points
                      .map((point, index) => {
                        const x = points.length === 1 ? 0 : (index / (points.length - 1)) * 236 + 2;
                        const y = 40 - ((point.score - min) / span) * 34;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ');
                    return (
                      <polyline
                        points={coordinates}
                        fill="none"
                        stroke={colors.accent}
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    );
                  })()}
                </svg>
              </>
            )}
          </Card>

          {sector && (
            <Card style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} data-testid="asset-hub-sector-peers">
              <SectionTitle>Pares do setor</SectionTitle>
              {sectorPeers.length < 2 ? (
                <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                  Sem pares suficientes neste setor para comparação.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {(() => {
                    const selfScore =
                      typeof (radarItem as { marketScore?: number } | null)?.marketScore === 'number'
                        ? (radarItem as { marketScore: number }).marketScore
                        : null;
                    const ranked = sectorPeers
                      .map((peer) => ({ peer, score: peerScoreById.get(peer.assetId) ?? null }))
                      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
                    const total = ranked.length + 1;
                    const selfRank =
                      selfScore == null
                        ? null
                        : 1 + ranked.filter((entry) => (entry.score ?? -1) > selfScore).length;
                    return (
                      <>
                        {total >= 3 && selfRank != null && (
                          <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                            {selfRank}º de {total} no setor
                          </div>
                        )}
                        {ranked.map(({ peer, score }) => (
                          <div key={peer.assetId} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                            <Link
                              to={`/assets/${encodeURIComponent(peer.assetId)}?portfolioId=${encodeURIComponent(portfolioId ?? '')}`}
                              style={{ fontSize: '0.8125rem', color: colors.accent, textDecoration: 'none' }}
                            >
                              {peer.ticker}
                            </Link>
                            <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                              {peer.subsector ?? peer.sector ?? '—'}
                            </span>
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.textPrimary }}>
                              {score == null ? '—' : score.toFixed(1)}
                            </span>
                          </div>
                        ))}
                      </>
                    );
                  })()}
                </div>
              )}
            </Card>
          )}

          {peers.length > 0 && (
            <Card style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} data-testid="asset-hub-peers">
              <SectionTitle>Comparação por classe</SectionTitle>
              <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>
                Mesma classe de ativo no Radar atual. Não é um par setorial.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {peers.map((peer) => (
                  <div
                    key={peer.assetId}
                    style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}
                  >
                    <Link
                      to={`/assets/${encodeURIComponent(peer.assetId)}?portfolioId=${encodeURIComponent(portfolioId ?? '')}`}
                      style={{ fontSize: '0.8125rem', color: colors.accent, textDecoration: 'none' }}
                    >
                      {peer.ticker}
                    </Link>
                    <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                      {peer.name}
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.textPrimary }}>
                      {peer.score.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="asset-hub-radar">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <SectionTitle>Radar — por que este ativo aparece?</SectionTitle>
              {radarError && (
                <Button variant="outline" size="sm" onClick={() => void refetchRadar()}>
                  Tentar novamente
                </Button>
              )}
            </div>
            {radarLoading ? (
              <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>Carregando análise do Radar…</div>
            ) : radarError ? (
              <div style={{ fontSize: '0.875rem', color: colors.negative }}>
                Não foi possível carregar a análise do Radar.
              </div>
            ) : !radarItem ? (
              <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>
                Este ativo não está no Radar atual. <Link to="/radar">Ver Radar completo</Link>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <Badge variant="neutral">Score {radarItem.score.toFixed(1)}</Badge>
                  <Badge
                    variant={
                      radarItem.confidence === 'HIGH'
                        ? 'positive'
                        : radarItem.confidence === 'MEDIUM'
                          ? 'warning'
                          : 'negative'
                    }
                  >
                    {radarConfidenceLabel(radarItem.confidence)}
                  </Badge>
                  <Badge variant={radarItem.dataFreshness === 'FRESH' ? 'positive' : 'warning'}>
                    {radarItem.dataFreshness === 'FRESH'
                      ? 'Dados atualizados'
                      : radarItem.dataFreshness === 'STALE'
                        ? 'Dados desatualizados'
                        : 'Qualidade limitada'}
                  </Badge>
                  {radarItem.dataProvenance && (
                    <Badge variant="neutral">
                      Cobertura {radarItem.dataProvenance.coveragePercent.toFixed(0)}%
                    </Badge>
                  )}
                </div>

                {components.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {components.map((component) => (
                      <span
                        key={component.label}
                        style={{
                          fontSize: '0.75rem',
                          color: colors.textSecondary,
                          border: `1px solid ${colors.border}`,
                          borderRadius: `${borderRadius.sm}px`,
                          padding: '2px 8px',
                        }}
                      >
                        {component.label}: {component.value.toFixed(0)}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: colors.positive, marginBottom: '4px' }}>
                      Fatores favoráveis
                    </div>
                    {(radarItem.positives ?? []).map((positive) => (
                      <div key={positive} style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                        • {positive}
                      </div>
                    ))}
                    {(radarItem.positives ?? []).length === 0 && (
                      <div style={{ fontSize: '0.8125rem', color: colors.textMuted }}>—</div>
                    )}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: colors.warning, marginBottom: '4px' }}>
                      Pontos de atenção
                    </div>
                    {(radarItem.risks ?? []).map((risk) => (
                      <div key={risk} style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                        • {risk}
                      </div>
                    ))}
                    {(radarItem.risks ?? []).length === 0 && (
                      <div style={{ fontSize: '0.8125rem', color: colors.textMuted }}>—</div>
                    )}
                  </div>
                </div>
              </>
            )}
          </Card>

          <Card style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="asset-hub-position">
            <SectionTitle>Minha posição</SectionTitle>
            {position ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Quantidade</div>
                  <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
                    {formatQuantity(position.quantity)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Custo médio</div>
                  <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
                    {position.costBasisStatus === 'KNOWN' && position.averageCost
                      ? formatCurrency(position.averageCost.amount, position.averageCost.currency)
                      : '—'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Custo total</div>
                  <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
                    {position.costBasisStatus === 'KNOWN' && position.totalCost
                      ? formatCurrency(position.totalCost.amount, position.totalCost.currency)
                      : '—'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Valor de mercado</div>
                  <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary }}>
                    {position.marketValue
                      ? formatCurrency(position.marketValue.amount, position.marketValue.currency)
                      : '—'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Resultado não realizado</div>
                  <div
                    style={{
                      fontSize: '0.9375rem',
                      fontWeight: 600,
                      color:
                        position.unrealizedGainLoss == null
                          ? colors.textMuted
                          : position.unrealizedGainLoss.amount.startsWith('-')
                            ? colors.negative
                            : colors.positive,
                    }}
                  >
                    {position.unrealizedGainLoss
                      ? formatCurrency(position.unrealizedGainLoss.amount, position.unrealizedGainLoss.currency)
                      : '—'}
                    {position.unrealizedGainLossPercent ? ` (${formatPercentage(position.unrealizedGainLossPercent)})` : ''}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>
                Você não possui este ativo na carteira atual.{' '}
                <Link to="/portfolio">Ver carteira</Link>
              </div>
            )}
          </Card>

          <Card style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="asset-hub-news">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <SectionTitle>Últimas notícias</SectionTitle>
              <Button variant="outline" size="sm" onClick={() => void refetchNews()} disabled={newsLoading}>
                {newsLoading ? 'Atualizando…' : 'Atualizar notícias'}
              </Button>
            </div>
            {newsLoading ? (
              <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>Carregando notícias…</div>
            ) : newsError ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '0.875rem', color: colors.negative }}>
                  Não foi possível carregar as notícias.
                </div>
                <Button variant="outline" size="sm" onClick={() => void refetchNews()}>
                  Tentar novamente
                </Button>
              </div>
            ) : news.length === 0 ? (
              <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>
                Nenhuma notícia recente encontrada para este ativo.
              </div>
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {newsItems.slice(0, 10).map(({ event, relation }) => (
                  <li
                    key={event.canonicalEventId || event.id}
                    data-testid={`asset-news-${event.canonicalEventId || event.id}`}
                    style={{ borderTop: `1px solid ${colors.border}`, paddingTop: '10px' }}
                  >
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <Badge variant={sentimentVariant(event.sentiment)}>{sentimentLabel[event.sentiment]}</Badge>
                      <Badge variant={relation === 'PRIMARY' ? 'info' : 'neutral'}>
                        {relation === 'PRIMARY' ? 'Assunto principal' : 'Relacionado'}
                      </Badge>
                      <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
                        {event.sources?.[0]?.name ?? event.provider} · {formatTimestamp(event.publishedAt)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary, marginTop: '4px' }}>
                      {event.headline}
                    </div>
                    {event.summary && (
                      <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '2px' }}>
                        {event.summary.slice(0, 220)}
                        {event.summary.length > 220 ? '…' : ''}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                      {(event.primaryTickers ?? []).map((assetTicker) => (
                        <Link
                          key={assetTicker}
                          to={`/assets/${encodeURIComponent(assetId)}?portfolioId=${encodeURIComponent(portfolioId ?? '')}`}
                          style={{ fontSize: '0.75rem', color: colors.accent, textDecoration: 'none' }}
                        >
                          {assetTicker}
                        </Link>
                      ))}
                      {event.sources?.[0]?.url && (
                        <button
                          type="button"
                          onClick={() => void openExternal(event.sources[0]!.url!)}
                          style={{
                            marginLeft: 'auto',
                            background: 'none',
                            border: 'none',
                            color: colors.accent,
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            minHeight: '32px',
                          }}
                        >
                          Abrir notícia →
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {linkStatus.errorMessage && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.75rem', color: colors.warning }}>{linkStatus.errorMessage}</span>
                <Button variant="outline" size="sm" onClick={() => void copyFailedLink()}>
                  {linkStatus.justCopied ? 'Link copiado' : 'Copiar link'}
                </Button>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};
