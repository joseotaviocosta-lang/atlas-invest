import React from 'react';
import { StatCard } from '../../../components/ui';
import { useMonthlyPortfolioProgress } from '../useDecisionBrief';
import { useNotifications } from '../../notifications/NotificationProvider';
import type { PortfolioValuationData } from '../types';
import type { PortfolioMonthlyProgressTimelineDto } from '../types';
import { formatCurrency } from '@atlas/ui';

export interface TodayHeroInput {
  valuation: PortfolioValuationData | null;
  timeline: PortfolioMonthlyProgressTimelineDto | null;
  unreadAlerts: number;
  isLoading?: boolean;
}

export interface TodayHeroCardData {
  key: 'patrimonio' | 'carteira' | 'atividade' | 'alertas';
  label: string;
  value: string | null;
  subValue?: string;
  isPlaceholder: boolean;
}

function currentCompetence(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${now.getFullYear()}-${month}`;
}

/**
 * Pure presentation mapping (no financial math): selects display strings
 * from server-computed read models. Covered by data-parity tests.
 */
export function summarizeTodayHeroCards(input: TodayHeroInput): TodayHeroCardData[] {
  const { valuation, timeline, unreadAlerts, isLoading = false } = input;
  const currencies = valuation?.summary?.currencies ?? Object.keys(valuation?.totalsByCurrency ?? {});
  const primaryCurrency = currencies[0] ?? 'BRL';
  const totals = valuation?.totalsByCurrency?.[primaryCurrency];

  const marketValue = totals?.marketValue
    ? formatCurrency(totals.marketValue.amount, totals.marketValue.currency)
    : null;

  const totalPositions = valuation?.summary?.totalPositions ?? 0;
  const valuedPositions = valuation?.summary?.valuedPositions ?? 0;
  const coverageKnown = totalPositions > 0;

  const month = timeline?.months.find((m) => m.competence === currentCompetence()) ?? null;
  const monthPurchases = month?.purchaseActivityAmount ?? null;
  const monthPurchaseCount = month?.purchaseTransactionCount ?? 0;
  const monthCurrency = month?.monetaryCurrency ?? primaryCurrency;

  return [
    {
      key: 'patrimonio',
      label: 'Patrimônio atual',
      value: marketValue,
      subValue: totals ? `Moeda base: ${primaryCurrency}` : undefined,
      isPlaceholder: isLoading || !marketValue,
    },
    {
      key: 'carteira',
      label: 'Ativos em carteira',
      value: coverageKnown ? String(totalPositions) : null,
      subValue: coverageKnown ? `${valuedPositions}/${totalPositions} com valuation completo` : undefined,
      isPlaceholder: isLoading || !coverageKnown,
    },
    {
      key: 'atividade',
      label: 'Compras no mês',
      value:
        month && monthPurchases
          ? `${monthPurchaseCount} compras · ${formatCurrency(monthPurchases, monthCurrency)}`
          : null,
      subValue: 'Compras registradas no ledger',
      isPlaceholder: isLoading || !month || !monthPurchases,
    },
    {
      key: 'alertas',
      label: 'Alertas',
      value: String(unreadAlerts),
      subValue: unreadAlerts === 0 ? 'Nenhuma pendência' : 'Ver centro de notificações',
      isPlaceholder: isLoading,
    },
  ];
}

export const TodayHeroCards: React.FC<{
  valuation: PortfolioValuationData | null;
  portfolioId: string | null;
  isLoading?: boolean;
  onOpenAlerts?: () => void;
}> = ({ valuation, portfolioId, isLoading = false, onOpenAlerts }) => {
  const { data: timelineRes } = useMonthlyPortfolioProgress(portfolioId);
  const { unreadCount } = useNotifications();
  const cards = summarizeTodayHeroCards({
    valuation,
    timeline: timelineRes ?? null,
    unreadAlerts: unreadCount,
    isLoading,
  });

  return (
    <div
      data-testid="today-hero-cards"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
        marginBottom: '20px',
        minWidth: 0,
      }}
    >
      {cards.map((card) => (
        <div key={card.key} data-testid={`today-hero-${card.key}`}>
          <StatCard
            label={card.label}
            value={card.value}
            subValue={card.subValue}
            isPlaceholder={card.isPlaceholder}
          />
          {card.key === 'alertas' && onOpenAlerts && unreadCount > 0 && (
            <button
              type="button"
              data-testid="today-hero-alerts-link"
              onClick={onOpenAlerts}
              style={{
                marginTop: '8px',
                minHeight: '44px',
                padding: '8px 12px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--accent)',
                textDecoration: 'underline',
              }}
            >
              Ver alertas →
            </button>
          )}
        </div>
      ))}
    </div>
  );
};
