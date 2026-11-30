import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { colors, spacing, formatCurrency } from '@atlas/ui';
import { Badge, Button, Card } from '../../components/ui';
import { usePortfolio } from '../../providers/PortfolioProvider';
import { usePortfolioValuation } from '../portfolio/hooks';
import { useOpportunityRadar } from '../portfolio/useOpportunityRadar';
import { usePortfolioNews } from '../portfolio/usePortfolioNews';
import { useOpenExternalLink } from '../../lib/useOpenExternalLink';
import { useAttentionSignals, type AttentionSignalDto } from '../attention/api';
import { allRankedRadarItems, assetHubHref, explainRadarItem } from '../assets/view-model';
import {
  useMarketCatalogSummary,
  useToggleWatchlist,
  useWatchlist,
  watchedAssetIds,
} from '../assets/hooks';
import {
  buildDailyChanges,
  isRecent,
  selectBriefingNews,
  selectExternalDiscoveries,
  selectHighlights,
  type BriefingNewsItem,
} from './briefing-model';
import {
  limitBriefingItems,
  mergeBriefingChanges,
  resolveBriefingPersonalization,
} from './briefing-personalization';
import { useBriefingPreferences } from './hooks';
import { DEFAULT_BRIEFING_PREFERENCES } from './types';

/**
 * APP-24E — Daily Intelligence Briefing.
 *
 * Aggregates already-loaded read models (portfolio, comparable Radar, news,
 * watchlist, catalog status). No provider calls, no writes, no recommendations.
 */

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

const sentimentLabel: Record<string, string> = {
  POSITIVE: 'Positivo',
  NEGATIVE: 'Negativo',
  NEUTRAL: 'Neutro',
  UNKNOWN: 'Não classificado',
};

const sentimentVariant = (value: string): 'positive' | 'negative' | 'neutral' => {
  if (value === 'POSITIVE') return 'positive';
  if (value === 'NEGATIVE') return 'negative';
  return 'neutral';
};

const NewsRow: React.FC<{ item: BriefingNewsItem }> = ({ item }) => {
  const { open } = useOpenExternalLink();
  const url = item.event.sources?.[0]?.url;
  return (
    <li style={{ borderTop: `1px solid ${colors.border}`, paddingTop: '8px' }}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
        <Badge variant={sentimentVariant(item.event.sentiment)}>
          {sentimentLabel[item.event.sentiment] ?? item.event.sentiment}
        </Badge>
        <Badge variant={item.relation === 'PRIMARY' ? 'info' : 'neutral'}>
          {item.relation === 'PRIMARY' ? 'Principal' : 'Relacionado'}
        </Badge>
        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
          {item.event.sources?.[0]?.name ?? item.event.provider} ·{' '}
          {formatTimestamp(item.event.publishedAt)}
        </span>
      </div>
      <div
        style={{
          fontSize: '0.875rem',
          fontWeight: 600,
          color: colors.textPrimary,
          marginTop: '2px',
        }}
      >
        {item.event.headline}
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        {item.ticker && (
          <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>{item.ticker}</span>
        )}
        {url && (
          <button
            type="button"
            onClick={() => void open(url)}
            style={{
              background: 'none',
              border: 'none',
              color: colors.accent,
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              minHeight: '28px',
              padding: 0,
            }}
          >
            Abrir notícia →
          </button>
        )}
      </div>
    </li>
  );
};

