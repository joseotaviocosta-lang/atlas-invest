import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  deriveForeignQuoteCoverage,
  type ForeignQuoteCoverageViewModel,
  type ForeignReconciliationResponse,
} from '@atlas/ui';
import { ForeignPortfolioCompletenessCard } from '../../apps/atlas-app/src/features/portfolio/components/ForeignPortfolioCompletenessCard';
import * as hooks from '../../apps/atlas-app/src/features/imports/hooks';

// Mock react-router-dom
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('PROJECT ATLAS — APP-23C-R4A-R13: Foreign Market Data & Quote Coverage UX', () => {
  const mockReconciliation: ForeignReconciliationResponse = {
    account: {
      id: 'acc-avenue-usd-uuid',
      name: 'Avenue Securities LLC',
      label: 'Conta Internacional (Avenue)',
      currency: 'USD',
      status: 'RESOLVED',
    },
    asOfDate: '2026-10-31',
    summary: {
      totalStatementPositions: 7,
      matched: 5,
      quantityMismatch: 2,
      statementOnly: 0,
      ledgerOnly: 0,
      unresolvedAssets: 0,
    },
    items: [
      {
        assetId: 'asset-googl',
        ticker: 'GOOGL',
        name: 'Alphabet Inc. Class A',
        exchange: 'NASDAQ',
        currency: 'USD',
        statementQuantity: '1.2502',
        ledgerQuantity: '1.2502',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'FULLY_RECONCILED',
        documentaryStatus: 'DOCUMENTED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Reconciliação documental integral.',
        recommendedUserAction: 'Nenhuma ação requerida.',
      },
      {
        assetId: 'asset-xp',
        ticker: 'XP',
        name: 'XP Inc. Class A',
        exchange: 'NASDAQ',
        currency: 'USD',
        statementQuantity: '23.3454',
        ledgerQuantity: '14.0854',
        deltaQuantity: '9.2600',
        status: 'QUANTITY_MISMATCH',
        reason: 'HISTORICAL_ACTIVITY_MISSING',
        documentaryStatus: 'PARTIALLY_RECONSTRUCTED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Reconstrução parcial (faltam 9.2600).',
        recommendedUserAction: 'Aguardando notas adicionais.',
      },
      {
        assetId: 'asset-dis',
        ticker: 'DIS',
        name: 'The Walt Disney Company',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '1.85561',
        ledgerQuantity: '0.56561',
        deltaQuantity: '1.29000',
        status: 'QUANTITY_MISMATCH',
        reason: 'HISTORICAL_ACTIVITY_MISSING',
        documentaryStatus: 'PARTIALLY_RECONSTRUCTED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Reconstrução parcial (faltam 1.29000).',
        recommendedUserAction: 'Aguardando notas adicionais.',
      },
      {
        assetId: 'asset-stne',
        ticker: 'STNE',
        name: 'StoneCo Ltd.',
        exchange: 'NASDAQ',
        currency: 'USD',
        statementQuantity: '5.13513',
        ledgerQuantity: '5.13513',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'FULLY_RECONCILED',
        documentaryStatus: 'DOCUMENTED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Reconciliação documental integral.',
        recommendedUserAction: 'Nenhuma ação requerida.',
      },
      {
        assetId: 'asset-crm',
        ticker: 'CRM',
        name: 'Salesforce Inc.',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '0.9173',
        ledgerQuantity: '0.9173',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'FULLY_RECONCILED',
        documentaryStatus: 'DOCUMENTED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Reconciliação documental integral.',
        recommendedUserAction: 'Nenhuma ação requerida.',
      },
      {
        assetId: 'asset-jnj',
        ticker: 'JNJ',
        name: 'Johnson & Johnson',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '1.2664',
        ledgerQuantity: '1.2664',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'FULLY_RECONCILED',
        documentaryStatus: 'DOCUMENTED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Reconciliação documental integral.',
        recommendedUserAction: 'Nenhuma ação requerida.',
      },
      {
        assetId: 'asset-brkb',
        ticker: 'BRKB',
        name: 'Berkshire Hathaway Inc. Cl B',
        exchange: 'NYSE',
        currency: 'USD',
        statementQuantity: '0.9432',
        ledgerQuantity: '0.9432',
        deltaQuantity: '0',
        status: 'MATCHED',
        reason: 'FULLY_RECONCILED',
        documentaryStatus: 'DOCUMENTED',
        isSourceExhausted: true,
        processedEvidence: [],
        documentaryMessage: 'Reconciliação documental integral.',
        recommendedUserAction: 'Nenhuma ação requerida.',
      },
    ],
  };

  const mockValuationComplete: any = {
    positions: [
      {
        assetId: 'asset-googl',
        ticker: 'GOOGL',
        currency: 'USD',
        quantity: '1.2502',
        marketPrice: '282.10',
        marketValue: { amount: '352.68', currency: 'USD' },
        totalCost: { amount: '152.60', currency: 'USD' },
        quote: { price: '282.10', currency: 'USD', source: 'YAHOO', asOf: '2026-11-23T20:00:00Z' },
      },
      {
        assetId: 'asset-xp',
        ticker: 'XP',
        currency: 'USD',
        quantity: '14.0854',
        marketPrice: '13.56',
        marketValue: { amount: '191.00', currency: 'USD' },
        totalCost: { amount: '543.79', currency: 'USD' },
        quote: { price: '13.56', currency: 'USD', source: 'YAHOO', asOf: '2026-11-23T20:00:00Z' },
      },
      {
        assetId: 'asset-dis',
        ticker: 'DIS',
        currency: 'USD',
        quantity: '0.56561',
        marketPrice: '120.27',
        marketValue: { amount: '68.03', currency: 'USD' },
        totalCost: { amount: '101.00', currency: 'USD' },
        quote: { price: '120.27', currency: 'USD', source: 'YAHOO', asOf: '2026-11-23T20:00:00Z' },
      },
      {
        assetId: 'asset-stne',
        ticker: 'STNE',
        currency: 'USD',
        quantity: '5.13513',
        marketPrice: '7.39',
        marketValue: { amount: '37.95', currency: 'USD' },
        totalCost: { amount: '182.23', currency: 'USD' },
        quote: { price: '7.39', currency: 'USD', source: 'YAHOO', asOf: '2026-11-23T20:00:00Z' },
      },
      {
        assetId: 'asset-crm',
        ticker: 'CRM',
        currency: 'USD',
        quantity: '0.9173',
        marketPrice: '185.46',
        marketValue: { amount: '170.12', currency: 'USD' },
        totalCost: { amount: '200.50', currency: 'USD' },
        quote: { price: '185.46', currency: 'USD', source: 'YAHOO', asOf: '2026-11-23T20:00:00Z' },
      },
      {
        assetId: 'asset-jnj',
        ticker: 'JNJ',
        currency: 'USD',
        quantity: '1.2664',
        marketPrice: '270.05',
        marketValue: { amount: '341.99', currency: 'USD' },
        totalCost: { amount: '200.48', currency: 'USD' },
        quote: { price: '270.05', currency: 'USD', source: 'YAHOO', asOf: '2026-11-23T20:00:00Z' },
      },
      {
        assetId: 'asset-brkb',
        ticker: 'BRKB',
        currency: 'USD',
        quantity: '0.9432',
        marketPrice: '572.36',
        marketValue: { amount: '539.85', currency: 'USD' },
        totalCost: { amount: '220.41', currency: 'USD' },
        quote: { price: '572.36', currency: 'USD', source: 'YAHOO', asOf: '2026-11-23T20:00:00Z' },
      },
    ],
    totalsByCurrency: {
      USD: {
        currency: 'USD',
        marketValue: { amount: '1701.62', currency: 'USD' },
        costBasis: { amount: '1601.00', currency: 'USD' },
        unrealizedGainLoss: { amount: '100.62', currency: 'USD' },
        unrealizedGainLossPercent: '6.28',
      },
    },
  };

  it('Section 1: Pure derivation computes COMPLETE when all 7 canonical foreign positions have quotes', () => {
    const coverage = deriveForeignQuoteCoverage(
      mockValuationComplete.positions,
      mockValuationComplete.totalsByCurrency,
      'USD'
    );

    expect(coverage.status).toBe('COMPLETE');
    expect(coverage.totalForeignPositions).toBe(7);
    expect(coverage.quotedPositions).toBe(7);
    expect(coverage.unquotedPositions).toBe(0);
    expect(coverage.coveragePercent).toBe('100%');
    expect(coverage.nativeTotals).not.toBeNull();
    expect(coverage.nativeTotals?.totalMarketValue).toBe('1701.62');
    expect(coverage.nativeTotals?.totalCost).toBe('1601.00');
    expect(coverage.nativeTotals?.totalUnrealizedGainLoss).toBe('100.62');
    expect(coverage.nativeTotals?.totalUnrealizedGainLossPercent).toBe('6.28');
  });

  it('Section 2: Pure derivation computes PARTIAL when some foreign positions lack quotes', () => {
    const partialPositions = [
      mockValuationComplete.positions[0],
      {
        assetId: 'asset-missing',
        ticker: 'XYZ',
        currency: 'USD',
        quantity: '10',
        totalCost: { amount: '100.00', currency: 'USD' },
        // no quote
      },
    ];

    const coverage = deriveForeignQuoteCoverage(
      partialPositions,
      mockValuationComplete.totalsByCurrency,
      'USD'
    );

    expect(coverage.status).toBe('PARTIAL');
    expect(coverage.totalForeignPositions).toBe(2);
    expect(coverage.quotedPositions).toBe(1);
    expect(coverage.unquotedPositions).toBe(1);
    expect(coverage.coveragePercent).toBe('50%');
  });

  it('Section 3: Pure derivation computes NONE when zero foreign positions have quotes', () => {
    const unpricedPositions = [
      {
        assetId: 'asset-1',
        ticker: 'ABC',
        currency: 'USD',
        quantity: '5',
      },
    ];

    const coverage = deriveForeignQuoteCoverage(unpricedPositions, {}, 'USD');

    expect(coverage.status).toBe('NONE');
    expect(coverage.totalForeignPositions).toBe(1);
    expect(coverage.quotedPositions).toBe(0);
    expect(coverage.unquotedPositions).toBe(1);
    expect(coverage.coveragePercent).toBe('0%');
  });

  it('Section 4: Renders ForeignPortfolioCompletenessCard with foreign quote coverage section and metrics', () => {
    vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
      data: mockReconciliation,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any);

    const queryClient = new QueryClient();
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <ForeignPortfolioCompletenessCard
          portfolioId="portfolio-test-id"
          valuation={mockValuationComplete}
        />
      </QueryClientProvider>
    );

    // Verify presence of coverage header and badge
    expect(html).toContain('foreign-quote-coverage-section');
    expect(html).toContain('Cotações e Precificação Internacional (USD)');
    expect(html).toContain('Cotações: Completa (7/7)');

    // Verify USD metric cards
    expect(html).toContain('Patrimônio (USD)');
    expect(html).toContain('USD 1.701,62');
    expect(html).toContain('Custo de Aquisição (USD)');
    expect(html).toContain('USD 1.601,00');
    expect(html).toContain('Resultado Não Realizado (USD)');
    expect(html).toContain('USD 100,62 (+6,28%)');

    // Verify notice about native USD quotes
    expect(html).toContain('Cotações em moeda nativa (USD) fornecidas via Yahoo Finance sem conversão cambial no livro-razão (zero ledger FX).');
  });

  it('Section 5: Maintains strict independence between documentary status and quote coverage', () => {
    // Documentary status is PARTIAL (due to XP and DIS deltas)
    // Quote coverage is COMPLETE (all 7 positions have quotes)
    vi.spyOn(hooks, 'useForeignReconciliation').mockReturnValue({
      data: mockReconciliation,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as any);

    const queryClient = new QueryClient();
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <ForeignPortfolioCompletenessCard
          portfolioId="portfolio-test-id"
          valuation={mockValuationComplete}
        />
      </QueryClientProvider>
    );

    // Documentary status badge
    expect(html).toContain('data-testid="completeness-status-badge"');
    expect(html).toContain('Parcial');
    // Market data coverage badge
    expect(html).toContain('Cotações: Completa (7/7)');
  });
});
