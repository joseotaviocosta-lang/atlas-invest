import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ForeignPerformanceSection } from '../../apps/atlas-app/src/features/portfolio/components/ForeignPerformanceSection';
import * as hooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import type { ForeignPortfolioPerformanceResponse } from '../../apps/atlas-app/src/features/portfolio/types';

describe('PROJECT ATLAS — APP-23C-R4A-R14: Foreign Performance Desktop UI Component', () => {
  const mockPerformanceData: ForeignPortfolioPerformanceResponse = {
    data: {
      portfolioId: '00000000-0000-4000-8000-000000000002',
      currency: 'USD',
      asOf: '2026-11-20T18:00:00Z',
      period: 'Desde o início',
      account: {
        id: 'acc-avenue-uuid',
        name: 'Avenue Securities LLC',
        label: 'Conta Internacional (Avenue)',
        currency: 'USD',
      },
      confidence: {
        status: 'PARTIAL',
        warning: 'Desempenho histórico parcial: XP e DIS possuem histórico documental incompleto.',
        taxDisclaimer:
          'Tributação internacional não aplicável nesta visualização (valores brutos/líquidos em moeda nativa USD sem conversão para BRL e sem apuração de impostos brasileiros).',
        safeCopy: 'Desempenho conhecido com base no histórico atualmente disponível. XP e DIS possuem cotas pendentes de comprovação documental primária.',
        positionsCount: 7,
        completeCount: 5,
        partialCount: 2,
      },
      totals: {
        currency: 'USD',
        marketValue: '1701.62',
        costBasis: '1601.00',
        unrealizedGainLoss: '100.62',
        unrealizedGainLossPercent: '6.28',
        realizedGainLoss: '0.00',
        grossIncome: '0.40',
        foreignWithholding: '0.12',
        netIncome: '0.28',
        totalReturn: '100.90',
        totalReturnPercent: '6.30',
      },
      corporateActions: [
        {
          ticker: 'GOOGL',
          type: 'SPLIT',
          ratio: '20:1',
          tradeDate: '2022-07-18',
          notes:
            'Desdobramento 20:1 ajustou quantidade de 0.06251 para 1.2502. Custo total preservado (USD 152.60). Zero efeito caixa, zero provento, zero ganho realizado.',
        },
      ],
      positions: [
        {
          assetId: 'asset-stne',
          ticker: 'STNE',
          name: 'StoneCo Ltd.',
          exchange: 'NASDAQ',
          currency: 'USD',
          quantity: '5.13513',
          averageCost: '35.4869',
          costBasis: '182.23',
          currentPrice: '12.50',
          marketValue: '64.19',
          unrealizedGainLoss: '-118.04',
          unrealizedGainLossPercent: '-64.78',
          realizedGainLoss: '0.00',
          grossIncome: '0.00',
          foreignWithholding: '0.00',
          netIncome: '0.00',
          totalReturn: '-118.04',
          totalReturnPercent: '-64.78',
          quoteSource: 'Yahoo Finance',
          quoteStatus: 'FRESH',
          quoteDate: '2026-11-20',
          hasCorporateAction: false,
          corporateActionSummary: null,
          confidence: 'COMPLETE',
          documentaryStatus: 'RECONCILED',
          documentaryGap: null,
          notes: 'Posição integralmente reconciliada com evidência documental.',
        },
        {
          assetId: 'asset-brkb',
          ticker: 'BRKB',
          name: 'Berkshire Hathaway Inc. Class B',
          exchange: 'NYSE',
          currency: 'USD',
          quantity: '0.9432',
          averageCost: '233.6803',
          costBasis: '220.41',
          currentPrice: '450.00',
          marketValue: '424.44',
          unrealizedGainLoss: '204.03',
          unrealizedGainLossPercent: '92.57',
          realizedGainLoss: '0.00',
          grossIncome: '0.00',
          foreignWithholding: '0.00',
          netIncome: '0.00',
          totalReturn: '204.03',
          totalReturnPercent: '92.57',
          quoteSource: 'Yahoo Finance',
          quoteStatus: 'FRESH',
          quoteDate: '2026-11-20',
          hasCorporateAction: false,
          corporateActionSummary: null,
          confidence: 'COMPLETE',
          documentaryStatus: 'RECONCILED',
          documentaryGap: null,
          notes: 'Posição integralmente reconciliada com evidência documental.',
        },
        {
          assetId: 'asset-crm',
          ticker: 'CRM',
          name: 'Salesforce, Inc.',
          exchange: 'NYSE',
          currency: 'USD',
          quantity: '0.9173',
          averageCost: '218.5752',
          costBasis: '200.50',
          currentPrice: '320.00',
          marketValue: '293.54',
          unrealizedGainLoss: '93.04',
          unrealizedGainLossPercent: '46.40',
          realizedGainLoss: '0.00',
          grossIncome: '0.40',
          foreignWithholding: '0.12',
          netIncome: '0.28',
          totalReturn: '93.32',
          totalReturnPercent: '46.54',
          quoteSource: 'Yahoo Finance',
          quoteStatus: 'FRESH',
          quoteDate: '2026-11-20',
          hasCorporateAction: false,
          corporateActionSummary: null,
          confidence: 'COMPLETE',
          documentaryStatus: 'RECONCILED',
          documentaryGap: null,
          notes: 'Posição integralmente reconciliada com evidência documental.',
        },
        {
          assetId: 'asset-jnj',
          ticker: 'JNJ',
          name: 'Johnson & Johnson',
          exchange: 'NYSE',
          currency: 'USD',
          quantity: '1.2664',
          averageCost: '158.3045',
          costBasis: '200.48',
          currentPrice: '160.00',
          marketValue: '202.62',
          unrealizedGainLoss: '2.14',
          unrealizedGainLossPercent: '1.07',
          realizedGainLoss: '0.00',
          grossIncome: '0.00',
          foreignWithholding: '0.00',
          netIncome: '0.00',
          totalReturn: '2.14',
          totalReturnPercent: '1.07',
          quoteSource: 'Yahoo Finance',
          quoteStatus: 'FRESH',
          quoteDate: '2026-11-20',
          hasCorporateAction: false,
          corporateActionSummary: null,
          confidence: 'COMPLETE',
          documentaryStatus: 'RECONCILED',
          documentaryGap: null,
          notes: 'Posição integralmente reconciliada com evidência documental.',
        },
        {
          assetId: 'asset-googl',
          ticker: 'GOOGL',
          name: 'Alphabet Inc. Class A',
          exchange: 'NASDAQ',
          currency: 'USD',
          quantity: '1.2502',
          averageCost: '122.0618',
          costBasis: '152.60',
          currentPrice: '180.00',
          marketValue: '225.04',
          unrealizedGainLoss: '72.44',
          unrealizedGainLossPercent: '47.47',
          realizedGainLoss: '0.00',
          grossIncome: '0.00',
          foreignWithholding: '0.00',
          netIncome: '0.00',
          totalReturn: '72.44',
          totalReturnPercent: '47.47',
          quoteSource: 'Yahoo Finance',
          quoteStatus: 'FRESH',
          quoteDate: '2026-11-20',
          hasCorporateAction: true,
          corporateActionSummary: 'Desdobramento (Split) 20:1 em 2022-07-18 — Custo total preservado, sem efeito em caixa ou proventos.',
          confidence: 'COMPLETE',
          documentaryStatus: 'RECONCILED',
          documentaryGap: null,
          notes: 'Posição integralmente reconciliada com evidência documental.',
        },
        {
          assetId: 'asset-xp',
          ticker: 'XP',
          name: 'XP Inc. Class A',
          exchange: 'NASDAQ',
          currency: 'USD',
          quantity: '14.0854',
          averageCost: '38.6065',
          costBasis: '543.79',
          currentPrice: '18.00',
          marketValue: '253.54',
          unrealizedGainLoss: '-290.25',
          unrealizedGainLossPercent: '-53.38',
          realizedGainLoss: '0.00',
          grossIncome: '0.00',
          foreignWithholding: '0.00',
          netIncome: '0.00',
          totalReturn: '-290.25',
          totalReturnPercent: '-53.38',
          quoteSource: 'Yahoo Finance',
          quoteStatus: 'FRESH',
          quoteDate: '2026-11-20',
          hasCorporateAction: false,
          corporateActionSummary: null,
          confidence: 'PARTIAL',
          documentaryStatus: 'PARTIALLY_RECONSTRUCTED',
          documentaryGap: 'Faltam 9.2600',
          notes: 'Reconstrução parcial: faltam documentos históricos (9.2600 cotas sem suporte documental). Desempenho calculado sobre histórico conhecido.',
        },
        {
          assetId: 'asset-dis',
          ticker: 'DIS',
          name: 'The Walt Disney Company',
          exchange: 'NYSE',
          currency: 'USD',
          quantity: '0.56561',
          averageCost: '178.5679',
          costBasis: '101.00',
          currentPrice: '115.00',
          marketValue: '65.05',
          unrealizedGainLoss: '-35.95',
          unrealizedGainLossPercent: '-35.59',
          realizedGainLoss: '0.00',
          grossIncome: '0.00',
          foreignWithholding: '0.00',
          netIncome: '0.00',
          totalReturn: '-35.95',
          totalReturnPercent: '-35.59',
          quoteSource: 'Yahoo Finance',
          quoteStatus: 'FRESH',
          quoteDate: '2026-11-20',
          hasCorporateAction: false,
          corporateActionSummary: null,
          confidence: 'PARTIAL',
          documentaryStatus: 'PARTIALLY_RECONSTRUCTED',
          documentaryGap: 'Faltam 1.29000',
          notes: 'Reconstrução parcial: faltam documentos históricos (1.29000 cotas sem suporte documental). Desempenho calculado sobre histórico conhecido.',
        },
      ],
    },
  };

  const renderComponent = () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    vi.spyOn(hooks, 'useForeignPerformance').mockReturnValue({
      data: mockPerformanceData,
      isLoading: false,
      isError: false,
    } as never);

    return renderToString(
      <QueryClientProvider client={queryClient}>
        <ForeignPerformanceSection portfolioId="00000000-0000-4000-8000-000000000002" />
      </QueryClientProvider>,
    );
  };

  it('renders section title and currency metadata', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-section"');
    expect(html).toContain('Desempenho Internacional (USD)');
    expect(html).toContain('Conta Internacional (Avenue)');
    expect(html).toContain('Moeda Nativa USD');
  });

  it('renders partial confidence badge and documentary warning banner', () => {
    const html = renderComponent();
    expect(html).toContain('Histórico Parcial (5 de 7 Reconciliados)');
    expect(html).toContain('data-testid="foreign-performance-documentary-warning"');
    expect(html).toContain('XP e DIS possuem histórico documental incompleto');
  });

  it('renders tax boundary disclaimer', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-tax-disclaimer"');
    expect(html).toContain('Tributação internacional não aplicável');
  });

  it('renders summary stat cards in USD', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-summary-cards"');
    expect(html).toContain('Valor de Mercado');
    expect(html).toContain('USD 1.701,62');
    expect(html).toContain('Custo de Aquisição');
    expect(html).toContain('USD 1.601,00');
    expect(html).toContain('Resultado Não Realizado');
    expect(html).toContain('USD 100,62');
    expect(html).toContain('Proventos Brutos');
    expect(html).toContain('USD 0,40');
    expect(html).toContain('Retenção no Exterior');
    expect(html).toContain('USD 0,12');
    expect(html).toContain('Proventos Líquidos');
    expect(html).toContain('USD 0,28');
    expect(html).toContain('Retorno Total Conhecido');
    expect(html).toContain('USD 100,90');
  });

  it('renders corporate actions list for GOOGL split', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-corporate-actions"');
    expect(html).toContain('GOOGL');
    expect(html).toContain('SPLIT (20:1)');
    expect(html).toContain('Custo total preservado');
  });

  it('renders performance table with all 7 assets and Yahoo Finance quotes', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-table"');

    const tickers = ['STNE', 'BRKB', 'CRM', 'JNJ', 'GOOGL', 'XP', 'DIS'];
    for (const ticker of tickers) {
      expect(html).toContain(`data-testid="foreign-performance-row-${ticker}"`);
    }

    // Provider provenance
    expect(html).toContain('Yahoo Finance');

    // CRM dividend breakdown
    expect(html).toContain('Líq: USD 0,28');
    expect(html).toContain('B: USD 0,40 | Ret: USD 0,12');

    // Documentary gaps for XP and DIS
    expect(html).toContain('Faltam 9.2600');
    expect(html).toContain('Faltam 1.29000');

    // Confidence badges
    expect(html).toContain('data-testid="confidence-badge-GOOGL"');
    expect(html).toContain('data-testid="confidence-badge-XP"');
    expect(html).toContain('Completo');
    expect(html).toContain('Parcial');
  });
});
