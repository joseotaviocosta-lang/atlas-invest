import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PositionDetailModal } from '../../apps/atlas-app/src/features/portfolio/components/PositionDetailModal';
import * as marketApiModule from '../../apps/atlas-app/src/features/market/api';
import * as importsHooks from '../../apps/atlas-app/src/features/imports/hooks';

// Mock registerAndroidBackHandler
vi.mock('../../apps/atlas-app/src/hooks/useAndroidBackButton', () => ({
  registerAndroidBackHandler: () => () => {},
}));

describe('APP-23C-R4A-R13-HOTFIX-02: PositionDetailModal Provenance Isolation', () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  it('should display Yahoo Finance as quote source for GOOGL and INDISPONIVEL for fundamentals without data', () => {
    vi.spyOn(importsHooks, 'useForeignReconciliation').mockReturnValue({
      data: {
        account: { id: 'acc-1', name: 'Avenue', label: 'Avenue', currency: 'USD', status: 'RESOLVED' },
        asOfDate: '2026-10-31',
        summary: { totalStatementPositions: 1, matched: 1, quantityMismatch: 0, statementOnly: 0, ledgerOnly: 0, unresolvedAssets: 0 },
        items: [],
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    // Mock GOOGL position
    const googlPosition: any = {
      assetId: 'googl-uuid',
      ticker: 'GOOGL',
      assetType: 'STOCK',
      quantity: '1.2502',
      currency: 'USD',
      totalCost: { amount: '152.60', currency: 'USD' },
      averageCost: { amount: '122.06', currency: 'USD' },
      costBasisStatus: 'KNOWN',
      quote: {
        assetId: 'googl-uuid',
        price: '284.11',
        currency: 'USD',
        asOf: '2026-11-23',
        receivedAt: '2026-11-23T18:10:57.407Z',
        source: 'YAHOO',
        status: 'EOD',
        freshness: 'FRESH',
        providerSymbol: 'GOOGL',
      },
      marketValue: { amount: '355.20', currency: 'USD' },
      unrealizedGainLoss: { amount: '202.60', currency: 'USD' },
      unrealizedGainLossPercent: '132.76',
      status: 'VALUED',
      quoteFreshness: 'FRESH',
      quoteStatus: 'EOD',
    };

    // Seed fundamentals cache with unavailable/null data for GOOGL
    queryClient.setQueryData(['asset-fundamentals', 'GOOGL'], {
      ticker: 'GOOGL',
      fundamentals: {
        ticker: 'GOOGL',
        priceEarnings: null,
        priceToBook: null,
        dividendYield: null,
        returnOnEquity: null,
        marketCap: null,
      },
      source: {
        provider: 'BRAPI',
        status: 'UNAVAILABLE',
        asOf: '2026-11-24T12:00:00Z',
      },
    });

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <PositionDetailModal
          isOpen={true}
          onClose={() => {}}
          position={googlPosition}
          totalMarketValue="1701.62"
          portfolioId="00000000-0000-4000-8000-000000000002"
        />
      </QueryClientProvider>,
    );

    // 1. Quote card must explicitly show Yahoo Finance
    expect(html).toContain('Fonte da cotação: Yahoo Finance');

    // 2. Weight card must NOT contain "Fonte: BRAPI"
    expect(html).toContain('Participação na Carteira');
    expect(html).toContain('Cálculo derivado (Patrimônio)');
    expect(html).not.toMatch(/Participação na Carteira[\s\S]*?Fonte: BRAPI/);

    // 3. Fundamentals section must show honest INDISPONÍVEL state when no metrics exist
    expect(html).toContain('INDISPONÍVEL');
    expect(html).not.toContain('PROVEDOR (BRAPI)');
    expect(html).toContain('Indicadores fundamentalistas públicos indisponíveis para este ativo');
  });

  it('should normalize legacy BRAPI quote source on USD foreign asset to Yahoo Finance in UI', () => {
    // If the API payload had legacy source: 'BRAPI' on a USD asset
    const legacyGooglPosition: any = {
      assetId: 'googl-uuid',
      ticker: 'GOOGL',
      assetType: 'STOCK',
      quantity: '1.2502',
      currency: 'USD',
      totalCost: { amount: '152.60', currency: 'USD' },
      averageCost: { amount: '122.06', currency: 'USD' },
      costBasisStatus: 'KNOWN',
      quote: {
        assetId: 'googl-uuid',
        price: '284.11',
        currency: 'USD',
        asOf: '2026-11-23',
        source: 'BRAPI', // legacy source
        status: 'EOD',
        freshness: 'FRESH',
        providerSymbol: 'GOOGL',
      },
      marketValue: { amount: '355.20', currency: 'USD' },
      unrealizedGainLoss: { amount: '202.60', currency: 'USD' },
      unrealizedGainLossPercent: '132.76',
      status: 'VALUED',
    };

    // Seed fundamentals cache with unavailable/null data for GOOGL
    queryClient.setQueryData(['asset-fundamentals', 'GOOGL'], {
      ticker: 'GOOGL',
      fundamentals: {
        ticker: 'GOOGL',
        priceEarnings: null,
        priceToBook: null,
        dividendYield: null,
        returnOnEquity: null,
        marketCap: null,
      },
      source: {
        provider: 'BRAPI',
        status: 'UNAVAILABLE',
        asOf: '2026-11-24T12:00:00Z',
      },
    });

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <PositionDetailModal
          isOpen={true}
          onClose={() => {}}
          position={legacyGooglPosition}
          totalMarketValue="1701.62"
          portfolioId="00000000-0000-4000-8000-000000000002"
        />
      </QueryClientProvider>,
    );

    // UI must sanitize legacy BRAPI on USD foreign asset to Yahoo Finance
    expect(html).toContain('Fonte da cotação: Yahoo Finance');
    expect(html).not.toContain('Fonte da cotação: BRAPI');
  });

  it('should preserve BRAPI quote source for B3 domestic asset (PETR4)', () => {
    const petr4Position: any = {
      assetId: 'petr4-uuid',
      ticker: 'PETR4',
      assetType: 'STOCK',
      quantity: '100',
      currency: 'BRL',
      totalCost: { amount: '3500.00', currency: 'BRL' },
      averageCost: { amount: '35.00', currency: 'BRL' },
      costBasisStatus: 'KNOWN',
      quote: {
        assetId: 'petr4-uuid',
        price: '38.45',
        currency: 'BRL',
        asOf: '2026-11-23',
        source: 'BRAPI',
        status: 'EOD',
        freshness: 'FRESH',
        providerSymbol: 'PETR4',
      },
      marketValue: { amount: '3845.00', currency: 'BRL' },
      unrealizedGainLoss: { amount: '345.00', currency: 'BRL' },
      unrealizedGainLossPercent: '9.86',
      status: 'VALUED',
    };

    // Seed fundamentals cache with unavailable/null data for GOOGL
    queryClient.setQueryData(['asset-fundamentals', 'GOOGL'], {
      ticker: 'GOOGL',
      fundamentals: {
        ticker: 'GOOGL',
        priceEarnings: null,
        priceToBook: null,
        dividendYield: null,
        returnOnEquity: null,
        marketCap: null,
      },
      source: {
        provider: 'BRAPI',
        status: 'UNAVAILABLE',
        asOf: '2026-11-24T12:00:00Z',
      },
    });

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <PositionDetailModal
          isOpen={true}
          onClose={() => {}}
          position={petr4Position}
          totalMarketValue="50000.00"
          portfolioId="00000000-0000-4000-8000-000000000002"
        />
      </QueryClientProvider>,
    );

    // Domestic asset quote source remains BRAPI
    expect(html).toContain('Fonte da cotação: BRAPI');
  });
});
