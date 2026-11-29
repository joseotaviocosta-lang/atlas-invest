import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { colors, borderRadius } from '@atlas/ui';
import { Badge, Button, Card } from '../../../components/ui';
import { useMarketCatalogSummary, useRefreshMarketUniverse } from '../hooks';
import type { IngestionResultDto } from '../api';

/**
 * APP-24C — market universe status (catalog coverage + bounded ingestion).
 *
 * This is catalog metadata only: refreshing the universe never creates a
 * position, transaction or any financial fact.
 */

const FAILURE_LABELS: Record<string, string> = {
  SYMBOL_NOT_RETURNED: 'símbolo não retornado',
  QUOTE_MISSING: 'sem cotação',
  PROVIDER_UNAUTHORIZED: 'não autorizado',
  PROVIDER_RATE_LIMITED: 'limite do provedor',
  PROVIDER_UNAVAILABLE: 'provedor indisponível',
  PROVIDER_TIMEOUT: 'tempo esgotado',
  PERSISTENCE_ERROR: 'falha ao salvar',
  INVALID_PROVIDER_PAYLOAD: 'resposta inválida do provedor',
  BUDGET_EXHAUSTED: 'orçamento de chamadas',
  UNKNOWN_ERROR: 'erro desconhecido',
};

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export const MarketUniverseCard: React.FC = () => {
  const { data, isLoading, isError, refetch } = useMarketCatalogSummary();
  const refresh = useRefreshMarketUniverse();
  const [result, setResult] = useState<IngestionResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authIssue, setAuthIssue] = useState(false);

  const summary = data?.data ?? null;

  const handleRefresh = async (): Promise<void> => {
    setError(null);
    setAuthIssue(false);
    try {
      const response = await refresh.mutateAsync({ limit: 20 });
      setResult(response.data);
      void refetch();
    } catch (refreshError) {
      const shape = (refreshError ?? {}) as { code?: unknown; statusCode?: unknown };
      const code = typeof shape.code === 'string' ? shape.code : null;
      if (
        code === 'MARKET_INGESTION.TOKEN_NOT_CONFIGURED' ||
        code === 'MARKET_INGESTION.PROVIDER_UNAUTHORIZED'
      ) {
        setAuthIssue(true);
        setError('A chave da BRAPI não está configurada ou não foi aceita.');
        return;
      }
      if (code === 'MARKET_INGESTION.PROVIDER_RATE_LIMITED') {
        setError('O provedor de mercado limitou as requisições. Aguarde e tente novamente.');
        return;
      }
      if (
        code === 'MARKET_INGESTION.PROVIDER_UNAVAILABLE' ||
        code === 'MARKET_INGESTION.PROVIDER_TIMEOUT'
      ) {
        setError('O provedor de mercado está indisponível no momento.');
        return;
      }
      setError(
        refreshError instanceof Error
          ? refreshError.message
          : 'Não foi possível atualizar o universo de mercado.',
      );
    }
  };

  return (
    <Card data-testid="market-universe-card" style={{ padding: '1rem 1.25rem' }}>
      <div
        style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}
      >
        <div>
          <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.textPrimary }}>
            Cobertura do mercado
          </div>
          <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
            Ativos externos que o Atlas conhece (sem criar posição). Fonte: BRAPI.
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleRefresh()}
          disabled={refresh.isPending}
          title="Busca até 5 novos instrumentos externos por execução (1 chamada de lista + cotações), sem criar posições."
          data-testid="market-universe-refresh"
        >
          {refresh.isPending
            ? 'Atualizando cobertura…'
            : 'Atualizar cobertura do mercado (até 5 novos)'}
        </Button>
      </div>

      {isLoading ? (
        <div style={{ marginTop: '10px', fontSize: '0.8125rem', color: colors.textMuted }}>
          Carregando catálogo…
        </div>
      ) : isError ? (
        <div style={{ marginTop: '10px', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '0.8125rem', color: colors.negative }}>
            Não foi possível carregar o universo de mercado.
          </span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : summary ? (
        <div
          style={{
            display: 'flex',
            gap: '20px',
            flexWrap: 'wrap',
            marginTop: '10px',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Catalogados</div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.textPrimary }}>
              {summary.cataloged}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Com cotação</div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.textPrimary }}>
              {summary.withQuote}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Elegíveis p/ Radar</div>
            <div
              style={{
                fontSize: '1.125rem',
                fontWeight: 700,
                color: summary.eligibleForRadar > 0 ? colors.positive : colors.textSecondary,
              }}
              data-testid="market-universe-eligible"
            >
              {summary.eligibleForRadar}
            </div>
          </div>
          <div data-testid="market-universe-sectors-with-peers">
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
              Setores com 2+ ativos
            </div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.textPrimary }}>
              {summary.sectorsWithPeers ?? 0}
              <span style={{ fontSize: '0.75rem', fontWeight: 500, color: colors.textMuted }}>
                {' '}
                de {summary.sectorsTotal ?? 0}
              </span>
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Pendentes</div>
            <div style={{ fontSize: '1.125rem', fontWeight: 700, color: colors.textSecondary }}>
              {summary.pending ?? 0}
            </div>
            <div style={{ fontSize: '0.625rem', color: colors.textMuted }}>
              {summary.neverAttempted ?? 0} nunca tentados
            </div>
          </div>
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
            <div style={{ fontSize: '0.6875rem', color: colors.textMuted }}>Última ingestão</div>
            <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
              {summary.lastRun
                ? `${formatTimestamp(summary.lastRun.completedAt)} · ${summary.lastRun.mode}`
                : 'Nenhuma execução'}
            </div>
          </div>
          <div style={{ flexBasis: '100%', fontSize: '0.6875rem', color: colors.textMuted }}>
            Metadados de setor preenchidos em <strong>{summary.sectorCoveragePercent}%</strong> dos
            instrumentos — completude de metadados não significa cobertura de pares.
          </div>
        </div>
      ) : null}

      {result && (
        <div
          data-testid="market-universe-result"
          style={{
            marginTop: '10px',
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            alignItems: 'center',
            padding: '8px 10px',
            borderRadius: `${borderRadius.md}px`,
            backgroundColor: colors.surfaceElevated,
            border: `1px solid ${colors.border}`,
          }}
        >
          <Badge variant="positive">+{result.newCataloged} catalogados</Badge>
          <Badge variant="neutral">+{result.newQuoted} com cotação</Badge>
          <Badge variant="positive">+{result.newEligible} elegíveis</Badge>
          {result.sectorCoverageImproved > 0 && (
            <Badge variant="positive">
              {result.sectorCoverageImproved} setor(es) ganharam pares
            </Badge>
          )}
          {result.updatedAssets > 0 && (
            <Badge variant="neutral">{result.updatedAssets} atualizados</Badge>
          )}
          {result.failed > 0 && <Badge variant="negative">{result.failed} falhas</Badge>}
          {Object.entries(result.failureReasons ?? {})
            .filter(([, count]) => count > 0)
            .map(([reason, count]) => (
              <span
                key={reason}
                title={reason}
                style={{ fontSize: '0.6875rem', color: colors.warning }}
              >
                {count}× {FAILURE_LABELS[reason] ?? reason}
              </span>
            ))}
          {result.skippedFresh > 0 && (
            <Badge variant="neutral">{result.skippedFresh} já atualizados</Badge>
          )}
          {result.skippedTerminal > 0 && (
            <Badge variant="neutral">{result.skippedTerminal} definitivos</Badge>
          )}
          {result.skippedCooldown > 0 && (
            <Badge variant="neutral">{result.skippedCooldown} em espera</Badge>
          )}
          {result.budgetSkipped > 0 && (
            <Badge variant="neutral">{result.budgetSkipped} aguardando orçamento</Badge>
          )}
          {result.retryableFailures > 0 && (
            <Badge variant="warning">{result.retryableFailures} retryable</Badge>
          )}
          <span style={{ fontSize: '0.6875rem', color: colors.textMuted }}>
            {result.callsUsed}/{result.callsUsed + result.callsRemaining} chamadas ·{' '}
            {(result.durationMs / 1000).toFixed(1)}s
            {result.providerMode === 'SINGLE' ? ' · modo individual' : ' · lote'}
            {result.capability === 'SINGLE_ONLY' ? ' · plano sem lote' : ''}
          </span>
        </div>
      )}

      {result?.providerError === 'PROVIDER_UNAUTHORIZED' && (
        <div style={{ marginTop: '8px', display: 'flex', gap: '10px', alignItems: 'center' }}>
          <span style={{ fontSize: '0.75rem', color: colors.negative }}>
            O provedor recusou a chave configurada.
          </span>
          <Link
            to="/settings"
            style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.accent }}
          >
            Configurar BRAPI
          </Link>
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            marginTop: '8px',
            display: 'flex',
            gap: '10px',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: '0.75rem', color: colors.negative }}>{error}</span>
          {authIssue && (
            <Link
              to="/settings"
              data-testid="market-universe-configure-link"
              style={{ fontSize: '0.75rem', fontWeight: 600, color: colors.accent }}
            >
              Configurar BRAPI
            </Link>
          )}
        </div>
      )}
    </Card>
  );
};
