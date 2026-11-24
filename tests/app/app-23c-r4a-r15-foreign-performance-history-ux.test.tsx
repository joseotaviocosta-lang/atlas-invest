import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ForeignPerformanceHistorySection } from '../../apps/atlas-app/src/features/portfolio/components/ForeignPerformanceHistorySection';
import * as hooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import type { ForeignPortfolioPerformanceHistoryResponse } from '../../apps/atlas-app/src/features/portfolio/types';

describe('PROJECT ATLAS — APP-23C-R4A-R15: Foreign Performance History Desktop UI Component', () => {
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
        corporateActionPolicy: 'Ações corporativas (como o Stock Split 20:1 de GOOGL em 2022-07-18) são tratadas com neutralidade financeira: ajustam apenas a quantidade e preço médio unitário, mantendo o custo total e o resultado temporal estritamente inalterados.',
        taxPolicy: 'Impostos retidos no exterior (ex: 30% em dividendos de CRM) são deduzidos diretamente dos proventos, refletindo o caixa líquido recebido em USD.',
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
        {
          id: 'ev-2',
          date: '2022-07-18',
          type: 'SPLIT',
          ticker: 'GOOGL',
          name: 'Alphabet Inc. Class A',
          quantity: null,
          unitPrice: null,
          grossAmount: null,
          foreignWithholding: null,
          netAmount: null,
          splitRatio: '20:1',
          impact: 'NEUTRAL_ADJUSTMENT',
          notes: 'Desdobramento 20:1 de GOOGL. Neutro no caixa e retorno financeiro.',
        },
        {
          id: 'ev-3',
          date: '2026-09-10',
          type: 'DIVIDEND',
          ticker: 'CRM',
          name: 'Salesforce, Inc.',
          quantity: null,
          unitPrice: null,
          grossAmount: '0.40',
          foreignWithholding: '0.12',
          netAmount: '0.28',
          splitRatio: null,
          impact: 'INCOME',
          notes: 'Provento em USD: Bruto $0.40, Retenção exterior $0.12, Líquido $0.28',
        },
      ],
      series: [
        {
          date: '2021-01-08',
          marketValue: '0.00',
          costBasis: '0.00',
          cumulativeContributions: '0.00',
          cumulativeNetIncome: '0.00',
          knownResult: '0.00',
          confidence: 'PARTIAL',
        },
      ],
    },
  };

  function renderComponent(data: any = mockHistoryData, isLoading = false, isError = false) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    vi.spyOn(hooks, 'useForeignPerformanceHistory').mockReturnValue({
      data,
      isLoading,
      isError,
    } as any);

    return renderToString(
      <QueryClientProvider client={queryClient}>
        <ForeignPerformanceHistorySection portfolioId="00000000-0000-4000-8000-000000000002" />
      </QueryClientProvider>,
    );
  }

  it('1. Renders section container, title and account context', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-history-section"');
    expect(html).toContain('data-testid="foreign-performance-history-title"');
    expect(html).toContain('Histórico Internacional &amp; Retorno por Período (USD)');
    expect(html).toContain('Avenue Securities');
  });

  it('2. Renders period selector chips with presets INCEPTION, YTD and 1Y', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-history-period-selector"');
    expect(html).toContain('data-testid="foreign-performance-history-period-INCEPTION"');
    expect(html).toContain('data-testid="foreign-performance-history-period-YTD"');
    expect(html).toContain('data-testid="foreign-performance-history-period-1Y"');
    expect(html).toContain('Desde o Início');
    expect(html).toContain('Ano Atual (YTD)');
    expect(html).toContain('12 Meses');
  });

  it('3. Renders confidence badge and documentary warning banner for partial assets (XP, DIS)', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-history-confidence-badge"');
    expect(html).toContain('CONFIANÇA PARCIAL');
    expect(html).toContain('data-testid="foreign-performance-history-documentary-warning"');
    expect(html).toContain('XP (Faltam 9.2600)');
    expect(html).toContain('DIS (Faltam 1.29000)');
  });

  it('4. Renders summary cards with starting, ending, contributions and primary metric', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-history-summary-cards"');
    expect(html).toContain('Valor Inicial');
    expect(html).toContain('Valor Final');
    expect(html).toContain('Aportes no Período');
    expect(html).toContain('data-testid="foreign-performance-history-known-result"');
    expect(html).toContain('Resultado conhecido no período');
  });

  it('5. Renders corporate actions policy highlighting GOOGL 20:1 financial neutrality', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-history-corporate-actions"');
    expect(html).toContain('Neutralidade de Eventos Corporativos');
    expect(html).toContain('Stock Split 20:1 de GOOGL em 2022-07-18');
  });

  it('6. Renders timeline events feed with BUY, SPLIT and DIVIDEND', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-history-timeline"');
    expect(html).toContain('Linha do Tempo de Eventos no Período (3)');
    expect(html).toContain('data-testid="foreign-history-event-ev-1"');
    expect(html).toContain('data-testid="foreign-history-event-ev-2"');
    expect(html).toContain('data-testid="foreign-history-event-ev-3"');
    expect(html).toContain('Split 20:1');
    expect(html).toContain('Neutro (Ajuste)');
    expect(html).toContain('Provento (Entrada)');
  });

  it('7. Renders tax disclaimer emphasizing native USD and no Brazilian DARF', () => {
    const html = renderComponent();
    expect(html).toContain('data-testid="foreign-performance-history-tax-disclaimer"');
    expect(html).toContain('Não constitui apuração fiscal brasileira (DARF/Carnê-Leão)');
  });
});
