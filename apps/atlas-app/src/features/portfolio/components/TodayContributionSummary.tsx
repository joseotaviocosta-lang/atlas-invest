import React from 'react';
import { Card, Button, EmptyState, Badge } from '../../../components/ui';
import { useMonthlyPortfolioProgress } from '../useDecisionBrief';
import { colors, spacing, formatCurrency } from '@atlas/ui';

function currentCompetence(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${now.getFullYear()}-${month}`;
}

export const TodayContributionSummary: React.FC<{
  portfolioId: string | null;
  onOpenAportes: () => void;
}> = ({ portfolioId, onOpenAportes }) => {
  const { data: timeline, isLoading } = useMonthlyPortfolioProgress(portfolioId);
  const month =
    timeline?.months.find((m) => m.competence === currentCompetence()) ??
    timeline?.months[timeline.months.length - 1] ??
    null;
  const quality = timeline?.currentPortfolioState?.valuationQuality ?? null;

  return (
    <Card data-testid="today-contribution-summary" style={{ marginBottom: `${spacing.lg}px` }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: `${spacing.sm}px`,
          marginBottom: `${spacing.sm}px`,
          flexWrap: 'wrap',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: colors.textPrimary }}>
          Decisão de aporte
        </h3>
        <Button variant="outline" size="sm" style={{ minHeight: '44px' }} onClick={onOpenAportes} data-testid="today-open-aportes-btn">
          Abrir análise de aporte →
        </Button>
      </div>
      {isLoading || !month ? (
        <p style={{ margin: 0, fontSize: '0.875rem', color: colors.textSecondary }}>
          Carregando resumo do mês…
        </p>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: `${spacing.sm}px`,
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Planejado</div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
              {month.totalPlannedAmount
                ? formatCurrency(month.totalPlannedAmount, month.monetaryCurrency ?? 'BRL')
                : '—'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Confirmado</div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
              {formatCurrency(month.totalConfirmedAmount ?? '0.00', month.monetaryCurrency ?? 'BRL')}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: colors.textSecondary }}>Compras registradas</div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: colors.textPrimary }}>
              {month.purchaseTransactionCount} ·{' '}
              {month.purchaseActivityAmount
                ? formatCurrency(month.purchaseActivityAmount, month.monetaryCurrency ?? 'BRL')
                : '—'}
            </div>
          </div>
        </div>
      )}
      {quality && quality !== 'FULL_PORTFOLIO' && (
        <div style={{ marginTop: `${spacing.sm}px` }}>
          <Badge variant="warning">Dados insuficientes para priorização completa</Badge>
        </div>
      )}
    </Card>
  );
};

export const TodayContributionEmpty: React.FC = () => (
  <EmptyState
    title="Sem dados de aporte"
    description="Nenhum plano ou meta encontrado para o período."
  />
);
