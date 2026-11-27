import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { colors, borderRadius, spacing } from '@atlas/ui';
import { Badge, Button, Card, EmptyState } from '../components/ui';
import { usePortfolio } from '../providers/PortfolioProvider';
import { usePortfolioValuation } from '../features/portfolio/hooks';
import { useOpportunityRadar } from '../features/portfolio/useOpportunityRadar';
import { usePortfolioNews } from '../features/portfolio/usePortfolioNews';
import { useOpenExternalLink } from '../lib/useOpenExternalLink';
import {
  allRankedRadarItems,
  assetHubHref,
  newsForTickers,
} from '../features/assets/view-model';
import type { PortfolioNewsEventDto } from '../features/portfolio/types';

/**
 * APP-24A — general news hub with three intents:
 * Mercado (everything returned), Minha carteira (owned tickers) and Radar.
 * Every linked ticker leads to the canonical Asset Hub.
 */

type NewsTab = 'MARKET' | 'PORTFOLIO' | 'RADAR';

const TABS: Array<{ id: NewsTab; label: string }> = [
  { id: 'MARKET', label: 'Mercado' },
  { id: 'PORTFOLIO', label: 'Minha carteira' },
  { id: 'RADAR', label: 'Radar' },
];

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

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

export const NewsRoute: React.FC = () => {
  const { selectedPortfolioId } = usePortfolio();
  const { data: newsRes, isLoading, isError, refetch, isFetching } = usePortfolioNews(selectedPortfolioId);
  const { radar } = useOpportunityRadar(selectedPortfolioId);
  const { data: valuationRes } = usePortfolioValuation(selectedPortfolioId);
  const [tab, setTab] = useState<NewsTab>('MARKET');
  const { open: openExternal } = useOpenExternalLink();

  const assetIdByTicker = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of allRankedRadarItems(radar)) map.set(item.ticker.toUpperCase(), item.assetId);
    for (const position of valuationRes?.data.positions ?? []) {
      if (position.ticker) map.set(position.ticker.toUpperCase(), position.assetId);
    }
    return map;
  }, [radar, valuationRes?.data.positions]);

  const ownedTickers = useMemo(
    () =>
      new Set(
        (valuationRes?.data.positions ?? [])
          .map((position) => position.ticker?.toUpperCase() ?? '')
          .filter((ticker) => ticker.length > 0),
      ),
    [valuationRes?.data.positions],
  );
  const radarTickers = useMemo(
    () => new Set(allRankedRadarItems(radar).map((item) => item.ticker.toUpperCase())),
    [radar],
  );

  const events = newsRes?.data?.events ?? [];
  const filtered = useMemo(() => {
    if (tab === 'PORTFOLIO') return newsForTickers(events, ownedTickers);
    if (tab === 'RADAR') return newsForTickers(events, radarTickers);
    return [...events].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }, [events, tab, ownedTickers, radarTickers]);

  const emptyMessage =
    tab === 'PORTFOLIO'
      ? 'Nenhuma notícia recente para os ativos da sua carteira.'
      : tab === 'RADAR'
        ? 'Nenhuma notícia recente para os ativos em destaque no Radar.'
        : 'Nenhuma notícia recente encontrada.';

  return (
    <div data-testid="news-page" style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.lg}px` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.375rem', fontWeight: 700, color: colors.textPrimary }}>
            Notícias
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: colors.textSecondary }}>
            O que mudou recentemente — por mercado, pela sua carteira ou pelos ativos do Radar.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          {isFetching ? 'Atualizando…' : 'Atualizar notícias'}
        </Button>
      </div>

      <div role="tablist" aria-label="Filtros de notícias" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {TABS.map((candidate) => {
          const active = tab === candidate.id;
          return (
            <button
              key={candidate.id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(candidate.id)}
              data-testid={`news-tab-${candidate.id.toLowerCase()}`}
              style={{
                minHeight: '38px',
                padding: '0 14px',
                borderRadius: `${borderRadius.md}px`,
                border: `1px solid ${active ? colors.accent : colors.border}`,
                backgroundColor: active ? `${colors.accent}15` : colors.surface,
                color: active ? colors.accent : colors.textSecondary,
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {candidate.label}
            </button>
          );
        })}
        <span style={{ alignSelf: 'center', fontSize: '0.75rem', color: colors.textMuted }}>
          {filtered.length} notícia(s)
        </span>
      </div>

      {isLoading ? (
        <Card>
          <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>Carregando notícias…</div>
        </Card>
      ) : isError ? (
        <Card>
          <div style={{ fontSize: '0.875rem', color: colors.negative, marginBottom: '8px' }}>
            Não foi possível carregar as notícias.
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Tentar novamente
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState title="Nenhuma notícia" description={emptyMessage} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filtered.slice(0, 50).map((event) => (
            <Card
              key={event.canonicalEventId || event.id}
              data-testid={`news-item-${event.canonicalEventId || event.id}`}
              style={{ padding: '1rem 1.25rem' }}
            >
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <Badge variant={sentimentVariant(event.sentiment)}>{sentimentLabel[event.sentiment]}</Badge>
                <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
                  {event.sources?.[0]?.name ?? event.provider} · {formatTimestamp(event.publishedAt)}
                </span>
              </div>
              <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: colors.textPrimary, marginTop: '4px' }}>
                {event.headline}
              </div>
              {event.summary && (
                <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '2px' }}>
                  {event.summary.slice(0, 260)}
                  {event.summary.length > 260 ? '…' : ''}
                </div>
              )}
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                {[...new Set([...(event.primaryTickers ?? []), ...(event.secondaryTickers ?? [])])].map(
                  (ticker) => {
                    const linkedAssetId = assetIdByTicker.get(ticker.toUpperCase());
                    return linkedAssetId ? (
                      <Link
                        key={ticker}
                        to={assetHubHref(linkedAssetId, selectedPortfolioId)}
                        data-testid={`news-asset-link-${ticker}`}
                        style={{
                          fontSize: '0.75rem',
                          color: colors.accent,
                          textDecoration: 'none',
                          border: `1px solid ${colors.accent}40`,
                          borderRadius: `${borderRadius.sm}px`,
                          padding: '2px 8px',
                        }}
                      >
                        {ticker}
                      </Link>
                    ) : (
                      <span
                        key={ticker}
                        style={{
                          fontSize: '0.75rem',
                          color: colors.textMuted,
                          border: `1px solid ${colors.border}`,
                          borderRadius: `${borderRadius.sm}px`,
                          padding: '2px 8px',
                        }}
                      >
                        {ticker}
                      </span>
                    );
                  },
                )}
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
            </Card>
          ))}
        </div>
      )}

      {newsRes?.data?.asOf && (
        <p style={{ margin: 0, fontSize: '0.6875rem', color: colors.textMuted }}>
          Dados de notícias atualizados em {formatTimestamp(newsRes.data.asOf)}.
        </p>
      )}
    </div>
  );
};
