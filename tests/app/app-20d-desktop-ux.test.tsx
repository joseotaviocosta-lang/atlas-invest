import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PositionsTable } from '../../apps/atlas-app/src/features/portfolio/components/PositionsTable';
import { sanitizeExportFileName, buildExportFileName } from '../../apps/atlas-app/src/features/portfolio/export-utils';
import type { PositionValuationDto } from '../../apps/atlas-app/src/features/portfolio/types';

describe('PROJECT ATLAS — APP-20D: Desktop Multi-Sheet Excel Integration UX Tests', () => {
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

  it('renders Exportar para Excel button with enhanced multi-sheet tooltip in PositionsTable', () => {
    const html = renderToString(
      <PositionsTable
        positions={[mockPosition]}
        portfolioId="portfolio-uuid-123"
        portfolioName="Ações Brasil"
      />
    );
    expect(html).toContain('data-testid="export-excel-button"');
    expect(html).toContain('Exportar para Excel');
    expect(html).toContain('title="Exportar posições, proventos e movimentações para planilha Excel (.xlsx)"');
  });

  it('does NOT render Exportar para Excel button if portfolioId is not provided', () => {
    const html = renderToString(
      <PositionsTable
        positions={[mockPosition]}
      />
    );
    expect(html).not.toContain('data-testid="export-excel-button"');
  });

  it('generates filename preserving canonical pattern for multi-sheet workbook', () => {
    const filename = buildExportFileName('Carteira Dividendos', '2026-11-16');
    expect(filename).toBe('Atlas_Posicoes_Carteira_Dividendos_2026-11-16.xlsx');
  });
});
