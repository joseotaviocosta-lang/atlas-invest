import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { colors, borderRadius, spacing, formatCurrency, formatPercentage } from '@atlas/ui';
import { Badge, Button, Card, EmptyState } from '../components/ui';
import { usePortfolio } from '../providers/PortfolioProvider';
import { usePortfolioValuation } from '../features/portfolio/hooks';
import { useOpportunityRadar } from '../features/portfolio/useOpportunityRadar';
import {
  useMarketInstruments,
  useToggleWatchlist,
  useWatchlist,
  watchedAssetIds,
} from '../features/assets/hooks';
import { MarketUniverseCard } from '../features/assets/components/MarketUniverseCard';
import { SavedViewsControl } from '../features/assets/components/SavedViewsControl';
import type { LatestRadarChangeDto, OpportunityRadarItemDto } from '../features/portfolio/types';
import {
  allRankedRadarItems,
  assetHubHref,
  explainRadarItem,
  isRadarHighlight,
  ownedAssetIds,
  radarConfidenceLabel,
  summarizeRadar,
} from '../features/assets/view-model';
import {
  getActivePresetIds,
  allScreenerItems,
  applyScreenerPreset,
  buildSectorByAssetId,
  buildSectorEligibleCounts,
  canonicalScreenerState,
  filterScreenerItems,
  isScreenerActive,
  parseScreenerState,
  SCREENER_PRESETS,
  SCREENER_SCOPES,
  SCREENER_SORTS,
  screenerItemSector,
  screenerStateToParams,
  sortScreenerItems,
  type ScreenerConfidence,
  type ScreenerContext,
  type ScreenerFreshness,
  type ScreenerPeers,
  type ScreenerRecentChange,
  type ScreenerSort,
  type ScreenerState,
} from '../features/assets/screener-model';

/**
 * APP-24A-R1 / APP-24B-R3 — Radar landing page and advanced screeners.
 *
 * Filters are pure projections over the Radar read model. Opening or changing
 * them performs zero provider calls and zero financial writes. The global
 * market ranking uses marketScore only; portfolioFit and the composed owned
 * score remain separate context.
 */

function formatTimestamp(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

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

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  fontSize: '0.6875rem',
  color: colors.textMuted,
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

function latestChangeLabel(change: LatestRadarChangeDto | null | undefined): string | null {
  if (!change) return null;
  if (change.hasComparableHistory && change.deltaPoints != null) {
    return `${change.deltaPoints >= 0 ? '+' : ''}${change.deltaPoints.toFixed(1)} pts`;
  }
  if (change.reason === 'MODEL_VERSION_MISMATCH') return 'Histórico incompatível';
  return 'Histórico insuficiente';
}

const RadarCard: React.FC<{
  item: OpportunityRadarItemDto;
  portfolioId: string | null;
  inPortfolio: boolean;
  watched: boolean;
  sector: string | null;
  hasPeers: boolean;
  latestChange: LatestRadarChangeDto | null;
  onToggleWatch: () => void;
}> = ({
  item,
  portfolioId,
  inPortfolio,
  watched,
  sector,
  hasPeers,
  latestChange,
  onToggleWatch,
}) => {
  const isExternal = (item as { source?: string }).source === 'EXTERNAL';
  const components = explainRadarItem(item)
    .filter((component) => !(isExternal && component.label === 'Aderência à carteira'))
    .slice(0, 2);
  const marketScore = typeof item.marketScore === 'number' ? item.marketScore : null;
  const changeLabel = latestChangeLabel(latestChange);
  const delta =
    latestChange?.hasComparableHistory && latestChange.deltaPoints != null
      ? latestChange.deltaPoints
      : null;
  return (
    <Card
      data-testid={`radar-card-${item.ticker}`}
      style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '1rem 1.125rem' }}
    >
      {/* 1 — identity */}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <Link
          to={assetHubHref(item.assetId, portfolioId)}
          style={{
            fontSize: '1.0625rem',
            fontWeight: 700,
            color: colors.accent,
            textDecoration: 'none',
          }}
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
          aria-label={
            watched
              ? `Remover ${item.ticker} da lista de acompanhamento`
              : `Acompanhar ${item.ticker}`
          }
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
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: '12px',
          alignItems: 'flex-end',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, gap: '2px' }}>
          <div style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>{item.name}</div>
          {sector && (
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
              {sector}
              {hasPeers ? ' · com pares setoriais' : ''}
            </div>
          )}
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

      {/* 3 — comparable market score + separate portfolio context */}
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.textPrimary }}>
          Score de mercado {marketScore == null ? '—' : marketScore.toFixed(1)}
        </span>
        {!isExternal && (
          <span
            title="Score composto da carteira; não é usado na ordenação global de mercado."
            style={{ fontSize: '0.6875rem', color: colors.textMuted }}
          >
            Carteira {item.score.toFixed(1)}
          </span>
        )}
        <Badge variant={confidenceVariant(item.confidence)}>
          {radarConfidenceLabel(item.confidence)}
        </Badge>
        {item.dataFreshness !== 'FRESH' && (
          <span
            title="A cotação usada nesta análise está defasada. A análise em si tem data própria no rodapé."
            style={{ fontSize: '0.6875rem', color: colors.textMuted }}
          >
            · Cotação defasada
          </span>
        )}
        {changeLabel ? (
          <span
            data-testid={`radar-change-${item.ticker}`}
            title="Variação do score de mercado desde a análise anterior."
            style={{
              fontSize: '0.6875rem',
              fontWeight: 600,
              color:
                delta == null ? colors.textMuted : delta >= 0 ? colors.positive : colors.negative,
            }}
          >
            {changeLabel}
          </span>
        ) : (
          <span
            data-testid={`radar-change-${item.ticker}`}
            title="Menos de dois snapshots comparáveis para este ativo."
            style={{ fontSize: '0.6875rem', color: colors.textMuted }}
          >
            Histórico insuficiente
          </span>
        )}
      </div>

      {/* 4 — why (compact, at most two real factors) */}
      <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
        <span style={{ color: colors.textMuted }}>Por que apareceu: </span>
        {components.length > 0
          ? components
              .map((component) => `${component.label} ${component.value.toFixed(0)}`)
              .join(' · ')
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
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <Link
          to={assetHubHref(item.assetId, portfolioId)}
          style={{
            fontSize: '0.8125rem',
            fontWeight: 600,
            color: colors.accent,
            textDecoration: 'none',
          }}
        >
          Ver ativo →
        </Link>
        <span
          style={{ fontSize: '0.6875rem', color: colors.textMuted }}
          title="Data da análise do Radar"
        >
          Análise: {formatTimestamp(item.updatedAt)}
        </span>
      </div>
    </Card>
  );
};

