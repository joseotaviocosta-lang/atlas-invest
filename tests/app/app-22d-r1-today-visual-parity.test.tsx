import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { summarizeTodayHeroCards } from '../../apps/atlas-app/src/features/portfolio/components/TodayHeroCards';
import { SegmentedControl } from '../../apps/atlas-app/src/components/ui/SegmentedControl';
import { MonthlyProgressTimelineSection } from '../../apps/atlas-app/src/features/portfolio/components/MonthlyProgressTimelineSection';
import { monthlyProgressQueryKey } from '../../apps/atlas-app/src/features/portfolio/useDecisionBrief';
import type { PortfolioMonthlyProgressTimelineDto } from '../../apps/atlas-app/src/features/portfolio/types';
import type { PortfolioValuationData } from '../../apps/atlas-app/src/features/portfolio/types';

const portfolioId = '33333333-3333-4333-8333-333333333333';

function makeValuation(amount = '242324.34'): PortfolioValuationData {
  return {
    summary: { currencies: ['BRL'], totalPositions: 36, valuedPositions: 36 },
    totalsByCurrency: { BRL: { marketValue: { amount, currency: 'BRL' } } },
  } as unknown as PortfolioValuationData;
}

function makeTimeline(): PortfolioMonthlyProgressTimelineDto {
  return {
    portfolioId,
    fromMonth: '2026-01',
    toMonth: '2026-03',
    summary: {
      monthsCount: 12,
      goalsConfiguredMonths: 0,
      totalGoalCents: null,
      totalGoalAmount: null,
      totalPlannedCents: null,
      totalPlannedAmount: null,
      totalConfirmedCents: null,
      totalConfirmedAmount: null,
      totalPurchaseActivityCents: null,
      totalPurchaseActivityAmount: null,
      plansCreated: 0,
      plansCompleted: 0,
    },
    months: [
      {
        competence: '2026-01',
        goal: null,
        plans: [],
        totalPlannedCents: null,
        totalPlannedAmount: null,
        totalConfirmedCents: null,
        totalConfirmedAmount: null,
        totalCandidateCents: null,
        totalCandidateAmount: null,
        purchaseActivityCents: null,
        purchaseActivityAmount: null,
        purchaseTransactionCount: 0,
        sellActivityCents: null,
        sellActivityAmount: null,
        sellTransactionCount: 0,
        completedPlanCount: 0,
        openPlanCount: 0,
        monthStatus: 'NO_GOAL',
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
      valuationQuality: 'VALUED_POSITIONS_ONLY',
      totalEquity: '242324.34',
      totalPositions: 3,
      valuedPositions: 2,
      currentPositions: [
        { assetId: 'v', ticker: 'VALE3', weightPercent: 40 },
        { assetId: 'p', ticker: 'PETR4', weightPercent: 60 },
      ],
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

describe('APP-22D-R1: hero cards use grouped pt-BR formatting', () => {
  it('formats large market value with thousand separators and 2 decimals', () => {
    const cards = summarizeTodayHeroCards({
      valuation: makeValuation(),
      timeline: null,
      unreadAlerts: 0,
    });
    const patrimonio = cards.find((c) => c.key === 'patrimonio')!;
    expect(patrimonio.value).toContain('R$');
    expect(patrimonio.value).toContain('242.324,34');
    expect(patrimonio.value).not.toContain('242324.3444');
  });

  it('never renders fabricated zero balances for missing data', () => {
    const cards = summarizeTodayHeroCards({ valuation: null, timeline: null, unreadAlerts: 0 });
    for (const card of cards) {
      if (card.isPlaceholder) {
        expect(card.value).toBeNull();
      }
    }
    expect(cards.find((c) => c.key === 'alertas')!.value).toBe('0');
  });
});

describe('APP-22D-R1: segmented control exposes state, not actions', () => {
  it('renders Cards | Tabela options with pressed state', () => {
    const html = renderToString(
      <SegmentedControl
        ariaLabel="Modo de visualização do histórico"
        testId="history-view-toggle"
        activeId="table"
        onChange={() => {}}
        options={[
          { id: 'cards', label: 'Cards' },
          { id: 'table', label: 'Tabela' },
        ]}
      />,
    );
    expect(html).toContain('history-view-toggle');
    expect(html).toContain('Cards');
    expect(html).toContain('Tabela');
    expect(html).toContain('aria-pressed="true"');
    expect(html).not.toContain('Ver como');
  });
});

describe('APP-22D-R1: current positions sorted by weight with readable percents', () => {
  let client: QueryClient;

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it('orders positions by descending weight and formats percent pt-BR', () => {
    client.setQueryData(monthlyProgressQueryKey(portfolioId), makeTimeline());
    const html = renderToString(
      <QueryClientProvider client={client}>
        <MonthlyProgressTimelineSection portfolioId={portfolioId} defaultView="table" />
      </QueryClientProvider>,
    );
    expect(html).toContain('Carteira atual');
    expect(html).toContain('R$ 242.324,34');
    expect(html).toContain('Não representa a composição histórica');
    const petr4 = html.indexOf('current-position-row-PETR4');
    const vale3 = html.indexOf('current-position-row-VALE3');
    expect(petr4).toBeGreaterThanOrEqual(0);
    expect(vale3).toBeGreaterThanOrEqual(0);
    expect(petr4).toBeLessThan(vale3);
    expect(html).toContain('60,0%');
    expect(html).toContain('40,0%');
  });

  it('labels missing historical valuation as a badge instead of repeating text', () => {
    client.setQueryData(monthlyProgressQueryKey(portfolioId), makeTimeline());
    const html = renderToString(
      <QueryClientProvider client={client}>
        <MonthlyProgressTimelineSection portfolioId={portfolioId} defaultView="table" />
      </QueryClientProvider>,
    );
    expect(html).toContain('month-expand-2026-01');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('month-plans-2026-01');
  });

  it('keeps integrity notes behind an explicit disclosure', () => {
    client.setQueryData(monthlyProgressQueryKey(portfolioId), makeTimeline());
    const html = renderToString(
      <QueryClientProvider client={client}>
        <MonthlyProgressTimelineSection portfolioId={portfolioId} defaultView="table" />
      </QueryClientProvider>,
    );
    expect(html).toContain('Sobre o histórico');
    expect(html).toContain('history-integrity-toggle');
  });
});
