import React, { useState } from 'react';
import {
  Card,
  Badge,
  Skeleton,
  EmptyState,
} from '../../../components/ui';
import {
  colors,
  spacing,
  borderRadius,
  DOCUMENTARY_STATUS_LABELS,
  DOCUMENTARY_STATUS_BADGE_VARIANTS,
  DOCUMENT_EXHAUSTION_TOOLTIP,
  filterForeignReconciliationItems,
  sortForeignReconciliationItems,
  formatReconciliationGap,
  deriveForeignPortfolioCompleteness,
  type ForeignReconciliationItemViewModel,
} from '@atlas/ui';
import { useForeignReconciliation } from '../hooks';

export interface ForeignReconciliationSectionProps {
  portfolioId: string;
}

type FilterTab = 'ALL' | 'MISMATCH' | 'MATCHED';

export const ForeignReconciliationSection: React.FC<ForeignReconciliationSectionProps> = ({
  portfolioId,
}) => {
  const [activeFilter, setActiveFilter] = useState<FilterTab>('ALL');
  const { data: recData, isLoading, error, refetch } = useForeignReconciliation(portfolioId);

  if (isLoading) {
    return (
      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.md}px` }}>
          <Skeleton style={{ height: '32px', width: '250px' }} />
          <Skeleton style={{ height: '80px', width: '100%' }} />
          <Skeleton style={{ height: '120px', width: '100%' }} />
        </div>
      </Card>
    );
  }

  if (error || !recData) {
    return (
      <Card>
        <EmptyState
          title="Não foi possível carregar a conciliação internacional"
          description={
            error instanceof Error
              ? error.message
              : 'Verifique se há extratos internacionais cadastrados ou tente novamente.'
          }
          actionLabel="Tentar novamente"
          onAction={() => refetch()}
        />
      </Card>
    );
  }

  const { summary, account, asOfDate, items } = recData;
  const sortedItems = sortForeignReconciliationItems(items);
  const filteredItems = filterForeignReconciliationItems(sortedItems, activeFilter);
  const completeness = deriveForeignPortfolioCompleteness(recData);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: `${spacing.lg}px`,
      }}
      data-testid="foreign-reconciliation-section"
    >
      {/* Header and Account Summary */}
      <Card>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: `${spacing.md}px`,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: `${spacing.sm}px`,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
                <h2
                  style={{
                    fontSize: '1.125rem',
                    fontWeight: 700,
                    color: colors.textPrimary,
                    margin: 0,
                  }}
                >
                  Conciliação Documental Internacional
                </h2>
                <Badge variant={account.status === 'RESOLVED' ? 'positive' : 'warning'}>
                  {account.label}
                </Badge>
              </div>
              <p
                style={{
                  fontSize: '0.8125rem',
                  color: colors.textSecondary,
                  margin: '4px 0 0 0',
                }}
              >
                Data-base do extrato: <strong>{asOfDate}</strong> · Rastreamento de integridade e gaps
                históricos sem sintetização arbitrária.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.xs}px`, flexWrap: 'wrap' }}>
              <Badge variant={completeness.statusBadgeVariant} data-testid="reconciliation-completeness-badge">
                Completude: {completeness.statusLabel} ({completeness.progressText})
              </Badge>
              <Badge variant="neutral">Moeda: {account.currency}</Badge>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: `${spacing.sm}px`,
              marginTop: `${spacing.xs}px`,
            }}
          >
            <div
              style={{
                padding: `${spacing.sm}px ${spacing.md}px`,
                backgroundColor: `${colors.border}20`,
                borderRadius: `${borderRadius.md}px`,
                border: `1px solid ${colors.border}`,
              }}
            >
              <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                Posições no Extrato
              </span>
              <div
                style={{
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  color: colors.textPrimary,
                  marginTop: '2px',
                }}
                data-testid="kpi-total-statement-positions"
              >
                {summary.totalStatementPositions}
              </div>
            </div>

            <div
              style={{
                padding: `${spacing.sm}px ${spacing.md}px`,
                backgroundColor: `${colors.positive}15`,
                borderRadius: `${borderRadius.md}px`,
                border: `1px solid ${colors.positive}30`,
              }}
            >
              <span style={{ fontSize: '0.75rem', color: colors.positive }}>
                Reconciliadas
              </span>
              <div
                style={{
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  color: colors.positive,
                  marginTop: '2px',
                }}
                data-testid="kpi-matched-positions"
              >
                {summary.matched}
              </div>
            </div>

            <div
              style={{
                padding: `${spacing.sm}px ${spacing.md}px`,
                backgroundColor: `${colors.warning}15`,
                borderRadius: `${borderRadius.md}px`,
                border: `1px solid ${colors.warning}30`,
              }}
            >
              <span style={{ fontSize: '0.75rem', color: colors.warning }}>
                Histórico Incompleto
              </span>
              <div
                style={{
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  color: colors.warning,
                  marginTop: '2px',
                }}
                data-testid="kpi-quantity-mismatch"
              >
                {summary.quantityMismatch}
              </div>
            </div>

            <div
              style={{
                padding: `${spacing.sm}px ${spacing.md}px`,
                backgroundColor: `${colors.border}15`,
                borderRadius: `${borderRadius.md}px`,
                border: `1px solid ${colors.border}`,
              }}
            >
              <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
                Ausentes no Ledger
              </span>
              <div
                style={{
                  fontSize: '1.25rem',
                  fontWeight: 700,
                  color: colors.textPrimary,
                  marginTop: '2px',
                }}
              >
                {summary.statementOnly}
              </div>
            </div>
          </div>

          {/* Documentary Exhaustion Explanation Banner */}
          <div
            style={{
              padding: `${spacing.sm}px ${spacing.md}px`,
              backgroundColor: `${colors.accent}10`,
              borderRadius: `${borderRadius.md}px`,
              border: `1px solid ${colors.accent}30`,
              display: 'flex',
              alignItems: 'flex-start',
              gap: `${spacing.sm}px`,
            }}
          >
            <span style={{ fontSize: '1rem', lineHeight: '1.2rem' }}>ℹ️</span>
            <div style={{ fontSize: '0.8125rem', color: colors.textPrimary, lineHeight: 1.5 }}>
              <strong>Política de honestidade documental: </strong>
              {DOCUMENT_EXHAUSTION_TOOLTIP}
            </div>
          </div>
        </div>
      </Card>

      {/* Filter Tabs */}
      <div
        style={{
          display: 'flex',
          gap: `${spacing.xs}px`,
          alignItems: 'center',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveFilter('ALL')}
          style={{
            padding: '0.375rem 0.875rem',
            borderRadius: `${borderRadius.md}px`,
            fontSize: '0.8125rem',
            fontWeight: activeFilter === 'ALL' ? 600 : 500,
            border: 'none',
            backgroundColor: activeFilter === 'ALL' ? `${colors.accent}20` : 'transparent',
            color: activeFilter === 'ALL' ? colors.accent : colors.textSecondary,
            cursor: 'pointer',
          }}
          data-testid="filter-tab-all"
        >
          Todas ({items.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('MISMATCH')}
          style={{
            padding: '0.375rem 0.875rem',
            borderRadius: `${borderRadius.md}px`,
            fontSize: '0.8125rem',
            fontWeight: activeFilter === 'MISMATCH' ? 600 : 500,
            border: 'none',
            backgroundColor: activeFilter === 'MISMATCH' ? `${colors.warning}20` : 'transparent',
            color: activeFilter === 'MISMATCH' ? colors.warning : colors.textSecondary,
            cursor: 'pointer',
          }}
          data-testid="filter-tab-mismatch"
        >
          Histórico Incompleto ({summary.quantityMismatch})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('MATCHED')}
          style={{
            padding: '0.375rem 0.875rem',
            borderRadius: `${borderRadius.md}px`,
            fontSize: '0.8125rem',
            fontWeight: activeFilter === 'MATCHED' ? 600 : 500,
            border: 'none',
            backgroundColor: activeFilter === 'MATCHED' ? `${colors.positive}20` : 'transparent',
            color: activeFilter === 'MATCHED' ? colors.positive : colors.textSecondary,
            cursor: 'pointer',
          }}
          data-testid="filter-tab-matched"
        >
          Reconciliadas ({summary.matched})
        </button>
      </div>

      {/* Reconciliation Items List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: `${spacing.md}px` }}>
        {filteredItems.length === 0 ? (
          <Card>
            <EmptyState
              title="Nenhuma posição neste filtro"
              description="Alterne os filtros acima para inspecionar outras posições do extrato."
            />
          </Card>
        ) : (
          filteredItems.map((item) => (
            <ReconciliationItemCard key={item.ticker} item={item} />
          ))
        )}
      </div>
    </div>
  );
};

interface ReconciliationItemCardProps {
  item: ForeignReconciliationItemViewModel;
}

const ReconciliationItemCard: React.FC<ReconciliationItemCardProps> = ({ item }) => {
  const badgeVariant = DOCUMENTARY_STATUS_BADGE_VARIANTS[item.documentaryStatus];
  const badgeLabel = DOCUMENTARY_STATUS_LABELS[item.documentaryStatus];
  const hasGap = item.documentaryStatus !== 'RECONCILED';

  return (
    <Card>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: `${spacing.sm}px`,
        }}
        data-testid={`foreign-reconciliation-card-${item.ticker}`}
      >
        {/* Card Header: Ticker, Name, Status Badge */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: `${spacing.xs}px`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
            <span
              style={{
                fontSize: '1rem',
                fontWeight: 700,
                color: colors.textPrimary,
              }}
            >
              {item.ticker}
            </span>
            {item.name && (
              <span style={{ fontSize: '0.875rem', color: colors.textSecondary }}>
                {item.name}
              </span>
            )}
            {item.exchange && (
              <span
                style={{
                  fontSize: '0.75rem',
                  padding: '1px 6px',
                  borderRadius: `${borderRadius.sm}px`,
                  backgroundColor: `${colors.border}40`,
                  color: colors.textSecondary,
                }}
              >
                {item.exchange}
              </span>
            )}
          </div>

          <Badge variant={badgeVariant}>{badgeLabel}</Badge>
        </div>

        {/* Quantities Comparison Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: `${spacing.sm}px`,
            padding: `${spacing.sm}px`,
            backgroundColor: `${colors.border}15`,
            borderRadius: `${borderRadius.md}px`,
          }}
        >
          <div>
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
              Custódia no Extrato
            </span>
            <div
              style={{
                fontSize: '0.9375rem',
                fontWeight: 600,
                color: colors.textPrimary,
                marginTop: '2px',
              }}
              data-testid={`statement-quantity-${item.ticker}`}
            >
              {item.statementQuantity} {item.ticker}
            </div>
          </div>

          <div>
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary }}>
              Custódia no Atlas (Ledger)
            </span>
            <div
              style={{
                fontSize: '0.9375rem',
                fontWeight: 600,
                color: colors.textPrimary,
                marginTop: '2px',
              }}
              data-testid={`ledger-quantity-${item.ticker}`}
            >
              {item.ledgerQuantity} {item.ticker}
            </div>
          </div>

          <div>
            <span
              style={{
                fontSize: '0.75rem',
                color: hasGap ? colors.warning : colors.positive,
                fontWeight: 500,
              }}
            >
              {hasGap ? 'Gap Documental Pendente' : 'Divergência'}
            </span>
            <div
              style={{
                fontSize: '0.9375rem',
                fontWeight: 700,
                color: hasGap ? colors.warning : colors.positive,
                marginTop: '2px',
              }}
              data-testid={`delta-quantity-${item.ticker}`}
            >
              {hasGap
                ? `${formatReconciliationGap(item.deltaQuantity, item.statementQuantity, item.ledgerQuantity)} ${item.ticker}`
                : '0 (Exato)'}
            </div>
          </div>
        </div>

        {/* Documentary Explanation & Diagnosis */}
        <div
          style={{
            fontSize: '0.8125rem',
            color: colors.textPrimary,
            lineHeight: 1.5,
            padding: `${spacing.xs}px 0`,
          }}
          data-testid={`documentary-message-${item.ticker}`}
        >
          {item.documentaryMessage}
        </div>

        {/* Processed Evidence History */}
        {item.processedEvidence.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              borderTop: `1px solid ${colors.border}30`,
              paddingTop: `${spacing.xs}px`,
            }}
          >
            <span style={{ fontSize: '0.75rem', color: colors.textSecondary, fontWeight: 600 }}>
              Evidências Primárias Processadas:
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${spacing.xs}px` }}>
              {item.processedEvidence.map((ev, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '2px 8px',
                    borderRadius: `${borderRadius.sm}px`,
                    backgroundColor: `${colors.positive}15`,
                    border: `1px solid ${colors.positive}30`,
                    fontSize: '0.75rem',
                    color: colors.textPrimary,
                  }}
                  title={DOCUMENT_EXHAUSTION_TOOLTIP}
                  data-testid={`evidence-badge-${item.ticker}-${idx}`}
                >
                  <span>📄</span>
                  <span style={{ fontWeight: 500 }}>{ev.documentName}</span>
                  {ev.date && <span style={{ color: colors.textSecondary }}>({ev.date})</span>}
                  <span
                    style={{
                      fontSize: '0.6875rem',
                      padding: '1px 4px',
                      borderRadius: '3px',
                      backgroundColor: `${colors.positive}30`,
                      color: colors.positive,
                      fontWeight: 600,
                    }}
                  >
                    Exaurido
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Safe Operational Guidance (Zero Synthetic CTAs) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: `1px solid ${colors.border}20`,
            paddingTop: `${spacing.xs}px`,
            fontSize: '0.75rem',
            color: colors.textSecondary,
          }}
        >
          <span style={{ fontStyle: 'italic' }}>
            Ação:{' '}
            <strong style={{ color: hasGap ? colors.warning : colors.positive }}>
              {item.recommendedUserAction}
            </strong>
          </span>
          <span style={{ fontSize: '0.6875rem', color: colors.textSecondary }}>
            Integridade imutável · Zero ordens sintéticas
          </span>
        </div>
      </div>
    </Card>
  );
};
