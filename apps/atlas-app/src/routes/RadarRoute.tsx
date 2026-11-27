import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { colors, borderRadius, spacing, formatCurrency, formatPercentage } from '@atlas/ui';
import { Badge, Button, Card, EmptyState } from '../components/ui';
import { usePortfolio } from '../providers/PortfolioProvider';
import { usePortfolioValuation } from '../features/portfolio/hooks';
import { useOpportunityRadar } from '../features/portfolio/useOpportunityRadar';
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
} from '../features/assets/view-model';

/**
 * APP-24A — Radar landing page.
 *
 * Answers "which assets deserve attention now, and why?" using only the
 * canonical opportunity engine output. No buy/sell language, no new metrics.
 */

function formatTimestamp(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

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
}> = ({ item, portfolioId, inPortfolio }) => {
  const components = explainRadarItem(item).slice(0, 4);
  return (
    <Card
      data-testid={`radar-card-${item.ticker}`}
      style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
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
            <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>{item.assetType}</span>
            {inPortfolio && <Badge variant="info">Na carteira</Badge>}
            {isRadarHighlight(item) && <Badge variant="positive">Destaque</Badge>}
          </div>
          <div style={{ fontSize: '0.8125rem', color: colors.textSecondary, marginTop: '2px' }}>
            {item.name}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
            {formatCurrency(item.currentPrice, 'BRL')}
          </div>
          <div
            style={{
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
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
        <Badge variant="neutral">Score {item.score.toFixed(1)}</Badge>
        <Badge variant={confidenceVariant(item.confidence)}>{radarConfidenceLabel(item.confidence)}</Badge>
        {item.dataFreshness !== 'FRESH' && (
          <Badge variant="warning">
            {item.dataFreshness === 'STALE' ? 'Dados desatualizados' : 'Qualidade de dados limitada'}
          </Badge>
        )}
        {inPortfolio && (
          <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>
            {item.portfolioQuantity} cotas
          </span>
        )}
      </div>

      {components.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {components.map((component) => (
            <span
              key={component.label}
              style={{
                fontSize: '0.6875rem',
                color: colors.textSecondary,
                border: `1px solid ${colors.border}`,
                borderRadius: `${borderRadius.sm}px`,
                padding: '2px 6px',
              }}
            >
              {component.label}: {component.value.toFixed(0)}
            </span>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
        <div>
          <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: colors.positive, marginBottom: '4px' }}>
            Fatores favoráveis
          </div>
          {(item.positives ?? []).slice(0, 3).map((positive) => (
            <div key={positive} style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
              • {positive}
            </div>
          ))}
          {(item.positives ?? []).length === 0 && (
            <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>—</div>
          )}
        </div>
        <div>
          <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: colors.warning, marginBottom: '4px' }}>
            Pontos de atenção
          </div>
          {(item.risks ?? []).slice(0, 3).map((risk) => (
            <div key={risk} style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
              • {risk}
            </div>
          ))}
          {(item.risks ?? []).length === 0 && (
            <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>—</div>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <Link
          to={assetHubHref(item.assetId, portfolioId)}
          style={{ fontSize: '0.8125rem', fontWeight: 600, color: colors.accent, textDecoration: 'none' }}
        >
          Ver ativo →
        </Link>
        <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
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
  const [filters, setFilters] = useState<RadarFilterState>({
    query: '',
    scope: 'ALL',
    sort: 'SCORE',
  });

  const owned = useMemo(() => ownedAssetIds(valuationRes?.data), [valuationRes?.data]);
  const summary = summarizeRadar(radar);
  const items = useMemo(
    () => sortRadarItems(filterRadarItems(allRankedRadarItems(radar), filters, owned), filters.sort),
    [radar, filters, owned],
  );

  const handleRefresh = async (): Promise<void> => {
    try {
      await refresh();
    } catch {
      // The query state already surfaces the failure; no unhandled rejection.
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
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Cobertura</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: colors.textPrimary }}>
              {summary.coveragePercent == null ? '—' : `${summary.coveragePercent.toFixed(0)}%`}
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

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="search"
          value={filters.query}
          onChange={(event) => setFilters((current) => ({ ...current, query: event.target.value }))}
          placeholder="Buscar por ticker ou nome"
          aria-label="Buscar ativo no Radar"
          style={{
            minHeight: '38px',
            minWidth: '240px',
            padding: '0 10px',
            borderRadius: `${borderRadius.md}px`,
            border: `1px solid ${colors.border}`,
            backgroundColor: colors.surface,
            color: colors.textPrimary,
          }}
        />
        <select
          value={filters.scope}
          onChange={(event) =>
            setFilters((current) => ({ ...current, scope: event.target.value as RadarFilterState['scope'] }))
          }
          aria-label="Filtrar Radar"
          style={{ minHeight: '38px', padding: '0 8px' }}
        >
          <option value="ALL">Todos</option>
          <option value="OWNED">Minha carteira</option>
          <option value="UNOWNED">Fora da carteira</option>
          <option value="HIGHLIGHTS">Destaques</option>
        </select>
        <select
          value={filters.sort}
          onChange={(event) =>
            setFilters((current) => ({ ...current, sort: event.target.value as RadarFilterState['sort'] }))
          }
          aria-label="Ordenar Radar"
          style={{ minHeight: '38px', padding: '0 8px' }}
        >
          <option value="SCORE">Maior score</option>
          <option value="TICKER">Ticker (A–Z)</option>
          <option value="CHANGE">Maior variação</option>
        </select>
        <span style={{ fontSize: '0.75rem', color: colors.textMuted }}>
          {items.length} ativo(s) exibido(s)
        </span>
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
            gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))',
            gap: `${spacing.base}px`,
          }}
        >
          {items.map((item) => (
            <RadarCard
              key={item.assetId}
              item={item}
              portfolioId={selectedPortfolioId}
              inPortfolio={owned.has(item.assetId)}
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
