import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CopyTickerButton } from '../../apps/atlas-app/src/components/ui/CopyTickerButton';
import { PositionsTable } from '../../apps/atlas-app/src/features/portfolio/components/PositionsTable';
import { QuotesTable } from '../../apps/atlas-app/src/features/market/components/QuotesTable';
import { PositionDetailModal } from '../../apps/atlas-app/src/features/portfolio/components/PositionDetailModal';
import { sanitizeExportFileName, buildExportFileName } from '../../apps/atlas-app/src/features/portfolio/export-utils';
import type { PositionValuationDto } from '../../apps/atlas-app/src/features/portfolio/types';

describe('PROJECT ATLAS — APP-19D: Desktop UX Integration (Excel Export, Fundamentals UI & Quick Ticker Copy)', () => {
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
    assetId: 'asset-petr4-uuid',
    accountId: 'acc-1',
    ticker: 'PETR4',
    assetType: 'STOCK',
    quantity: '100',
    currency: 'BRL',
    totalCost: { amount: '3500.00', currency: 'BRL' },
    averageCost: { amount: '35.00', currency: 'BRL' },
    costBasisStatus: 'KNOWN',
    quote: {
      assetId: 'asset-petr4-uuid',
      price: '38.50',
      currency: 'BRL',
      asOf: '2026-11-16',
      receivedAt: '2026-11-16T10:00:00Z',
      source: 'BRAPI EOD',
      status: 'AVAILABLE',
      freshness: 'FRESH',
      providerSymbol: 'PETR4',
    },
    marketValue: { amount: '3850.00', currency: 'BRL' },
    unrealizedGainLoss: { amount: '350.00', currency: 'BRL' },
    unrealizedGainLossPercent: '10.00',
    status: 'VALUED',
    quoteFreshness: 'FRESH',
    quoteStatus: 'AVAILABLE',
  };

  describe('1. Quick Ticker Copy Component', () => {
    it('renders CopyTickerButton with accessible aria-label, testid, and title', () => {
      const html = renderToString(<CopyTickerButton ticker="PETR4" />);
      expect(html).toContain('data-testid="copy-ticker-PETR4"');
      expect(html).toContain('aria-label="Copiar ticker PETR4"');
      expect(html).toContain('title="Copiar PETR4"');
      expect(html).toContain('data-testid="copy-ticker-icon"');
    });

    it('renders CopyTickerButton in PositionsTable next to ticker in desktop and mobile view', () => {
      const html = renderToString(
        <PositionsTable
          positions={[mockPosition]}
          portfolioId="port-1"
          portfolioName="Carteira Principal"
        />
      );
      expect(html).toContain('data-testid="copy-ticker-PETR4"');
      expect(html).toContain('PETR4');
    });

    it('renders CopyTickerButton in QuotesTable next to ticker in desktop and mobile view', () => {
      const html = renderToString(
        <QuotesTable
          positions={[mockPosition]}
          isConfigured={true}
        />
      );
      expect(html).toContain('data-testid="copy-ticker-PETR4"');
      expect(html).toContain('PETR4');
    });
  });

  describe('2. Excel Export UI & Utilities', () => {
    it('sanitizes export file names safely and removes forbidden filesystem characters', () => {
      expect(sanitizeExportFileName('Carteira: Nova / 2026? *')).toBe('Carteira Nova  2026');
      expect(sanitizeExportFileName(null)).toBe('Carteira');
      expect(sanitizeExportFileName('   ')).toBe('Carteira');
      expect(sanitizeExportFileName('Minha Carteira')).toBe('Minha Carteira');
    });

    it('builds canonical export filename according to the pattern Atlas_Posicoes_[Name]_[YYYY-MM-DD].xlsx', () => {
      const filename = buildExportFileName('Carteira Dividendos', '2026-11-16');
      expect(filename).toBe('Atlas_Posicoes_Carteira_Dividendos_2026-11-16.xlsx');
    });

    it('renders Exportar para Excel button in PositionsTable when portfolioId and positions exist', () => {
      const html = renderToString(
        <PositionsTable
          positions={[mockPosition]}
          portfolioId="portfolio-uuid-123"
          portfolioName="Ações Brasil"
        />
      );
      expect(html).toContain('data-testid="export-excel-button"');
      expect(html).toContain('Exportar para Excel');
    });

    it('does NOT render Exportar para Excel button if portfolioId is not provided', () => {
      const html = renderToString(
        <PositionsTable
          positions={[mockPosition]}
        />
      );
      expect(html).not.toContain('data-testid="export-excel-button"');
    });
  });

  describe('3. Fundamentals UI in PositionDetailModal', () => {
    it('renders CopyTickerButton in PositionDetailModal title area', () => {
      const html = renderToString(
        <QueryClientProvider client={queryClient}>
          <PositionDetailModal
            position={mockPosition}
            isOpen={true}
            onClose={() => {}}
          />
        </QueryClientProvider>
      );
      expect(html).toContain('data-testid="copy-ticker-PETR4"');
    });

    it('renders Indicadores Fundamentalistas section with honest nulls (—) when data is pending or unavailable', () => {
      const html = renderToString(
        <QueryClientProvider client={queryClient}>
          <PositionDetailModal
            position={mockPosition}
            isOpen={true}
            onClose={() => {}}
          />
        </QueryClientProvider>
      );
      expect(html).toContain('data-testid="fundamentals-section"');
      expect(html).toContain('Indicadores Fundamentalistas');
      expect(html).toContain('data-testid="fundamental-pl"');
      expect(html).toContain('data-testid="fundamental-pvp"');
      expect(html).toContain('data-testid="fundamental-dy"');
      expect(html).toContain('data-testid="fundamental-roe"');
      expect(html).toContain('data-testid="fundamental-market-cap"');
      // No recommendations or qualitative opinions
      expect(html).not.toContain('barato');
      expect(html).not.toContain('caro');
      expect(html).not.toContain('score');
      expect(html).not.toContain('preço-alvo');
    });

    it('renders formatted fundamental indicators and FRESH provenance badge when data is populated in cache', () => {
      queryClient.setQueryData(['asset-fundamentals', 'PETR4'], {
        ticker: 'PETR4',
        fundamentals: {
          ticker: 'PETR4',
          priceEarnings: '5.82',
          priceToBook: '1.21',
          dividendYield: '12.40',
          returnOnEquity: '21.50',
          marketCap: '450000000000',
        },
        source: {
          provider: 'BRAPI',
          status: 'FRESH',
          asOf: '2026-11-16T10:00:00Z',
        },
      });

      const html = renderToString(
        <QueryClientProvider client={queryClient}>
          <PositionDetailModal
            position={mockPosition}
            isOpen={true}
            onClose={() => {}}
          />
        </QueryClientProvider>
      );

      expect(html).toContain('PROVEDOR (BRAPI)');
      expect(html).toContain('5,82');
      expect(html).toContain('1,21');
      expect(html).toContain('12,40%');
      expect(html).toContain('21,50%');
      expect(html).toContain('R$ 450,00 B');
    });

    it('renders CACHED status badge appropriately', () => {
      queryClient.setQueryData(['asset-fundamentals', 'PETR4'], {
        ticker: 'PETR4',
        fundamentals: {
          ticker: 'PETR4',
          priceEarnings: '5.82',
          priceToBook: null,
          dividendYield: null,
          returnOnEquity: null,
          marketCap: null,
        },
        source: {
          provider: 'BRAPI',
          status: 'CACHED',
          asOf: '2026-11-16T09:00:00Z',
          cachedAt: '2026-11-16T09:00:00Z',
        },
      });

      const html = renderToString(
        <QueryClientProvider client={queryClient}>
          <PositionDetailModal
            position={mockPosition}
            isOpen={true}
            onClose={() => {}}
          />
        </QueryClientProvider>
      );

      expect(html).toContain('CACHE ATIVO');
      expect(html).toContain('5,82');
      // Missing fields render honest dash
      expect(html).toContain('—');
    });

    it('renders STALE status badge when serving degraded cache', () => {
      queryClient.setQueryData(['asset-fundamentals', 'PETR4'], {
        ticker: 'PETR4',
        fundamentals: {
          ticker: 'PETR4',
          priceEarnings: null,
          priceToBook: null,
          dividendYield: null,
          returnOnEquity: null,
          marketCap: null,
        },
        source: {
          provider: 'BRAPI',
          status: 'STALE',
          asOf: '2026-11-10T09:00:00Z',
          isFallback: true,
        },
      });

      const html = renderToString(
        <QueryClientProvider client={queryClient}>
          <PositionDetailModal
            position={mockPosition}
            isOpen={true}
            onClose={() => {}}
          />
        </QueryClientProvider>
      );

      expect(html).toContain('CACHE D-1+');
    });
  });
});
