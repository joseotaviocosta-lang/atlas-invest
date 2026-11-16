import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PositionsTable } from '../../apps/atlas-app/src/features/portfolio/components/PositionsTable';
import { buildExportFileName } from '../../apps/atlas-app/src/features/portfolio/export-utils';
import type { PositionValuationDto } from '../../apps/atlas-app/src/features/portfolio/types';

describe('PROJECT ATLAS — APP-21F: Desktop Temporal Excel Export UX Tests', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  const mockPosition: PositionValuationDto = {
    assetId: 'asset-vale3-uuid',
    accountId: 'acc-1',
    ticker: 'VALE3',
    assetType: 'STOCK',
    quantity: '200',
    currency: 'BRL',
    totalCost: { amount: '12000.00', currency: 'BRL' },
    averageCost: { amount: '60.00', currency: 'BRL' },
    costBasisStatus: 'KNOWN',
    quote: {
      assetId: 'asset-vale3-uuid',
      price: '65.00',
      currency: 'BRL',
      asOf: '2026-11-16',
      receivedAt: '2026-11-16T10:00:00Z',
      source: 'BRAPI EOD',
      status: 'AVAILABLE',
      freshness: 'FRESH',
      providerSymbol: 'VALE3',
    },
    marketValue: { amount: '13000.00', currency: 'BRL' },
    unrealizedGainLoss: { amount: '1000.00', currency: 'BRL' },
    unrealizedGainLossPercent: '8.33',
    status: 'VALUED',
    quoteFreshness: 'FRESH',
    quoteStatus: 'AVAILABLE',
  };

  it('1. Renders period selector with default Todo o Histórico (padrão) alongside export button', () => {
    const html = renderToString(
      <PositionsTable
        positions={[mockPosition]}
        portfolioId="portfolio-uuid-123"
        portfolioName="Ações Brasil"
      />
    );

    expect(html).toContain('data-testid="export-period-select"');
    expect(html).toContain('Todo o Histórico (padrão)');
    expect(html).toContain('Ano Atual');
    expect(html).toContain('Ano Anterior');
    expect(html).toContain('Personalizado...');
    expect(html).toContain('data-testid="export-excel-button"');
  });

  it('2. Does not show custom date inputs when default period ALL is selected', () => {
    const html = renderToString(
      <PositionsTable
        positions={[mockPosition]}
        portfolioId="portfolio-uuid-123"
        portfolioName="Ações Brasil"
      />
    );

    expect(html).not.toContain('data-testid="export-from-date"');
    expect(html).not.toContain('data-testid="export-to-date"');
  });

  it('3. Generates correct filename patterns for unfiltered and filtered temporal exports', () => {
    // Unfiltered / default
    const defaultFilename = buildExportFileName('Carteira Geral', '2026-11-16');
    expect(defaultFilename).toBe('Atlas_Posicoes_Carteira_Geral_2026-11-16.xlsx');

    // Filtered by range
    const filteredFilename = buildExportFileName('Carteira Geral', '2025-01-01_a_2025-12-31');
    expect(filteredFilename).toBe('Atlas_Posicoes_Carteira_Geral_2025-01-01_a_2025-12-31.xlsx');
  });
});
