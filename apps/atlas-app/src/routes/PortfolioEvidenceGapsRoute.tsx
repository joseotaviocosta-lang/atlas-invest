import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { colors } from '@atlas/ui';
import { usePortfolio } from '../providers/PortfolioProvider';
import { HistoricalEvidenceWorkbench } from '../features/portfolio/components/HistoricalEvidenceWorkbench';

export const PortfolioEvidenceGapsRoute: React.FC = () => {
  const { selectedPortfolio, selectedPortfolioId } = usePortfolio();
  const [searchParams] = useSearchParams();
  const portfolioId = selectedPortfolio?.id ?? selectedPortfolioId ?? null;
  const focusedGapId = searchParams.get('gap');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <Link
          to="/portfolio"
          data-testid="back-to-portfolio"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: '44px',
            color: colors.accent,
            fontSize: '0.875rem',
            fontWeight: 600,
            textDecoration: 'none',
            width: 'fit-content',
          }}
        >
          ← Carteira
        </Link>
        <h2 style={{ margin: 0, fontSize: '1.375rem', fontWeight: 700, color: colors.textPrimary }}>
          Pendências Históricas
        </h2>
        <p style={{ margin: 0, fontSize: '0.875rem', color: colors.textSecondary }}>
          O que está faltando para confiar plenamente na rentabilidade doméstica.
        </p>
      </div>
      <HistoricalEvidenceWorkbench portfolioId={portfolioId} focusedGapId={focusedGapId} />
    </div>
  );
};
