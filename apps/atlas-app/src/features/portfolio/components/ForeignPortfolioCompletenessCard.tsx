import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  Badge,
  Button,
} from '../../../components/ui';
import {
  colors,
  spacing,
  borderRadius,
  deriveForeignPortfolioCompleteness,
  deriveForeignQuoteCoverage,
  DOCUMENT_EXHAUSTION_TOOLTIP,
  formatCurrency,
  formatPercentage,
} from '@atlas/ui';
import { useForeignReconciliation } from '../../imports/hooks';
import type { PortfolioValuationData } from '../types';

export interface ForeignPortfolioCompletenessCardProps {
  portfolioId?: string | null;
  valuation?: PortfolioValuationData | null;
  style?: React.CSSProperties;
}

export const ForeignPortfolioCompletenessCard: React.FC<ForeignPortfolioCompletenessCardProps> = ({
  portfolioId,
  valuation,
  style,
}) => {
  const navigate = useNavigate();
  const { data: recData, isLoading } = useForeignReconciliation(portfolioId ?? '');
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(false);

  // Derive completeness view-model purely from canonical reconciliation data
  const completeness = React.useMemo(() => {
    return deriveForeignPortfolioCompleteness(recData);
  }, [recData]);

  // Derive quote coverage purely from valuation data (separate contract from reconciliation)
  const quoteCoverage = React.useMemo(() => {
    return deriveForeignQuoteCoverage(valuation?.positions, valuation?.totalsByCurrency, 'USD');
  }, [valuation]);

  // If loading or no statement baseline and no foreign positions, omit to prevent layout clutter
  if (!portfolioId || isLoading) {
    return null;
  }

  if (completeness.totalForeignPositions === 0 && completeness.portfolioCompletenessStatus === 'NO_DOCUMENTARY_BASELINE') {
    return null;
  }

  const handleDrilldown = () => {
    navigate('/import?tab=reviews', { state: { tab: 'reviews' } });
  };

  const incompleteItems = completeness.positions.filter(
    (p) => p.documentaryStatus !== 'RECONCILED',
  );
  const reconciledItems = completeness.positions.filter(
    (p) => p.documentaryStatus === 'RECONCILED',
  );

  return (
    <Card style={{ marginBottom: `${spacing.lg}px`, ...style }}>
      <div
        data-testid="foreign-portfolio-completeness-card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: `${spacing.md}px`,
        }}
      >
        {/* Header: Title, Account Label, Status Badge */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: `${spacing.sm}px`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
            <span style={{ fontSize: '1.25rem' }}>🌐</span>
            <div>
              <h2
                style={{
                  fontSize: '1rem',
                  fontWeight: 700,
                  color: colors.textPrimary,
                  margin: 0,
                }}
              >
                Completude da Carteira Internacional
              </h2>
              <span
                style={{
                  fontSize: '0.75rem',
                  color: colors.textSecondary,
                }}
              >
                {completeness.account.label}
                {completeness.lastStatementDate && ` · Extrato ref. ${completeness.lastStatementDate}`}
              </span>
            </div>
          </div>

          <Badge variant={completeness.statusBadgeVariant} data-testid="completeness-status-badge">
            {completeness.statusLabel}
          </Badge>
        </div>

        {/* Progress & Summary Banner */}
        <div
          style={{
            padding: `${spacing.sm}px ${spacing.md}px`,
            backgroundColor: `${colors.border}15`,
            borderRadius: `${borderRadius.md}px`,
            border: `1px solid ${colors.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: `${spacing.sm}px`,
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.9375rem',
                fontWeight: 700,
                color: colors.textPrimary,
              }}
              data-testid="completeness-progress-text"
            >
              {completeness.progressText}
            </div>
            <p
              style={{
                fontSize: '0.8125rem',
                color: colors.textSecondary,
                margin: '2px 0 0 0',
              }}
              data-testid="completeness-summary-copy"
            >
              {completeness.summaryCopy}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.xs}px` }}>
            <Badge variant="neutral">
              {completeness.incompletePositions > 0
                ? `${completeness.incompletePositions} com histórico incompleto`
                : '100% Reconciliado'}
            </Badge>
          </div>
        </div>

        {/* Breakdown Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: `${spacing.xs}px`,
            padding: `${spacing.xs}px`,
            backgroundColor: `${colors.border}10`,
            borderRadius: `${borderRadius.sm}px`,
          }}
        >
          <div style={{ padding: '6px' }}>
            <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Posições Extrato</span>
            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>
              {completeness.totalForeignPositions}
            </div>
          </div>
          <div style={{ padding: '6px' }}>
            <span style={{ fontSize: '0.6875rem', color: colors.positive }}>Reconciliadas</span>
            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.positive }}>
              {completeness.reconciledPositions}
            </div>
          </div>
          <div style={{ padding: '6px' }}>
            <span style={{ fontSize: '0.6875rem', color: colors.warning }}>Histórico Incompleto</span>
            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.warning }}>
              {completeness.incompletePositions}
            </div>
          </div>
          <div style={{ padding: '6px' }}>
            <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>Não Resolvidas</span>
            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>
              {completeness.unresolvedPositions}
            </div>
          </div>
        </div>

        {/* Incomplete Positions Detail List */}
        {incompleteItems.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.xs}px` }}>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                color: colors.textSecondary,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Posições com Gaps Documentais Abertos
            </span>

            {incompleteItems.map((item) => (
              <div
                key={item.ticker}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: `${spacing.xs}px ${spacing.sm}px`,
                  backgroundColor: `${colors.warning}10`,
                  border: `1px solid ${colors.warning}30`,
                  borderRadius: `${borderRadius.sm}px`,
                  flexWrap: 'wrap',
                  gap: `${spacing.xs}px`,
                }}
                data-testid={`incomplete-position-row-${item.ticker}`}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.xs}px` }}>
                    <strong style={{ fontSize: '0.875rem', color: colors.textPrimary }}>
                      {item.ticker}
                    </strong>
                    {item.name && (
                      <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                        ({item.name})
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>
                    Extrato: {item.statementQuantity} · Ledger: {item.ledgerQuantity}
                  </span>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: colors.warning }}>
                    {`Gap: ${item.deltaQuantity} ${item.ticker}`}
                  </div>
                  <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>
                    {item.action}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Toggleable Reconciled Positions Summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.xs}px` }}>
          <button
            type="button"
            onClick={() => setIsDetailsExpanded((prev) => !prev)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 0',
              background: 'none',
              border: 'none',
              color: colors.textSecondary,
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              textAlign: 'left',
            }}
            data-testid="toggle-reconciled-details-button"
          >
            <span>
              {isDetailsExpanded ? '▼ Ocultar posições conciliadas' : '▶ Ver posições conciliadas'} ({reconciledItems.length})
            </span>
            <span style={{ fontSize: '0.6875rem', color: colors.positive }}>
              {reconciledItems.map((i) => i.ticker).join(', ')}
            </span>
          </button>

          {isDetailsExpanded && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: `${spacing.xs}px`,
                padding: `${spacing.xs}px`,
                backgroundColor: `${colors.border}10`,
                borderRadius: `${borderRadius.sm}px`,
              }}
              data-testid="reconciled-positions-grid"
            >
              {reconciledItems.map((item) => (
                <div
                  key={item.ticker}
                  style={{
                    padding: '6px 8px',
                    borderRadius: `${borderRadius.sm}px`,
                    backgroundColor: `${colors.positive}08`,
                    border: `1px solid ${colors.positive}20`,
                  }}
                  data-testid={`reconciled-position-${item.ticker}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.8125rem', color: colors.textPrimary }}>
                      {item.ticker}
                    </strong>
                    <Badge variant="positive">✓ 100%</Badge>
                  </div>
                  <div style={{ fontSize: '0.6875rem', color: colors.textSecondary, marginTop: '2px' }}>
                    Custódia: {item.statementQuantity} {item.currency}
                  </div>
                  {item.provenanceSummary && (
                    <div style={{ fontSize: '0.625rem', color: colors.textSecondary, marginTop: '2px' }}>
                      {item.provenanceSummary}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Foreign Market Data & Quote Coverage Section (APP-23C-R4A-R13) */}
        {quoteCoverage.totalForeignPositions > 0 && (
          <div
            data-testid="foreign-quote-coverage-section"
            style={{
              marginTop: `${spacing.sm}px`,
              padding: `${spacing.md}px`,
              backgroundColor: colors.surfaceElevated,
              borderRadius: `${borderRadius.md}px`,
              border: `1px solid ${colors.border}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                marginBottom: `${spacing.sm}px`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '1rem' }}>📈</span>
                <span style={{ fontSize: '0.875rem', fontWeight: 600, color: colors.textPrimary }}>
                  Cotações e Precificação Internacional (USD)
                </span>
              </div>
              <Badge
                variant={quoteCoverage.status === 'COMPLETE' ? 'positive' : quoteCoverage.status === 'PARTIAL' ? 'warning' : 'neutral'}
                data-testid="quote-coverage-badge"
              >
                {quoteCoverage.status === 'COMPLETE'
                  ? `Cotações: Completa (${quoteCoverage.quotedPositions}/${quoteCoverage.totalForeignPositions})`
                  : quoteCoverage.status === 'PARTIAL'
                  ? `Cotações: Parcial (${quoteCoverage.quotedPositions}/${quoteCoverage.totalForeignPositions})`
                  : 'Sem Cotações'}
              </Badge>
            </div>

            {quoteCoverage.nativeTotals && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                  gap: `${spacing.sm}px`,
                  marginBottom: '8px',
                }}
              >
                <div
                  style={{
                    backgroundColor: colors.surface,
                    padding: `${spacing.sm}px ${spacing.md}px`,
                    borderRadius: `${borderRadius.sm}px`,
                    border: `1px solid ${colors.border}`,
                  }}
                >
                  <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block' }}>
                    Patrimônio (USD)
                  </span>
                  <strong style={{ fontSize: '1rem', color: colors.textPrimary }}>
                    {quoteCoverage.nativeTotals.totalMarketValue
                      ? formatCurrency(quoteCoverage.nativeTotals.totalMarketValue, 'USD')
                      : '—'}
                  </strong>
                </div>

                <div
                  style={{
                    backgroundColor: colors.surface,
                    padding: `${spacing.sm}px ${spacing.md}px`,
                    borderRadius: `${borderRadius.sm}px`,
                    border: `1px solid ${colors.border}`,
                  }}
                >
                  <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block' }}>
                    Custo de Aquisição (USD)
                  </span>
                  <strong style={{ fontSize: '1rem', color: colors.textPrimary }}>
                    {quoteCoverage.nativeTotals.totalCost
                      ? formatCurrency(quoteCoverage.nativeTotals.totalCost, 'USD')
                      : '—'}
                  </strong>
                </div>

                <div
                  style={{
                    backgroundColor: colors.surface,
                    padding: `${spacing.sm}px ${spacing.md}px`,
                    borderRadius: `${borderRadius.sm}px`,
                    border: `1px solid ${colors.border}`,
                  }}
                >
                  <span style={{ fontSize: '0.6875rem', color: colors.textSecondary, display: 'block' }}>
                    Resultado Não Realizado (USD)
                  </span>
                  <strong
                    style={{
                      fontSize: '1rem',
                      color:
                        quoteCoverage.nativeTotals.totalUnrealizedGainLoss &&
                        !quoteCoverage.nativeTotals.totalUnrealizedGainLoss.startsWith('-') &&
                        quoteCoverage.nativeTotals.totalUnrealizedGainLoss !== '0'
                          ? colors.positive
                          : quoteCoverage.nativeTotals.totalUnrealizedGainLoss?.startsWith('-')
                          ? colors.negative
                          : colors.textPrimary,
                    }}
                  >
                    {quoteCoverage.nativeTotals.totalUnrealizedGainLoss
                      ? `${formatCurrency(quoteCoverage.nativeTotals.totalUnrealizedGainLoss, 'USD')} (${formatPercentage(quoteCoverage.nativeTotals.totalUnrealizedGainLossPercent ?? '0', { showSign: true })})`
                      : '—'}
                  </strong>
                </div>
              </div>
            )}

            <div style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>
              Cotações em moeda nativa (USD) fornecidas via Yahoo Finance sem conversão cambial no livro-razão (zero ledger FX).
            </div>
          </div>
        )}

        {/* Document Status Note */}
        <div style={{ fontSize: '0.6875rem', color: colors.textSecondary, fontStyle: 'italic', lineHeight: 1.4 }}>
          {DOCUMENT_EXHAUSTION_TOOLTIP}
        </div>

        {/* Safe CTA Bar: Navigation to Documentary Reviews (Touch target >= 44px) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            borderTop: `1px solid ${colors.border}`,
            paddingTop: `${spacing.sm}px`,
          }}
        >
          <Button
            variant="outline"
            onClick={handleDrilldown}
            style={{
              minHeight: '44px',
              fontSize: '0.875rem',
              fontWeight: 600,
            }}
            data-testid="view-documentary-gaps-cta"
          >
            Ver pendências documentais
          </Button>
        </div>
      </div>
    </Card>
  );
};
