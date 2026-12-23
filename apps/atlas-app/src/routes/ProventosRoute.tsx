import React from 'react';
import { usePortfolio } from '../providers/PortfolioProvider';
import { ProventosDesktop } from '../features/income/components/ProventosSections';
import { EmptyState, Skeleton } from '../components/ui';

/**
 * APP-26E — Desktop Proventos route (/proventos), integrated into the
 * existing local-owner session (no new credentials, no browser login).
 */
export const ProventosRoute: React.FC = () => {
  const { selectedPortfolioId, isLoadingPortfolios } = usePortfolio();

  if (isLoadingPortfolios) {
    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Skeleton height="56px" />
        <Skeleton height="180px" />
      </div>
    );
  }

  if (!selectedPortfolioId) {
    return (
      <div style={{ padding: 24 }}>
        <EmptyState
          title="Nenhuma carteira selecionada"
          description="Selecione uma carteira para acompanhar seus proventos."
        />
      </div>
    );
  }

  return <ProventosDesktop portfolioId={selectedPortfolioId} />;
};
