import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { colors, borderRadius, spacing, formatCurrency, formatPercentage } from '@atlas/ui';
import { Badge, Button, Card, EmptyState } from '../components/ui';
import { usePortfolio } from '../providers/PortfolioProvider';
import { usePortfolioValuation } from '../features/portfolio/hooks';
import { useOpportunityRadar } from '../features/portfolio/useOpportunityRadar';
import { useToggleWatchlist, useWatchlist, watchedAssetIds } from '../features/assets/hooks';
import { MarketUniverseCard } from '../features/assets/components/MarketUniverseCard';
import type { OpportunityRadarItemDto } from '../features/portfolio/types';
import {
  allRankedRadarItems,
  assetHubHref,
  explainRadarItem,
  filterRadarItems,
  isRadarHighlight,
  ownedAssetIds,
  radarConfidenceLabel,
  sortRadarItems,
  summarizeRadar,
  type RadarFilterState,
  type RadarScope,
  type RadarSort,
} from '../features/assets/view-model';

/**
 * APP-24A-R1 — Radar landing page.
 *
 * Answers "which assets deserve attention now, and why?" with a compact,
 * scannable hierarchy. Filters live in the URL so Radar → asset → back keeps
 * the exact same view.
 */

function formatTimestamp(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

const SCOPES: Array<{ value: RadarScope; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'OWNED', label: 'Na carteira' },
  { value: 'UNOWNED', label: 'Fora da carteira' },
  { value: 'HIGHLIGHTS', label: 'Destaques' },
  { value: 'WATCHING', label: 'Acompanhando' },
];

const SORTS: Array<{ value: RadarSort; label: string }> = [
  { value: 'SCORE', label: 'Maior score de mercado' },
  { value: 'TICKER', label: 'Ticker (A–Z)' },
  { value: 'CHANGE', label: 'Maior variação' },
];

/** Shared dark-theme control surface (search + selects). */
const controlStyle: React.CSSProperties = {
  height: '38px',
  padding: '0 10px',
  borderRadius: `${borderRadius.md}px`,
  border: `1px solid ${colors.border}`,
  backgroundColor: colors.surface,
  color: colors.textPrimary,
  colorScheme: 'dark',
  fontSize: '0.8125rem',
  outline: 'none',
};

const focusControl = (event: React.FocusEvent<HTMLElement>): void => {
  event.currentTarget.style.borderColor = colors.accent;
  event.currentTarget.style.boxShadow = `0 0 0 2px ${colors.accent}33`;
};

const blurControl = (event: React.FocusEvent<HTMLElement>): void => {
  event.currentTarget.style.borderColor = colors.border;
  event.currentTarget.style.boxShadow = 'none';
};

const confidenceVariant = (
  confidence: OpportunityRadarItemDto['confidence'],
): 'positive' | 'warning' | 'negative' | 'neutral' => {
  if (confidence === 'HIGH') return 'positive';
  if (confidence === 'MEDIUM') return 'warning';
  if (confidence === 'LOW') return 'negative';
  return 'neutral';
};

