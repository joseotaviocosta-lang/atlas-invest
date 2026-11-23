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
  DOCUMENT_EXHAUSTION_TOOLTIP,
} from '@atlas/ui';
import { useForeignReconciliation } from '../../imports/hooks';

export interface ForeignPortfolioCompletenessCardProps {
  portfolioId?: string | null;
  style?: React.CSSProperties;
}

export const ForeignPortfolioCompletenessCard: React.FC<ForeignPortfolioCompletenessCardProps> = ({
  portfolioId,
  style,
}) => {
  const navigate = useNavigate();
  const { data: recData, isLoading } = useForeignReconciliation(portfolioId ?? '');
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(false);

  // Derive completeness view-model purely from canonical reconciliation data
  const completeness = React.useMemo(() => {
    return deriveForeignPortfolioCompleteness(recData);
  }, [recData]);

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
