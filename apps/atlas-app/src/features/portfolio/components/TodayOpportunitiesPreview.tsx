import React from 'react';
import { Card, Button, EmptyState } from '../../../components/ui';
import { useOpportunityRadar } from '../useOpportunityRadar';
import { colors, spacing } from '@atlas/ui';

export const TodayOpportunitiesPreview: React.FC<{
  portfolioId: string | null;
  onOpenRadar: () => void;
}> = ({ portfolioId, onOpenRadar }) => {
  const { radar, isLoading } = useOpportunityRadar(portfolioId);
  const top = (radar?.items ?? []).slice(0, 3);

  return (
    <Card data-testid="today-opportunities-preview" style={{ marginBottom: `${spacing.lg}px` }}>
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
          Oportunidades de hoje
        </h3>
        <Button variant="outline" size="sm" style={{ minHeight: '44px' }} onClick={onOpenRadar} data-testid="today-open-radar-btn">
          Ver radar →
        </Button>
      </div>
      {isLoading ? (
        <p style={{ margin: 0, fontSize: '0.875rem', color: colors.textSecondary }}>Carregando…</p>
      ) : top.length === 0 ? (
        <EmptyState
          title="Nenhum ativo atingiu os critérios atuais."
          description="Atualize cotações ou revise a cobertura de dados."
        />
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: `${spacing.sm}px` }}>
          {top.map((item, index) => (
            <li
              key={String(item.ticker ?? index)}
              data-testid={`today-opportunity-${item.ticker ?? index}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: `${spacing.sm}px`,
                padding: `${spacing.sm}px ${spacing.md}px`,
                border: `1px solid ${colors.border}`,
                borderRadius: '10px',
              }}
            >
              <span style={{ fontWeight: 700, color: colors.textPrimary }}>{item.ticker}</span>
              <span style={{ fontSize: '0.8125rem', color: colors.textSecondary }}>
                {item.name} · score {item.score}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
