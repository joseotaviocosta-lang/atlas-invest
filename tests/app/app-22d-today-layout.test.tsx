import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Tabs, TabPanel } from '../../apps/atlas-app/src/components/ui/Tabs';
import { Disclosure } from '../../apps/atlas-app/src/components/ui/Disclosure';
import { summarizeTodayHeroCards } from '../../apps/atlas-app/src/features/portfolio/components/TodayHeroCards';
import { MonthlyProgressTimelineSection } from '../../apps/atlas-app/src/features/portfolio/components/MonthlyProgressTimelineSection';
import { monthlyProgressQueryKey } from '../../apps/atlas-app/src/features/portfolio/useDecisionBrief';
import type { PortfolioMonthlyProgressTimelineDto } from '../../apps/atlas-app/src/features/portfolio/types';
import type { PortfolioValuationData } from '../../apps/atlas-app/src/features/portfolio/types';

const portfolioId = '33333333-3333-4333-8333-333333333333';

function currentCompetence(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${now.getFullYear()}-${month}`;
}

function makeValuation(): PortfolioValuationData {
  return {
    summary: {
      currencies: ['BRL'],
      totalPositions: 36,
      valuedPositions: 36,
    },
    totalsByCurrency: {
      BRL: {
        marketValue: { amount: '24232.00', currency: 'BRL' },
      },
    },
  } as unknown as PortfolioValuationData;
}

function makeTimeline(): PortfolioMonthlyProgressTimelineDto {
  return {
    portfolioId,
    fromMonth: '2026-01',
    toMonth: '2026-03',
    summary: {
      monthsCount: 3,
      goalsConfiguredMonths: 2,
      totalGoalCents: 300000,
      totalGoalAmount: '3000.00',
      totalPlannedCents: 200000,
      totalPlannedAmount: '2000.00',
      totalConfirmedCents: 150000,
      totalConfirmedAmount: '1500.00',
      totalPurchaseActivityCents: 180000,
      totalPurchaseActivityAmount: '1800.00',
      plansCreated: 2,
      plansCompleted: 1,
    },
    months: [
      {
        competence: currentCompetence(),
        goal: null,
        plans: [],
        totalPlannedCents: 0,
        totalPlannedAmount: '0.00',
        totalConfirmedCents: 0,
        totalConfirmedAmount: '0.00',
        totalCandidateCents: 0,
        totalCandidateAmount: '0.00',
        purchaseActivityCents: 190770,
        purchaseActivityAmount: '1907.70',
        purchaseTransactionCount: 2,
        sellActivityCents: 0,
        sellActivityAmount: '0.00',
        sellTransactionCount: 0,
        completedPlanCount: 0,
        openPlanCount: 0,
        monthStatus: 'GOAL_ONLY',
        dataQuality: {
          ledgerAvailable: true,
          planHistoryAvailable: true,
          goalHistoryAvailable: true,
          valuationHistoryAvailable: false,
        },
        warnings: [],
      },
    ],
    currentPortfolioState: {
      valuationQuality: 'FULL_PORTFOLIO',
      totalPositions: 36,
      valuedPositions: 36,
      currentPositions: [],
    },
    historyCapabilities: {
      valuationHistory: 'UNAVAILABLE',
      allocationHistory: 'UNAVAILABLE',
      targetHistory: 'UNAVAILABLE',
      contributionPlanHistory: 'AVAILABLE',
      contributionGoalHistory: 'AVAILABLE',
    },
    safeCopy: {
      historicalValuationNote: 'note',
      historicalTargetNote: 'note',
      cashSourceNote: 'note',
    },
  } as unknown as PortfolioMonthlyProgressTimelineDto;
}

describe('APP-22D: Today hero data parity (presentation mapping only)', () => {
  it('maps server read models to hero cards without recomputing finances', () => {
    const cards = summarizeTodayHeroCards({
      valuation: makeValuation(),
      timeline: makeTimeline(),
      unreadAlerts: 7,
    });

    const byKey = Object.fromEntries(cards.map((c) => [c.key, c]));
    expect(byKey.patrimonio.value).toContain('24.232');
    expect(byKey.patrimonio.value).toContain('R$');
    expect(byKey.patrimonio.isPlaceholder).toBe(false);
    expect(byKey.carteira.value).toBe('36');
    expect(byKey.carteira.subValue).toContain('36/36');
    expect(byKey.atividade.value).toContain('2 compras');
    expect(byKey.atividade.value).toContain('1.907,70');
    expect(byKey.alertas.value).toBe('7');
  });

  it('renders placeholders when data is missing (never zero)', () => {
    const cards = summarizeTodayHeroCards({
      valuation: null,
      timeline: null,
      unreadAlerts: 0,
      isLoading: false,
    });
    const byKey = Object.fromEntries(cards.map((c) => [c.key, c]));
    expect(byKey.patrimonio.isPlaceholder).toBe(true);
    expect(byKey.patrimonio.value).toBeNull();
    expect(byKey.carteira.isPlaceholder).toBe(true);
    expect(byKey.atividade.isPlaceholder).toBe(true);
  });
});

describe('APP-22D: Today tabs structure', () => {
  const items = [
    { id: 'resumo', label: 'Resumo' },
    { id: 'aportes', label: 'Aportes' },
    { id: 'historico', label: 'Histórico' },
    { id: 'radar', label: 'Radar' },
  ];

  it('renders tablist with Resumo as default and exposes panels by id', () => {
    const html = renderToString(
      <div>
        <Tabs items={items} activeId="resumo" onChange={() => {}} testId="today-tabs" />
        <TabPanel id="resumo" activeId="resumo">
          <span>resumo-body</span>
        </TabPanel>
        <TabPanel id="aportes" activeId="resumo">
          <span>aportes-body</span>
        </TabPanel>
      </div>,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('today-tab-resumo');
    expect(html).toContain('today-tab-aportes');
    expect(html).toContain('today-tab-historico');
    expect(html).toContain('today-tab-radar');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('today-panel-resumo');
    expect(html).toContain('resumo-body');
    expect(html).not.toContain('aportes-body');
  });

  it('keeps mounted panels hidden instead of unmounting when requested', () => {
    const html = renderToString(
      <TabPanel id="aportes" activeId="resumo" forceMount>
        <span>aportes-body</span>
      </TabPanel>,
    );
    expect(html).toContain('aportes-body');
    expect(html).toContain('hidden');
  });
});

describe('APP-22D: Disclosure primitive', () => {
  it('renders collapsed by default with toggle and badge', () => {
    const html = renderToString(
      <Disclosure title="Sobre estes dados" badge="INFO" testId="about-data">
        <span>detail-body</span>
      </Disclosure>,
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('INFO');
    expect(html).not.toContain('detail-body');
  });
});

describe('APP-22D: Monthly history table is the compact default in history context', () => {
  let client: QueryClient;

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it('renders compact table with collapsed rows when defaultView is table', () => {
    client.setQueryData(monthlyProgressQueryKey(portfolioId), makeTimeline());
    const html = renderToString(
      <QueryClientProvider client={client}>
        <MonthlyProgressTimelineSection portfolioId={portfolioId} defaultView="table" />
      </QueryClientProvider>,
    );
    expect(html).toContain('monthly-progress-table');
    expect(html).toContain(`month-expand-${currentCompetence()}`);
    expect(html).not.toContain(`month-plans-${currentCompetence()}`);
    expect(html).not.toContain('monthly-progress-cards-container');
  });

  it('keeps cards view as default when no defaultView is provided', () => {
    client.setQueryData(monthlyProgressQueryKey(portfolioId), makeTimeline());
    const html = renderToString(
      <QueryClientProvider client={client}>
        <MonthlyProgressTimelineSection portfolioId={portfolioId} />
      </QueryClientProvider>,
    );
    expect(html).toContain('monthly-progress-cards-container');
    expect(html).not.toContain('monthly-progress-table');
  });
});
