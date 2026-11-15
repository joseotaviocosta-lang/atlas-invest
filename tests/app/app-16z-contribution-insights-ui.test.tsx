import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HistoricalContributionInsightsSection } from '../../apps/atlas-app/src/features/portfolio/components/HistoricalContributionInsightsSection';
import { historicalContributionInsightsQueryKey } from '../../apps/atlas-app/src/features/portfolio/useDecisionBrief';
import type { HistoricalContributionInsightsDto } from '../../apps/atlas-app/src/features/portfolio/types';

const portfolioId = '33333333-3333-4333-8333-333333333333';

function makeMockInsights(
  overrides: Partial<HistoricalContributionInsightsDto> = {},
): HistoricalContributionInsightsDto {
  return {
    portfolioId,
    period: {
      fromMonth: '2025-01',
      toMonth: '2025-12',
      monthsInRange: 12,
    },
    overview: {
      monthsInRange: 12,
      monthsWithGoal: 10,
      monthsWithPlan: 8,
      monthsWithPurchaseActivity: 7,
      monthsWithConfirmedPlanActivity: 6,
      patternInsightsAvailable: true,
    },
    goalCoverage: {
      monthsInRange: 12,
      monthsWithGoal: 10,
      coveragePercent: 83.3,
    },
    planCoverage: {
      monthsInRange: 12,
      monthsWithGoal: 10,
      monthsWithPlan: 8,
      monthsWithGoalButNoPlan: 2,
      planCoveragePercent: 66.7,
    },
    planCompletion: {
      plansCreated: 10,
      plansCompleted: 7,
      plansOpen: 2,
      plansCancelled: 1,
      plansClosedInSameMonth: 5,
      plansClosedLater: 2,
    },
    executionDistribution: {
      noConfirmedActivityCount: 1,
      belowPlanCount: 2,
      nearPlanCount: 1,
      atPlanCount: 3,
      abovePlanCount: 1,
      totalPlansEvaluated: 8,
    },
    activityConsistency: {
      monthsWithPurchaseActivity: 7,
      monthsWithoutPurchaseActivity: 5,
      activityRatePercent: 58.3,
    },
    goalMonthActivity: {
      monthsWithGoal: 10,
      monthsWithGoalAndPurchaseActivity: 6,
      monthsWithGoalWithoutPurchaseActivity: 4,
      activityRateInGoalMonthsPercent: 60.0,
    },
    candidateReview: {
      monthsWithCandidates: 2,
      plansWithCandidates: 2,
      openPlansWithCandidates: 1,
      completedPlansWithCandidates: 1,
      candidateTransactionCount: 3,
      candidateByCurrency: {
        BRL: {
          currency: 'BRL',
          cents: 150000,
          amount: '1500.00',
          transactionCount: 3,
        },
      },
    },
    moneyByCurrency: {
      plannedByCurrency: {
        BRL: { currency: 'BRL', cents: 1200000, amount: '12000.00', transactionCount: 8 },
        USD: { currency: 'USD', cents: 100000, amount: '1000.00', transactionCount: 2 },
      },
      confirmedByCurrency: {
        BRL: { currency: 'BRL', cents: 960000, amount: '9600.00', transactionCount: 6 },
        USD: { currency: 'USD', cents: 105000, amount: '1050.00', transactionCount: 2 },
      },
      candidateByCurrency: {
        BRL: { currency: 'BRL', cents: 150000, amount: '1500.00', transactionCount: 3 },
      },
      purchaseActivityByCurrency: {
        BRL: { currency: 'BRL', cents: 1050000, amount: '10500.00', transactionCount: 12 },
        USD: { currency: 'USD', cents: 105000, amount: '1050.00', transactionCount: 2 },
      },
      confirmedToPlannedPercentByCurrency: {
        BRL: { plannedCents: 1200000, confirmedCents: 960000, percent: 80.0 },
        USD: { plannedCents: 100000, confirmedCents: 105000, percent: 105.0 },
      },
    },
    streaks: {
      longestPurchaseActivityStreak: 4,
      currentPurchaseActivityStreak: 2,
      longestGoalMonthWithActivityStreak: 5,
    },
    planCreationPattern: {
      monthsWithMultiplePlans: 2,
    },
    insights: [
      {
        code: 'OPEN_PLAN_CANDIDATES',
        severity: 'ATTENTION',
        title: 'Planos abertos com transações candidatas',
        description: '1 plano(s) aberto(s) possui(em) correspondências candidatas pendentes de revisão.',
      },
      {
        code: 'GOAL_COVERAGE',
        severity: 'INFO',
        title: 'Cobertura de metas mensais',
        description: 'Meta mensal configurada em 10 de 12 competências (83.3%).',
      },
      {
        code: 'PURCHASE_ACTIVITY_PATTERN',
        severity: 'INFO',
        title: 'Regularidade de compras no ledger',
        description: 'Compras registradas em 7 de 12 competências (58.3%). Maior sequência contínua: 4 mês(es).',
      },
      {
        code: 'MULTI_CURRENCY_ACTIVITY',
        severity: 'INFO',
        title: 'Atividade em múltiplas moedas',
        description: 'Planos e compras identificados em moedas distintas (BRL, USD). Totais e execuções são mantidos isolados sem conversão cambial.',
      },
    ],
    dataQuality: {
      historicalValuationAvailable: false,
      historicalTargetsAvailable: false,
      monthsAnalyzed: 12,
      monthsWithLedgerData: 7,
      currencyMismatchCount: 0,
    },
    safeCopy: {
      historicalValuationNote: 'Valuation histórico não disponível.',
      historicalTargetNote: 'Targets não são retroprojetados.',
      cashSourceNote: 'Compras registradas no ledger refletem transações BUY executadas; não inferem aporte de capital externo nem saldo em conta.',
      multiCurrencyNote: 'Valores em moedas distintas são totalizados de forma isolada; nenhuma conversão cambial (FX) é aplicada.',
      behavioralScoringNote: 'Análise puramente descritiva da execução de planos e histórico de compras; não constitui nota de disciplina, ranking ou avaliação comportamental.',
    },
    modelVersion: 'opportunity-v2.3.1',
    ...overrides,
  };
}