const RadarCard: React.FC<{
  item: OpportunityRadarItemDto;
  portfolioId: string | null;
  inPortfolio: boolean;
  watched: boolean;
  onToggleWatch: () => void;
}> = ({ item, portfolioId, inPortfolio, watched, onToggleWatch }) => {
  const components = explainRadarItem(item).slice(0, 3);
  const isExternal = (item as { source?: string }).source === 'EXTERNAL';
  return (
    <Card
      data-testid={`radar-card-${item.ticker}`}
      style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '1rem 1.125rem' }}
    >
      {/* 1 — identity */}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <Link
          to={assetHubHref(item.assetId, portfolioId)}
          style={{ fontSize: '1.0625rem', fontWeight: 700, color: colors.accent, textDecoration: 'none' }}
        >
          {item.ticker}
        </Link>
        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>{item.assetType}</span>
        {inPortfolio ? (
          <Badge variant="info">Na carteira</Badge>
        ) : (
          <Badge variant="neutral">Fora da carteira</Badge>
        )}
        {isRadarHighlight(item) && <Badge variant="positive">Destaque</Badge>}
        {watched && <Badge variant="neutral">Acompanhando</Badge>}
        <button
          type="button"
          onClick={onToggleWatch}
          aria-label={watched ? `Remover ${item.ticker} da lista de acompanhamento` : `Acompanhar ${item.ticker}`}
          title={watched ? 'Remover do acompanhamento' : 'Acompanhar sem possuir'}
          data-testid={`watch-toggle-${item.ticker}`}
          style={{
            marginLeft: 'auto',
            minWidth: '32px',
            minHeight: '32px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: '1rem',
            color: watched ? colors.warning : colors.textMuted,
          }}
        >
          {watched ? '★' : '☆'}
        </button>
      </div>

      {/* 2 — name + price */}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-end' }}>
        <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, minWidth: 0 }}>
          {item.name}
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <span style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
            {formatCurrency(item.currentPrice, 'BRL')}
          </span>
          <span
            style={{
              marginLeft: '8px',
              fontSize: '0.75rem',
              fontWeight: 600,
              color:
                item.dailyChangePercent == null
                  ? colors.textMuted
                  : item.dailyChangePercent >= 0
                    ? colors.positive
                    : colors.negative,
            }}
          >
            {item.dailyChangePercent == null ? '—' : formatPercentage(item.dailyChangePercent)}
          </span>
        </div>
      </div>

      {/* 3 — signal */}
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.textPrimary }}>
          {isExternal ? 'Score de mercado' : 'Score'} {item.score.toFixed(1)}
        </span>
        {!isExternal && typeof item.marketScore === 'number' && (
          <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
            Mercado {item.marketScore.toFixed(1)}
          </span>
        )}
        <Badge variant={confidenceVariant(item.confidence)}>{radarConfidenceLabel(item.confidence)}</Badge>
        {item.dataFreshness !== 'FRESH' && (
          <span
            title="A cotação usada nesta análise está defasada. A análise em si tem data própria no rodapé."
            style={{ fontSize: '0.6875rem', color: colors.textMuted }}
          >
            · Cotação defasada
          </span>
        )}
      </div>

      {/* 4 — why (compact) */}
      <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
        <span style={{ color: colors.textMuted }}>Por que apareceu: </span>
        {components.length > 0
          ? components.map((component) => `${component.label} ${component.value.toFixed(0)}`).join(' · ')
          : '—'}
      </div>

      {isExternal && (
        <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
          Contexto de carteira indisponível (ativo fora da carteira).
        </div>
      )}

      {/* 5 — one positive + one attention point */}
      {!isExternal && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {(item.positives ?? []).slice(0, 2).map((positive) => (
          <div key={positive} style={{ fontSize: '0.75rem', color: colors.positive }}>
            + {positive}
          </div>
        ))}
        {(item.risks ?? []).slice(0, 1).map((risk) => (
          <div key={risk} style={{ fontSize: '0.75rem', color: colors.warning }}>
            ! {risk}
          </div>
        ))}
      </div>
      )}

      {/* footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <Link
          to={assetHubHref(item.assetId, portfolioId)}
          style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.accent, textDecoration: 'none' }}
        >
          Ver ativo →
        </Link>
        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }} title="Data da análise do Radar">
          Análise: {formatTimestamp(item.updatedAt)}
        </span>
      </div>
    </Card>
  );
};

export const RadarRoute: React.FC = () => {
  const { selectedPortfolioId } = usePortfolio();
  const { radar, isLoading, isError, refetch, refresh, isRefreshing } = useOpportunityRadar(
    selectedPortfolioId,
  );
  const { data: valuationRes } = usePortfolioValuation(selectedPortfolioId);
  const { data: watchlistRes } = useWatchlist();
  const toggleWatch = useToggleWatchlist();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters: RadarFilterState = useMemo(() => {
    const scope = searchParams.get('scope');
    const sort = searchParams.get('sort');
    return {
      query: searchParams.get('q') ?? '',
      scope: (SCOPES.some((option) => option.value === scope) ? scope : 'ALL') as RadarScope,
      sort: (SORTS.some((option) => option.value === sort) ? sort : 'SCORE') as RadarSort,
    };
  }, [searchParams]);

  const updateFilters = (patch: Partial<RadarFilterState>): void => {
    const next = { ...filters, ...patch };
    const params = new URLSearchParams(searchParams);
    const setOrDelete = (key: string, value: string, defaultValue: string): void => {
      if (value === defaultValue) params.delete(key);
      else params.set(key, value);
    };
    if (next.query.trim().length === 0) params.delete('q');
    else params.set('q', next.query);
    setOrDelete('scope', next.scope, 'ALL');
    setOrDelete('sort', next.sort, 'SCORE');
    setSearchParams(params, { replace: true });
  };

  const owned = useMemo(() => ownedAssetIds(valuationRes?.data), [valuationRes?.data]);
  const watched = useMemo(() => watchedAssetIds(watchlistRes?.data), [watchlistRes?.data]);
  const summary = summarizeRadar(radar);
  const allItems = useMemo(() => allRankedRadarItems(radar), [radar]);
  const items = useMemo(
    () => sortRadarItems(filterRadarItems(allItems, filters, owned, watched), filters.sort),
    [allItems, filters, owned, watched],
  );
  const outsideHighlights = useMemo(
    () =>
      allItems
        .filter(
          (item) =>
            !owned.has(item.assetId) &&
            (isRadarHighlight(item) || (item as { source?: string }).source === 'EXTERNAL'),
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, 3),
    [allItems, owned],
  );
  const outsideCount = useMemo(
    () => allItems.filter((item) => !owned.has(item.assetId)).length,
    [allItems, owned],
  );

  const handleRefresh = async (): Promise<void> => {
    try {
      await refresh();
    } catch {
      void refetch();
    }
  };

  return (
    <div data-testid="radar-page" style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.lg}px` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.375rem', fontWeight: 700, color: colors.textPrimary }}>
            Radar de oportunidades
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: colors.textSecondary }}>
            Ativos que merecem atenção agora — com os fatores que o motor usou. Análise, não recomendação.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void handleRefresh()} disabled={isRefreshing}>
          {isRefreshing ? 'Atualizando…' : 'Atualizar análise'}
        </Button>
      </div>

      <Card style={{ padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Analisados</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>
              {summary.analyzed}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>No ranking</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>
              {summary.ranked}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Destaques</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.positive }}>
              {summary.highlights}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Fora da carteira</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>
              {outsideCount}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Acompanhando</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>
              {watched.size}
            </div>
          </div>
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Última atualização</div>
            <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
              {formatTimestamp(summary.updatedAt)}
            </div>
          </div>
        </div>
      </Card>

      <MarketUniverseCard />

      {outsideHighlights.length > 0 && (
        <Card
          data-testid="radar-outside-highlights"
          style={{ borderColor: `${colors.accent}55`, backgroundColor: `${colors.accent}0d` }}
        >
          <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.textPrimary, marginBottom: '6px' }}>
            Destaques fora da sua carteira
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {outsideHighlights.map((item) => (
              <Link
                key={item.assetId}
                to={assetHubHref(item.assetId, selectedPortfolioId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px',
                  borderRadius: `${borderRadius.full}px`,
                  border: `1px solid ${colors.accent}55`,
                  color: colors.accent,
                  textDecoration: 'none',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                }}
              >
                {item.ticker}
                <span style={{ color: colors.textMuted, fontWeight: 500 }}>
                  {item.score.toFixed(0)}
                </span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="search"
          value={filters.query}
          onChange={(event) => updateFilters({ query: event.target.value })}
          onFocus={focusControl}
          onBlur={blurControl}
          placeholder="Buscar por ticker ou nome"
          aria-label="Buscar ativo no Radar"
          list="radar-tickers"
          style={{ ...controlStyle, minWidth: '240px' }}
        />
        <datalist id="radar-tickers">
          {allItems.slice(0, 50).map((item) => (
            <option key={item.assetId} value={item.ticker}>
              {item.name}
            </option>
          ))}
        </datalist>
        <select
          value={filters.scope}
          onChange={(event) => updateFilters({ scope: event.target.value as RadarScope })}
          onFocus={focusControl}
          onBlur={blurControl}
          aria-label="Filtrar Radar"
          style={controlStyle}
        >
          {SCOPES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          value={filters.sort}
          onChange={(event) => updateFilters({ sort: event.target.value as RadarSort })}
          onFocus={focusControl}
          onBlur={blurControl}
          aria-label="Ordenar Radar"
          style={controlStyle}
        >
          {SORTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>{items.length} ativo(s)</span>
      </div>

      {isLoading ? (
        <Card>
          <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>Carregando análise do Radar…</div>
        </Card>
      ) : isError ? (
        <Card>
          <div style={{ fontSize: '0.875rem', color: colors.negative, marginBottom: '8px' }}>
            Não foi possível carregar a análise do Radar.
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Tentar novamente
          </Button>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          title="Nenhum ativo encontrado"
          description={
            summary.hasData
              ? 'Nenhum ativo corresponde aos filtros atuais.'
              : 'O Radar ainda não possui ativos analisados para esta carteira.'
          }
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
            gap: `${spacing.base}px`,
          }}
        >
          {items.map((item) => (
            <RadarCard
              key={item.assetId}
              item={item}
              portfolioId={selectedPortfolioId}
              inPortfolio={owned.has(item.assetId)}
              watched={watched.has(item.assetId)}
              onToggleWatch={() =>
                toggleWatch.mutate({ assetId: item.assetId, watched: watched.has(item.assetId) })
              }
            />
          ))}
        </div>
      )}

      {radar?.disclaimer && (
        <p style={{ margin: 0, fontSize: '0.6875rem', color: colors.textMuted }}>{radar.disclaimer}</p>
      )}
    </div>
  );
};
