import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PerformanceSection } from '../../apps/atlas-app/src/features/portfolio/components/PerformanceSection';
import * as hooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as portfolioProvider from '../../apps/atlas-app/src/providers/PortfolioProvider';
import type { ForeignPortfolioPerformanceHistoryResponse } from '../../apps/atlas-app/src/features/portfolio/types';

describe('PROJECT ATLAS — APP-23C-R4A-R15-HOTFIX-01: Desktop Entrypoint & Resilient Rendering', () => {
  const mockHistoryData: ForeignPortfolioPerformanceHistoryResponse = {
    data: {
      portfolioId: '00000000-0000-4000-8000-000000000002',
      currency: 'USD',
      period: 'INCEPTION',
      startDate: '2021-01-08',
      endDate: '2026-11-24',
      asOf: '2026-11-24',
      account: {
        id: 'acc-avenue-uuid',
        name: 'Avenue Securities',
        label: 'Conta Internacional (USD)',
        currency: 'USD',
      },
      confidence: {
        status: 'PARTIAL',
        warning: 'Atenção: A carteira possui 2 posição(ões) com histórico documental parcial (XP (Faltam 9.2600), DIS (Faltam 1.29000)).',
        taxDisclaimer: 'Cálculos em moeda nativa (USD). Não constitui apuração fiscal brasileira (DARF/Carnê-Leão).',
        safeCopy: 'Resultado temporal estritamente read-only derivado do ledger e cotações. Nenhum evento ou transação foi sintetizado.',
        positionsCount: 7,
        completeCount: 5,
        partialCount: 2,
        partialAssets: ['XP (Faltam 9.2600)', 'DIS (Faltam 1.29000)'],
      },
      methodology: {
        primaryMetricLabel: 'Resultado conhecido no período',
        twrStatus: 'PARTIALLY_SUPPORTED',
        twrRate: '11.58',
        twrReason: 'Devido a gaps documentais históricos em XP e DIS, taxas compostas TWR e XIRR são mantidas como estimadas/parciais.',
        xirrStatus: 'PARTIALLY_SUPPORTED',
        xirrRate: null,
        xirrReason: 'XIRR anualizado requer histórico completo.',
        corporateActionPolicy: 'Ações corporativas (como o Stock Split 20:1 de GOOGL) são tratadas com neutralidade financeira.',
        taxPolicy: 'Impostos retidos no exterior são deduzidos diretamente dos proventos.',
      },
      totals: {
        currency: 'USD',
        startingMarketValue: '0.00',
        endingMarketValue: '1791.56',
        netContributions: '1605.65',
        realizedGainLoss: '0.00',
        unrealizedGainLoss: '185.91',
        unrealizedGainLossPercent: '11.58',
        grossIncome: '0.40',
        foreignWithholding: '0.12',
        netIncome: '0.28',
        knownResult: '186.19',
        knownResultPercent: '11.60',
      },
      events: [
        {
          id: 'ev-1',
          date: '2021-01-08',
          type: 'BUY',
          ticker: 'XP',
          name: 'XP Inc. Class A',
          quantity: '14',
          unitPrice: '38.50',
          grossAmount: '539.00',
          foreignWithholding: null,
          netAmount: '539.00',
          splitRatio: null,
          impact: 'CONTRIBUTION',
          notes: 'Compra de 14 XP a 38.50 USD',
        },
      ],
      points: [
        {
          date: '2021-01-08',
          marketValue: '539.00',
          costBasis: '539.00',
          cumulativeContributions: '539.00',
          cumulativeNetIncome: '0.00',
          knownResult: '0.00',
          confidence: 'PARTIAL',
        },
      ],
    },
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders ForeignPerformanceHistorySection inside PerformanceSection when domestic performance succeeds', () => {
    vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
      portfolios: [],
      selectedPortfolio: { id: '00000000-0000-4000-8000-000000000002', name: 'Carteira Principal' } as any,
      selectedPortfolioId: '00000000-0000-4000-8000-000000000002',
      setSelectedPortfolioId: vi.fn(),
      isLoadingPortfolios: false,
      isErrorPortfolios: false,
      refetchPortfolios: vi.fn(),
    });

    vi.spyOn(hooks, 'usePortfolioPerformance').mockReturnValue({
      data: {
        data: {
          currencies: {
            BRL: {
              twr: '12.50',
              xirr: '11.80',
              benchmark: { return: '10.00' },
              differencePercentagePoints: '2.50',
            },
          },
        },
      } as any,
      isLoading: false,
      isError: false,
    } as any);

    vi.spyOn(hooks, 'usePortfolioPerformanceSeries').mockReturnValue({
      data: { data: { currencies: [] } } as any,
      isLoading: false,
      isError: false,
    } as any);

    vi.spyOn(hooks, 'useForeignPerformanceHistory').mockReturnValue({
      data: mockHistoryData,
      isLoading: false,
      isError: false,
    } as any);

    const queryClient = new QueryClient();
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <PerformanceSection portfolioId="00000000-0000-4000-8000-000000000002" />
      </QueryClientProvider>
    );

    // Domestic section rendered
    expect(html).toContain('Evolução Acumulada');
    expect(html).toContain('Retorno Ponderado (TWR)');

    // Foreign History section rendered in Rentabilidade tab
    expect(html).toContain('Histórico Internacional &amp; Retorno por Período (USD)');
    expect(html).toContain('foreign-performance-history-section');
    expect(html).toContain('Resultado conhecido no período');
    expect(html).toContain('Avenue Securities');
  });

  it('renders ForeignPerformanceHistorySection inside PerformanceSection EVEN IF domestic performance fails/is empty', () => {
    vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
      portfolios: [],
      selectedPortfolio: { id: '00000000-0000-4000-8000-000000000002', name: 'Carteira Principal' } as any,
      selectedPortfolioId: '00000000-0000-4000-8000-000000000002',
      setSelectedPortfolioId: vi.fn(),
      isLoadingPortfolios: false,
      isErrorPortfolios: false,
      refetchPortfolios: vi.fn(),
    });

    // Domestic performance in error/empty state
    vi.spyOn(hooks, 'usePortfolioPerformance').mockReturnValue({
      data: null,
      isLoading: false,
      isError: true,
    } as any);

    vi.spyOn(hooks, 'usePortfolioPerformanceSeries').mockReturnValue({
      data: null,
      isLoading: false,
      isError: true,
    } as any);

    vi.spyOn(hooks, 'useForeignPerformanceHistory').mockReturnValue({
      data: mockHistoryData,
      isLoading: false,
      isError: false,
    } as any);

    const queryClient = new QueryClient();
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <PerformanceSection portfolioId="00000000-0000-4000-8000-000000000002" />
      </QueryClientProvider>
    );

    // Domestic error displayed
    expect(html).toContain('Rentabilidade Indisponível');

    // Foreign Performance History is NOT hidden or unmounted
    expect(html).toContain('Histórico Internacional &amp; Retorno por Período (USD)');
    expect(html).toContain('foreign-performance-history-section');
    expect(html).toContain('Resultado conhecido no período');
  });

  it('falls back seamlessly to context selectedPortfolioId when portfolioId prop is omitted', () => {
    vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
      portfolios: [],
      selectedPortfolio: { id: '00000000-0000-4000-8000-000000000002', name: 'Carteira Principal' } as any,
      selectedPortfolioId: '00000000-0000-4000-8000-000000000002',
      setSelectedPortfolioId: vi.fn(),
      isLoadingPortfolios: false,
      isErrorPortfolios: false,
      refetchPortfolios: vi.fn(),
    });

    vi.spyOn(hooks, 'usePortfolioPerformance').mockReturnValue({
      data: null,
      isLoading: false,
      isError: false,
    } as any);
    vi.spyOn(hooks, 'usePortfolioPerformanceSeries').mockReturnValue({
      data: null,
      isLoading: false,
      isError: false,
    } as any);

    vi.spyOn(hooks, 'useForeignPerformanceHistory').mockReturnValue({
      data: mockHistoryData,
      isLoading: false,
      isError: false,
    } as any);

    const queryClient = new QueryClient();
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <PerformanceSection />
      </QueryClientProvider>
    );

    expect(html).toContain('Histórico Internacional &amp; Retorno por Período (USD)');
  });
});
