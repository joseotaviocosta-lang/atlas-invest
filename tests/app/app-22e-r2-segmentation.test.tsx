import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { OpportunityRadarSection } from '../../apps/atlas-app/src/features/portfolio/components/OpportunityRadarSection';
import { PortfolioNewsInbox } from '../../apps/atlas-app/src/features/portfolio/components/PortfolioNewsInbox';
import type {
  OpportunityRadarItemDto,
  OpportunityRadarResponseDto,
  PortfolioNewsInboxResponseDto,
} from '../../apps/atlas-app/src/features/portfolio/types';

const portfolioId = '00000000-0000-4000-8000-000000000002';

function stockItem(ticker: string): OpportunityRadarItemDto {
  return {
    ticker,
    name: `${ticker} Company`,
    assetId: `asset-${ticker}`,
    assetType: 'STOCK',
    currentPrice: '28.00',
    dailyChangePercent: 0.5,
    portfolioWeight: 4.0,
    portfolioQuantity: '100',
    marketValue: '2800.00',
    score: 80,
    confidence: 'HIGH',
    components: {
      portfolioFit: 85,
      valuation: 80,
      momentum: 75,
      priceOpportunity: 70,
      news: 65,
      outlook: 80,
    },
    positives: ['Valuation atrativo'],
    risks: [],
    news: [],
    dataFreshness: 'FRESH',
    updatedAt: '2026-11-18T09:00:00.000Z',
  };
}

function fiiItem(ticker: string): OpportunityRadarItemDto {
  return {
    ...stockItem(ticker),
    assetId: `asset-${ticker}`,
    name: `${ticker} Fundo`,
    assetType: 'FII',
    currentPrice: '160.00',
    portfolioWeight: 5.0,
    portfolioQuantity: '50',
    marketValue: '8000.00',
    score: 82,
  };
}

const mixedResponse: OpportunityRadarResponseDto = {
  portfolioId,
  analysisDate: '2026-11-18',
  updatedAt: '2026-11-18T09:00:00.000Z',
  modelVersion: 'opportunity-v2.3.1',
  totalEligible: 5,
  totalRanked: 5,
  items: [
    fiiItem('HGLG11'),
    stockItem('PETR4'),
    fiiItem('MXRF11'),
    stockItem('BBAS3'),
    stockItem('ITSA4'),
  ],
  stockItems: [stockItem('PETR4'), stockItem('BBAS3'), stockItem('ITSA4')],
  stockCoveragePercent: 90,
  totalStockEligible: 3,
  totalStockRanked: 3,
  fiiItems: [fiiItem('HGLG11'), fiiItem('MXRF11')],
  fiiCoveragePercent: 100,
  totalFiiEligible: 2,
  totalFiiRanked: 2,
  lowConfidenceItems: [],
  allEvaluatedItems: [],
  overallCoveragePercent: 94,
  disclaimer: 'Radar informativo.',
};

describe('APP-22E-R2: radar segmentation Geral | Ações | FIIs', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(() => {
    queryClient.clear();
  });

  function render(initialTab?: 'general' | 'stocks' | 'fii') {
    return renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <OpportunityRadarSection portfolioId={portfolioId} initialTab={initialTab} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('renders Geral | Ações | FIIs segmented control with Geral default', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], { data: mixedResponse });
    const html = render();

    expect(html).toContain('data-testid="radar-tab-general"');
    expect(html).toContain('data-testid="radar-tab-stocks"');
    expect(html).toContain('data-testid="radar-tab-fii"');
    expect(html).toContain('>Geral<');
    expect(html).toContain('>Ações<');
    expect(html).toContain('>FIIs<');
    expect(html).toContain('Cobertura: 94%');
    // Geral mixes classes in engine order.
    expect(html).toContain('HGLG11');
    expect(html).toContain('PETR4');
    expect(html).toContain('id="tab-radar-general" aria-selected="true"');
  });

  it('Ações view shows only canonical STOCK items with class coverage', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], { data: mixedResponse });
    const html = render('stocks');

    expect(html).toContain('id="tab-radar-stocks" aria-selected="true"');
    expect(html).toContain('id="tab-radar-general" aria-selected="false"');
    expect(html).toContain('Cobertura Ações: 90%');
    expect(html).toContain('PETR4');
    expect(html).toContain('BBAS3');
    expect(html).toContain('ITSA4');
    expect(html).not.toContain('HGLG11');
    expect(html).not.toContain('MXRF11');
  });

  it('FIIs view shows only canonical FII items with class coverage', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], { data: mixedResponse });
    const html = render('fii');

    expect(html).toContain('id="tab-radar-fii" aria-selected="true"');
    expect(html).toContain('Cobertura FIIs: 100%');
    expect(html).toContain('HGLG11');
    expect(html).toContain('MXRF11');
    expect(html).not.toContain('PETR4');
    expect(html).not.toContain('BBAS3');
  });

  it('Ações empty state uses class-specific copy (below floor)', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], {
      data: {
        ...mixedResponse,
        stockItems: [],
        totalStockRanked: 0,
        totalStockEligible: 3,
      },
    });
    const html = render('stocks');

    expect(html).toContain('Nenhuma ação destacada hoje');
    expect(html).toContain(
      'As ações monitoradas ainda não atingiram os critérios mínimos de análise.',
    );
  });

  it('FIIs empty state uses class-specific copy (below floor)', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], {
      data: {
        ...mixedResponse,
        fiiItems: [],
        totalFiiRanked: 0,
        totalFiiEligible: 2,
      },
    });
    const html = render('fii');

    expect(html).toContain('Nenhum FII destacado hoje');
    expect(html).toContain(
      'Os FIIs monitorados ainda não atingiram os critérios mínimos de análise.',
    );
  });

  it('Ações no-data state is distinct from below-floor state', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], {
      data: {
        ...mixedResponse,
        stockItems: [],
        totalStockRanked: 0,
        totalStockEligible: 0,
      },
    });
    const html = render('stocks');

    expect(html).toContain('Sem dados suficientes para as Ações');
    expect(html).toContain('Nenhuma ação da carteira possui cotação utilizável no momento.');
  });

  it('selected tab is local state: rendering with initialTab stocks keeps Ações selected', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], { data: mixedResponse });
    const html = render('stocks');

    // Refresh only recomputes the engine result; it never resets activeTab,
    // so the Ações selection survives "Atualizar análise".
    expect(html).toContain('id="tab-radar-stocks" aria-selected="true"');
    expect(html).toContain('TOP 3');
  });

  it('news inbox uses the same pt-BR terminology (Ações | FIIs), never Stocks', () => {
    const inbox: PortfolioNewsInboxResponseDto = {
      events: [],
      totalEvents: 0,
      byAssetCount: {},
      metrics: {
        breakingCount: 0,
        recentCount: 0,
        officialCount: 0,
        highImportanceCount: 0,
        totalAuditedAssets: 0,
        assetsWithNews: 0,
        assetsWithoutNews: 0,
        providerStatus: {
          brapiNewsAvailable: false,
          brapiNewsStatus: 'BRAPI_NEWS_PRO_UNAVAILABLE',
          fallbackActive: false,
          providersUsed: [],
        },
      },
      asOf: '2026-11-18T12:00:00.000Z',
    };
    queryClient.setQueryData(['portfolio-news', portfolioId], { data: inbox });

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <PortfolioNewsInbox portfolioId={portfolioId} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(html).toContain('>Ações<');
    expect(html).toContain('>FIIs<');
    expect(html).not.toContain('>Stocks<');
  });
});