describe('APP-16Z: Historical Contribution Insights UI Component', () => {
  let client: QueryClient;

  beforeEach(() => {
    client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  it('renders section header, summary KPI cards, execution distribution, and insights', () => {
    client.setQueryData(historicalContributionInsightsQueryKey(portfolioId), makeMockInsights());

    const html = renderToString(
      <QueryClientProvider client={client}>
        <HistoricalContributionInsightsSection portfolioId={portfolioId} />
      </QueryClientProvider>,
    );

    // Section title
    expect(html).toContain('Padrões de Aportes e Execução');
    expect(html).toContain('2025-01 a 2025-12 (12 meses)');

    // Summary cards
    expect(html).toContain('Meses analisados');
    expect(html).toContain('12');
    expect(html).toContain('Meses com meta');
    expect(html).toContain('10');
    expect(html).toContain('83.3');
    expect(html).toContain('de cobertura');
    expect(html).toContain('Compras registradas');
    expect(html).toContain('7');
    expect(html).toContain('Planos concluídos');
    expect(html).toContain('7');

    // Execution distribution bands
    expect(html).toContain('Distribuição de Execução Financeira dos Planos');
    expect(html).toContain('Sem atividade');
    expect(html).toContain('Abaixo do planejado');
    expect(html).toContain('Próximo do planejado');
    expect(html).toContain('Dentro da faixa');
    expect(html).toContain('Acima do planejado');

    // Candidates card
    expect(html).toContain('Revisão de Transações Candidatas');
    expect(html).toContain('1 plano(s) aberto(s)');

    // Insights list
    expect(html).toContain('ATENÇÃO');
    expect(html).toContain('Planos abertos com transações candidatas');
    expect(html).toContain('Cobertura de metas mensais');
    expect(html).toContain('Regularidade de compras no ledger');
    expect(html).toContain('Atividade em múltiplas moedas');

    // Multi-currency isolation
    expect(html).toContain('Execução e Totais por Moeda');
    expect(html).toContain('BRL');
    expect(html).toContain('USD');
    expect(html).toContain('80% executado');
    expect(html).toContain('105% executado');

    // NEVER renders behavioral score
    expect(html).not.toContain('Disciplina:');
    expect(html).not.toContain('/100');
    expect(html).not.toContain('Nota:');
  });

  it('renders honest empty state when range has zero months', () => {
    client.setQueryData(
      historicalContributionInsightsQueryKey(portfolioId),
      makeMockInsights({
        period: { fromMonth: '2026-01', toMonth: '2026-01', monthsInRange: 0 },
      }),
    );

    const html = renderToString(
      <QueryClientProvider client={client}>
        <HistoricalContributionInsightsSection portfolioId={portfolioId} />
      </QueryClientProvider>,
    );

    expect(html).toContain('Ainda não há competências suficientes para identificar padrões históricos.');
  });

  it('renders limited history notice when monthsInRange < 3', () => {
    client.setQueryData(
      historicalContributionInsightsQueryKey(portfolioId),
      makeMockInsights({
        period: { fromMonth: '2026-01', toMonth: '2026-02', monthsInRange: 2 },
        overview: {
          monthsInRange: 2,
          monthsWithGoal: 2,
          monthsWithPlan: 1,
          monthsWithPurchaseActivity: 1,
          monthsWithConfirmedPlanActivity: 1,
          patternInsightsAvailable: false,
        },
      }),
    );

    const html = renderToString(
      <QueryClientProvider client={client}>
        <HistoricalContributionInsightsSection portfolioId={portfolioId} />
      </QueryClientProvider>,
    );

    expect(html).toContain('Histórico inferior a 3 competências');
    expect(html).toContain('dados consolidados de forma pontual');
  });

  it('renders safely when no portfolioId is provided', () => {
    const html = renderToString(
      <QueryClientProvider client={client}>
        <HistoricalContributionInsightsSection portfolioId={null} />
      </QueryClientProvider>,
    );

    expect(html).toBe('');
  });
});