export const RadarRoute: React.FC = () => {
  const { selectedPortfolioId } = usePortfolio();
  const { radar, isLoading, isError, refetch, refresh, isRefreshing } =
    useOpportunityRadar(selectedPortfolioId);
  const { data: valuationRes } = usePortfolioValuation(selectedPortfolioId);
  const { data: watchlistRes } = useWatchlist();
  const catalogRes = useMarketInstruments();
  const toggleWatch = useToggleWatchlist();
  const [searchParams, setSearchParams] = useSearchParams();

  const screener = useMemo(() => parseScreenerState(searchParams), [searchParams]);
  const owned = useMemo(() => ownedAssetIds(valuationRes?.data), [valuationRes?.data]);
  const watched = useMemo(() => watchedAssetIds(watchlistRes?.data), [watchlistRes?.data]);
  const catalogRows = catalogRes?.data?.data ?? [];
  const sectorEligibleCounts = useMemo(() => buildSectorEligibleCounts(catalogRows), [catalogRows]);
  const sectorByAssetId = useMemo(() => buildSectorByAssetId(catalogRows), [catalogRows]);
  const universe = useMemo(() => allScreenerItems(radar), [radar]);
  const context: ScreenerContext = useMemo(
    () => ({
      ownedAssetIds: owned,
      watchedAssetIds: watched,
      sectorByAssetId,
      sectorEligibleCounts,
      latestChanges: radar?.latestChanges,
    }),
    [owned, watched, sectorByAssetId, sectorEligibleCounts, radar?.latestChanges],
  );

  const allItems = useMemo(() => allRankedRadarItems(radar), [radar]);
  const screenerActive = isScreenerActive(screener);
  const sourceItems = screenerActive ? universe : allItems;
  const items = useMemo(
    () =>
      sortScreenerItems(
        filterScreenerItems(sourceItems, screener, context),
        screener.sort,
        context,
      ),
    [sourceItems, screener, context],
  );
  const summary = summarizeRadar(radar);
  const activePresets = useMemo(() => new Set(getActivePresetIds(screener)), [screener]);
  const sectorOptions = useMemo(() => {
    const sectors = new Set<string>();
    for (const row of catalogRows) {
      if (row.sector?.trim()) sectors.add(row.sector.trim());
    }
    for (const item of universe) {
      const sector = screenerItemSector(item, context);
      if (sector) sectors.add(sector);
    }
    return [...sectors].sort((a, b) => a.localeCompare(b));
  }, [catalogRows, universe, context]);

  const outsideHighlights = useMemo(
    () =>
      universe
        .filter(
          (item) =>
            !owned.has(item.assetId) &&
            (isRadarHighlight(item) || (item as { source?: string }).source === 'EXTERNAL'),
        )
        .sort((a, b) => (b.marketScore ?? -Infinity) - (a.marketScore ?? -Infinity))
        .slice(0, 3),
    [universe, owned],
  );
  const outsideCount = useMemo(
    () => universe.filter((item) => !owned.has(item.assetId)).length,
    [universe, owned],
  );

  const updateFilters = (patch: Partial<ScreenerState>): void => {
    const next = { ...screener, ...patch };
    setSearchParams(screenerStateToParams(next, searchParams), { replace: true });
  };

  const applyPreset = (presetId: (typeof SCREENER_PRESETS)[number]['id']): void => {
    setSearchParams(screenerStateToParams(applyScreenerPreset(presetId)), { replace: true });
  };

  const applySavedView = (next: ScreenerState): void => {
    // The saved view is a shortcut, never a parallel state source. Applying it
    // writes exactly the canonical URL equivalent to its criteria.
    setSearchParams(screenerStateToParams(canonicalScreenerState(next)), { replace: true });
  };

  const resetFilters = (): void => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const handleRefresh = async (): Promise<void> => {
    try {
      await refresh();
    } catch {
      void refetch();
    }
  };

  return (
    <div
      data-testid="radar-page"
      style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.lg}px` }}
    >
      <div
        style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}
      >
        <div>
          <h2
            style={{ margin: 0, fontSize: '1.375rem', fontWeight: 700, color: colors.textPrimary }}
          >
            Radar de oportunidades
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: colors.textSecondary }}>
            Ativos que merecem atenção agora — com os fatores que o motor usou. Análise, não
            recomendação.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleRefresh()}
          disabled={isRefreshing}
        >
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
          <div
            style={{
              fontSize: '0.8125rem',
              fontWeight: 700,
              color: colors.textPrimary,
              marginBottom: '6px',
            }}
          >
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
                  {(item.marketScore ?? 0).toFixed(0)}
                </span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div
        style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
        data-testid="radar-screeners"
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          {SCREENER_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              variant={activePresets.has(preset.id) ? 'primary' : 'outline'}
              size="sm"
              onClick={() => applyPreset(preset.id)}
              data-testid={`radar-preset-${preset.id.toLowerCase()}`}
            >
              {preset.label}
            </Button>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={resetFilters}
            data-testid="radar-reset-filters"
          >
            Limpar filtros
          </Button>
        </div>

        <SavedViewsControl state={screener} onApply={applySavedView} />

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="search"
            value={screener.query}
            onChange={(event) => updateFilters({ query: event.target.value })}
            onFocus={focusControl}
            onBlur={blurControl}
            placeholder="Buscar por ticker ou nome"
            aria-label="Buscar ativo no Radar"
            list="radar-tickers"
            style={{ ...controlStyle, minWidth: '240px' }}
          />
          <datalist id="radar-tickers">
            {universe.slice(0, 50).map((item) => (
              <option key={item.assetId} value={item.ticker}>
                {item.name}
              </option>
            ))}
          </datalist>
          <select
            value={screener.scope}
            onChange={(event) =>
              updateFilters({ scope: event.target.value as ScreenerState['scope'] })
            }
            onFocus={focusControl}
            onBlur={blurControl}
            aria-label="Filtrar Radar"
            style={controlStyle}
          >
            {SCREENER_SCOPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={screener.sort}
            onChange={(event) => updateFilters({ sort: event.target.value as ScreenerSort })}
            onFocus={focusControl}
            onBlur={blurControl}
            aria-label="Ordenar Radar"
            style={controlStyle}
          >
            {SCREENER_SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span
            style={{ fontSize: '0.75rem', color: colors.textMuted }}
            data-testid="radar-result-count"
          >
            {items.length} resultado(s) de {universe.length} no universo coberto
          </span>
        </div>

        <details data-testid="radar-advanced-filters" style={{ fontSize: '0.8125rem' }}>
          <summary style={{ cursor: 'pointer', color: colors.textSecondary }}>
            Filtros avançados
          </summary>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '10px',
              marginTop: '10px',
              padding: '12px',
              border: `1px solid ${colors.border}`,
              borderRadius: `${borderRadius.md}px`,
              backgroundColor: colors.surfaceElevated,
            }}
          >
            <label style={labelStyle}>
              Setor
              <select
                value={screener.sector}
                onChange={(event) => updateFilters({ sector: event.target.value })}
                onFocus={focusControl}
                onBlur={blurControl}
                aria-label="Filtrar por setor"
                style={controlStyle}
                data-testid="radar-sector-filter"
              >
                <option value="">Todos os setores</option>
                {sectorOptions.map((sector) => (
                  <option key={sector} value={sector}>
                    {sector}
                  </option>
                ))}
              </select>
            </label>
            <label style={labelStyle}>
              Confiança
              <select
                value={screener.confidence}
                onChange={(event) =>
                  updateFilters({ confidence: event.target.value as ScreenerConfidence })
                }
                onFocus={focusControl}
                onBlur={blurControl}
                aria-label="Filtrar por confiança"
                style={controlStyle}
              >
                <option value="ALL">Todas</option>
                <option value="HIGH">Alta</option>
                <option value="MEDIUM">Média</option>
                <option value="LOW">Baixa</option>
                <option value="INSUFFICIENT_DATA">Dados insuficientes</option>
              </select>
            </label>
            <label style={labelStyle}>
              Score de mercado mínimo
              <select
                value={screener.minMarketScore ?? ''}
                onChange={(event) =>
                  updateFilters({
                    minMarketScore: event.target.value === '' ? null : Number(event.target.value),
                  })
                }
                onFocus={focusControl}
                onBlur={blurControl}
                aria-label="Score de mercado mínimo"
                style={controlStyle}
              >
                <option value="">Sem mínimo</option>
                <option value="50">≥ 50</option>
                <option value="70">≥ 70</option>
                <option value="80">≥ 80</option>
              </select>
            </label>
            <label style={labelStyle}>
              Cotação
              <select
                value={screener.freshness}
                onChange={(event) =>
                  updateFilters({ freshness: event.target.value as ScreenerFreshness })
                }
                onFocus={focusControl}
                onBlur={blurControl}
                aria-label="Filtrar por atualidade da cotação"
                style={controlStyle}
              >
                <option value="ALL">Todas</option>
                <option value="FRESH">Atual</option>
                <option value="STALE">Defasada</option>
                <option value="UNKNOWN">Desconhecida</option>
              </select>
            </label>
            <label style={labelStyle}>
              Mudança recente
              <select
                value={screener.recentChange}
                onChange={(event) =>
                  updateFilters({ recentChange: event.target.value as ScreenerRecentChange })
                }
                onFocus={focusControl}
                onBlur={blurControl}
                aria-label="Filtrar por mudança recente de score"
                style={controlStyle}
                data-testid="radar-recent-change-filter"
              >
                <option value="ALL">Todas</option>
                <option value="WITH_HISTORY">Com histórico comparável</option>
                <option value="UP">Subiu no score</option>
                <option value="DOWN">Caiu no score</option>
                <option value="INSUFFICIENT">Histórico insuficiente</option>
              </select>
            </label>
            <label style={labelStyle}>
              Pares setoriais
              <select
                value={screener.hasPeers}
                onChange={(event) =>
                  updateFilters({ hasPeers: event.target.value as ScreenerPeers })
                }
                onFocus={focusControl}
                onBlur={blurControl}
                aria-label="Filtrar por pares setoriais"
                style={controlStyle}
              >
                <option value="ALL">Todos</option>
                <option value="WITH">Com pares</option>
                <option value="WITHOUT">Sem pares</option>
              </select>
            </label>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.75rem',
                color: colors.textSecondary,
              }}
            >
              <input
                type="checkbox"
                checked={screener.highlightOnly}
                onChange={(event) => updateFilters({ highlightOnly: event.target.checked })}
              />
              Somente destaques
            </label>
          </div>
        </details>

        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
          Resultados baseados no universo atualmente coberto pelo Atlas. Filtros não fazem chamadas
          ao provedor e não alteram a carteira.
        </span>
      </div>

      {isLoading ? (
        <Card>
          <div style={{ fontSize: '0.875rem', color: colors.textSecondary }}>
            Carregando análise do Radar…
          </div>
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
              ? 'Nenhum ativo atende a estes filtros com os dados atuais.'
              : 'O Radar ainda não possui ativos analisados para esta carteira.'
          }
          actionLabel={screenerActive ? 'Limpar filtros' : undefined}
          onAction={screenerActive ? resetFilters : undefined}
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
            gap: `${spacing.base}px`,
          }}
        >
          {items.map((item) => {
            const sector = screenerItemSector(item, context);
            const peers = sector ? (sectorEligibleCounts.get(sector) ?? 0) >= 2 : false;
            return (
              <RadarCard
                key={item.assetId}
                item={item}
                portfolioId={selectedPortfolioId}
                inPortfolio={owned.has(item.assetId)}
                watched={watched.has(item.assetId)}
                sector={sector}
                hasPeers={peers}
                latestChange={radar?.latestChanges?.[item.assetId] ?? null}
                onToggleWatch={() =>
                  toggleWatch.mutate({ assetId: item.assetId, watched: watched.has(item.assetId) })
                }
              />
            );
          })}
        </div>
      )}

      {radar?.disclaimer && (
        <p style={{ margin: 0, fontSize: '0.6875rem', color: colors.textMuted }}>
          {radar.disclaimer}
        </p>
      )}
    </div>
  );
};