export const DailyBriefing: React.FC = () => {
  const { selectedPortfolioId } = usePortfolio();
  const { data: valuationRes, refetch: refetchValuation } =
    usePortfolioValuation(selectedPortfolioId);
  const {
    radar,
    isLoading: radarLoading,
    isError: radarError,
    refetch: refetchRadar,
  } = useOpportunityRadar(selectedPortfolioId);
  const {
    data: newsRes,
    isLoading: newsLoading,
    isError: newsError,
    refetch: refetchNews,
  } = usePortfolioNews(selectedPortfolioId);
  const { data: watchlistRes, refetch: refetchWatchlist } = useWatchlist();
  const { data: catalogRes, refetch: refetchCatalog } = useMarketCatalogSummary();
  const toggleWatch = useToggleWatchlist();
  const { data: briefingPrefsRes } = useBriefingPreferences();
  const briefingPreferences = briefingPrefsRes?.data ?? DEFAULT_BRIEFING_PREFERENCES;
  const personalization = useMemo(
    () => resolveBriefingPersonalization(briefingPreferences),
    [briefingPreferences],
  );
  const attentionLimit = personalization.density === 'DETAILED' ? 8 : 3;
  const { data: attentionRes } = useAttentionSignals({ unread: true, limit: attentionLimit });

  const valuation = valuationRes?.data ?? null;
  const watched = watchedAssetIds(watchlistRes?.data);
  const now = useMemo(() => new Date(), []);

  const ownedTickers = useMemo(
    () =>
      new Set(
        (valuation?.positions ?? [])
          .map((position) => position.ticker?.toUpperCase() ?? '')
          .filter(Boolean),
      ),
    [valuation?.positions],
  );
  const radarItems = useMemo(() => allRankedRadarItems(radar), [radar]);
  const radarTickers = useMemo(
    () => new Set(radarItems.map((item) => item.ticker.toUpperCase())),
    [radarItems],
  );
  const watchTickerNames = useMemo(
    () =>
      new Set((watchlistRes?.data ?? []).map((item) => item.ticker.toUpperCase()).filter(Boolean)),
    [watchlistRes?.data],
  );

  const newsItems = useMemo(
    () =>
      selectBriefingNews(
        newsRes?.data?.events,
        {
          ownedTickers,
          watchTickers: watchTickerNames,
          radarTickers,
          now,
        },
        {
          limit: personalization.limits.news,
          newsPriority: personalization.newsPriority,
        },
      ),
    [
      newsRes?.data?.events,
      ownedTickers,
      watchTickerNames,
      radarTickers,
      now,
      personalization.limits.news,
      personalization.newsPriority,
    ],
  );

  const externalSource = useMemo(
    () =>
      personalization.focus === 'DISCOVERY' || personalization.density === 'DETAILED'
        ? (radar?.externalUniverse ?? radarItems)
        : radarItems,
    [personalization.focus, personalization.density, radar?.externalUniverse, radarItems],
  );

  const highlights = useMemo(
    () =>
      selectHighlights(radarItems, {
        limit: personalization.limits.highlights,
        focus: personalization.focus,
        watchlistPriority: personalization.watchlistPriority,
        ownedTickers,
        watchTickers: watchTickerNames,
      }),
    [
      radarItems,
      personalization.limits.highlights,
      personalization.focus,
      personalization.watchlistPriority,
      ownedTickers,
      watchTickerNames,
    ],
  );
  const external = useMemo(
    () =>
      selectExternalDiscoveries(externalSource, {
        limit: personalization.limits.external,
        watchlistPriority: personalization.watchlistPriority,
        watchTickers: watchTickerNames,
      }),
    [
      externalSource,
      personalization.limits.external,
      personalization.watchlistPriority,
      watchTickerNames,
    ],
  );
  const externalCount =
    personalization.focus === 'DISCOVERY' || personalization.density === 'DETAILED'
      ? (radar?.externalUniverse?.length ?? external.length)
      : (radar?.externalItems?.length ?? external.length);
  const stalePositions = valuation?.summary?.stalePositions ?? 0;
  const changes = useMemo(
    () =>
      buildDailyChanges({
        news: newsItems,
        ownedTickers,
        stalePositions,
        externalLimited: radar?.externalCoverage?.limited ?? false,
        now,
      }),
    [newsItems, ownedTickers, stalePositions, radar?.externalCoverage?.limited, now],
  );

  const rawAttentionData = (attentionRes as unknown as { data?: unknown } | undefined)?.data;
  const attentionList: AttentionSignalDto[] = Array.isArray(rawAttentionData)
    ? (rawAttentionData as AttentionSignalDto[])
    : Array.isArray((rawAttentionData as { data?: unknown } | undefined)?.data)
      ? (rawAttentionData as { data: AttentionSignalDto[] }).data
      : [];
  const attentionChanges = attentionList.slice(0, attentionLimit).map((signal) => ({
    id: `signal-${signal.id}`,
    label: signal.title,
  }));
  const changeItems = mergeBriefingChanges(
    attentionChanges,
    changes,
    personalization.limits.changes,
  );

  const watchlistItems = useMemo(
    () => limitBriefingItems(watchlistRes?.data ?? [], personalization.limits.watching),
    [watchlistRes?.data, personalization.limits.watching],
  );

  const newsRecentCount = newsItems.filter((item) => isRecent(item.event.publishedAt, now)).length;

  const portfoliosByCurrency = Object.entries(valuation?.totalsByCurrency ?? {}).slice(0, 2);

  const refreshAll = (): void => {
    void refetchValuation();
    void refetchRadar();
    void refetchNews();
    void refetchWatchlist();
    void refetchCatalog();
  };

  const scoreById = useMemo(
    () => new Map(radarItems.map((item) => [item.assetId, item])),
    [radarItems],
  );

  const sectionOrder = personalization.sectionOrder;
  const sectionOrderOf = (id: 'highlights' | 'external' | 'news' | 'watching'): number =>
    sectionOrder.indexOf(id);
  const showExternalSection = personalization.show.external;
  const showNewsSection = personalization.show.news;
  const showWatchingSection = personalization.show.watching && watchlistItems.length > 0;

  return (
    <div
      data-testid="daily-briefing"
      style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.base}px` }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
        }}
      >
        <div>
          <h2
            style={{ margin: 0, fontSize: '1.375rem', fontWeight: 700, color: colors.textPrimary }}
          >
            Resumo do dia
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.8125rem', color: colors.textSecondary }}>
            O que merece atenção agora · {now.toLocaleDateString('pt-BR')} · atualizado{' '}
            {formatTimestamp(now.toISOString())}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refreshAll} data-testid="briefing-refresh">
          Atualizar resumo
        </Button>
      </div>

      <Card style={{ padding: '0.875rem 1.125rem' }} data-testid="briefing-summary">
        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
          {portfoliosByCurrency.map(([currency, totals]) => (
            <div key={currency}>
              <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
                Carteira ({currency})
              </div>
              <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.textPrimary }}>
                {formatCurrency(totals.marketValue?.amount ?? null, currency)}
              </div>
            </div>
          ))}
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Ativos na carteira</div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.textPrimary }}>
              {valuation?.positions.length ?? 0}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Destaques no Radar</div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.positive }}>
              {highlights.length}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Fora da carteira</div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.textPrimary }}>
              {externalCount}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Notícias (24h)</div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.textPrimary }}>
              {newsRecentCount}
            </div>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
            <Link
              to="/portfolio"
              style={{
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: colors.accent,
                textDecoration: 'none',
              }}
            >
              Ver Carteira →
            </Link>
            <Link
              to="/radar"
              style={{
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: colors.accent,
                textDecoration: 'none',
              }}
            >
              Ver Radar →
            </Link>
            <Link
              to="/news"
              style={{
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: colors.accent,
                textDecoration: 'none',
              }}
            >
              Ver Notícias →
            </Link>
          </div>
        </div>
      </Card>

      <Card data-testid="briefing-changes">
        <div
          style={{
            fontSize: '0.8125rem',
            fontWeight: 700,
            color: colors.textPrimary,
            marginBottom: '6px',
          }}
        >
          O que mudou nas últimas 24 horas
        </div>
        {changeItems.length === 0 ? (
          <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
            Nenhuma mudança relevante detectada nas últimas 24 horas.
          </div>
        ) : (
          <ul
            style={{
              margin: 0,
              paddingLeft: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px',
            }}
          >
            {changeItems.map((change) => (
              <li key={change.id} style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                {change.label}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
          gap: `${spacing.base}px`,
        }}
      >
        <Card data-testid="briefing-highlights" style={{ order: sectionOrderOf('highlights') }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.textPrimary }}>
              Radar — destaques
            </div>
            <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>score de mercado</span>
          </div>
          {radarLoading ? (
            <div style={{ fontSize: '0.8125rem', color: colors.textMuted, marginTop: '6px' }}>
              Carregando Radar…
            </div>
          ) : radarError ? (
            <div style={{ fontSize: '0.8125rem', color: colors.negative, marginTop: '6px' }}>
              Análise do Radar indisponível.
            </div>
          ) : highlights.length === 0 ? (
            <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '6px' }}>
              Nenhum destaque no Radar agora.
            </div>
          ) : (
            <ul
              style={{
                margin: '6px 0 0',
                padding: 0,
                listStyle: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              {highlights.map((item) => {
                const inPortfolio = ownedTickers.has(item.ticker.toUpperCase());
                const reason = explainRadarItem(item)[0];
                return (
                  <li
                    key={item.assetId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '8px',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          gap: '6px',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                        }}
                      >
                        <Link
                          to={assetHubHref(item.assetId, selectedPortfolioId)}
                          style={{
                            fontSize: '0.8125rem',
                            fontWeight: 700,
                            color: colors.accent,
                            textDecoration: 'none',
                          }}
                        >
                          {item.ticker}
                        </Link>
                        <Badge variant={inPortfolio ? 'info' : 'neutral'}>
                          {inPortfolio ? 'Na carteira' : 'Fora da carteira'}
                        </Badge>
                      </div>
                      <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
                        {reason ? `${reason.label} ${reason.value.toFixed(0)}` : item.name}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div
                        style={{ fontSize: '0.875rem', fontWeight: 700, color: colors.textPrimary }}
                      >
                        {(item.marketScore ?? item.score).toFixed(1)}
                      </div>
                      <div style={{ fontSize: '0.625rem', color: colors.textMuted }}>
                        {item.confidence}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {showExternalSection && (
          <Card data-testid="briefing-external" style={{ order: sectionOrderOf('external') }}>
            <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.textPrimary }}>
              Descobertas fora da sua carteira
            </div>
            {external.length === 0 ? (
              <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '6px' }}>
                Nenhum ativo externo elegível no momento.
              </div>
            ) : (
              <ul
                style={{
                  margin: '6px 0 0',
                  padding: 0,
                  listStyle: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                {external.map((item) => (
                  <li
                    key={item.assetId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '8px',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          gap: '6px',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                        }}
                      >
                        <Link
                          to={assetHubHref(item.assetId, selectedPortfolioId)}
                          style={{
                            fontSize: '0.8125rem',
                            fontWeight: 700,
                            color: colors.accent,
                            textDecoration: 'none',
                          }}
                        >
                          {item.ticker}
                        </Link>
                        <Badge variant="neutral">
                          {(item as { sector?: string }).sector ?? '—'}
                        </Badge>
                        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
                          {item.name}
                        </span>
                      </div>
                    </div>
                    <div
                      style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}
                    >
                      <span
                        style={{ fontSize: '0.75rem', fontWeight: 700, color: colors.textPrimary }}
                      >
                        {(item.marketScore ?? item.score).toFixed(1)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          toggleWatch.mutate({
                            assetId: item.assetId,
                            watched: watched.has(item.assetId),
                          })
                        }
                        aria-label={
                          watched.has(item.assetId) ? 'Remover do acompanhamento' : 'Acompanhar'
                        }
                        style={{
                          minWidth: '32px',
                          minHeight: '32px',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: watched.has(item.assetId) ? colors.warning : colors.textMuted,
                        }}
                      >
                        {watched.has(item.assetId) ? '★' : '☆'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {radar?.externalCoverage?.limited && (
              <div style={{ marginTop: '6px', fontSize: '0.6875rem', color: colors.textMuted }}>
                Cobertura externa ainda limitada pelo provedor.
              </div>
            )}
          </Card>
        )}

        {showNewsSection && (
          <Card
            data-testid="briefing-news"
            style={{ order: sectionOrderOf('news'), gridColumn: '1 / -1' }}
          >
            <div
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}
            >
              <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.textPrimary }}>
                Notícias importantes
              </div>
              <Link
                to="/news"
                style={{ fontSize: '0.75rem', color: colors.accent, textDecoration: 'none' }}
              >
                Ver todas →
              </Link>
            </div>
            {newsLoading ? (
              <div style={{ fontSize: '0.8125rem', color: colors.textMuted, marginTop: '6px' }}>
                Carregando notícias…
              </div>
            ) : newsError ? (
              <div style={{ fontSize: '0.8125rem', color: colors.negative, marginTop: '6px' }}>
                Não foi possível carregar notícias.
              </div>
            ) : newsItems.length === 0 ? (
              <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '6px' }}>
                Nenhuma notícia relevante nas últimas 24 horas.
              </div>
            ) : (
              <ul
                style={{
                  margin: '6px 0 0',
                  padding: 0,
                  listStyle: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                {newsItems.map((item) => (
                  <NewsRow key={item.event.canonicalEventId || item.event.id} item={item} />
                ))}
              </ul>
            )}
          </Card>
        )}

        {showWatchingSection && (
          <Card
            data-testid="briefing-watchlist"
            style={{ order: sectionOrderOf('watching'), gridColumn: '1 / -1' }}
          >
            <div
              style={{
                fontSize: '0.8125rem',
                fontWeight: 700,
                color: colors.textPrimary,
                marginBottom: '6px',
              }}
            >
              Acompanhando
            </div>
            <ul
              style={{
                margin: 0,
                padding: 0,
                listStyle: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              {watchlistItems.map((item) => {
                const radarItem = scoreById.get(item.assetId);
                const newsCount = newsItems.filter((news) =>
                  (news.event.assets ?? []).some(
                    (ticker) => ticker.toUpperCase() === item.ticker.toUpperCase(),
                  ),
                ).length;
                const inPortfolio = ownedTickers.has(item.ticker.toUpperCase());
                return (
                  <li
                    key={item.assetId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '8px',
                      alignItems: 'center',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        gap: '6px',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <Link
                        to={assetHubHref(item.assetId, selectedPortfolioId)}
                        style={{
                          fontSize: '0.8125rem',
                          fontWeight: 700,
                          color: colors.accent,
                          textDecoration: 'none',
                        }}
                      >
                        {item.ticker}
                      </Link>
                      <Badge variant={inPortfolio ? 'info' : 'neutral'}>
                        {inPortfolio ? 'Na carteira' : 'Fora da carteira'}
                      </Badge>
                      <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
                        {item.quote ? formatCurrency(item.quote.price, item.quote.currency) : '—'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                        {radarItem ? (radarItem.marketScore ?? radarItem.score).toFixed(1) : '—'}
                      </span>
                      {newsCount > 0 && <Badge variant="info">{newsCount} notícia(s)</Badge>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>

      {(stalePositions > 0 || Boolean(catalogRes?.data?.pending)) && (
        <div
          data-testid="briefing-quality"
          style={{
            fontSize: '0.6875rem',
            color: colors.textMuted,
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <span>Qualidade dos dados:</span>
          {stalePositions > 0 && <span>{stalePositions} cotação(ões) defasada(s)</span>}
          {catalogRes?.data?.pending ? (
            <span>{catalogRes.data.pending} instrumento(s) pendente(s)</span>
          ) : null}
        </div>
      )}
    </div>
  );
};
