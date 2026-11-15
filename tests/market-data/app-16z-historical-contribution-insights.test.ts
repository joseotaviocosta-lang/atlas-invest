import { describe, it, expect } from 'vitest';
import {
  buildPortfolioMonthlyProgressTimeline,
  MonthlyProgressGoalInput,
  MonthlyProgressPlanInput,
  MonthlyProgressTransactionLinkInput,
  MonthlyProgressTransactionInput,
  PortfolioMonthlyProgressTimelineResult,
} from '../../packages/market-data/src/opportunity-radar/contribution-tracking';
import {
  deriveHistoricalContributionInsights,
  classifyPlanExecutionBand,
  calculateStreaks,
  CONTRIBUTION_EXECUTION_BANDS,
} from '../../packages/market-data/src/opportunity-radar/contribution-insights';
import { OPPORTUNITY_MODEL_VERSION } from '../../packages/market-data/src/opportunity-radar/types';

describe('APP-16Z: Historical Contribution Insights & Goal Consistency (Pure Engine)', () => {
  const portfolioId = 'portfolio-app-16z';

  it('Critical Test 1: 12 months range, 8 with goal -> coveragePercent = 66.7%', () => {
    // 12 months: 2025-01 to 2025-12. Goal configured Jan-Aug (8 months)
    const goals: MonthlyProgressGoalInput[] = [
      {
        id: 'goal-1',
        amount: '1000.00',
        currency: 'BRL',
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-09-01', // Jan to Aug
      },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-12',
      goals,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.goalCoverage.monthsInRange).toBe(12);
    expect(insights.goalCoverage.monthsWithGoal).toBe(8);
    expect(insights.goalCoverage.coveragePercent).toBe(66.7);
    expect(insights.overview.monthsWithGoal).toBe(8);

    const goalInsight = insights.insights.find((i) => i.code === 'GOAL_COVERAGE');
    expect(goalInsight).toBeDefined();
    expect(goalInsight?.severity).toBe('INFO');
    expect(goalInsight?.description).toContain('8 de 12 competências (66.7%)');
  });

  it('Critical Test 2: Goal in 8 months, plans in 6 -> monthsWithGoalButNoPlan = 2 without moral warning', () => {
    const goals: MonthlyProgressGoalInput[] = [
      {
        id: 'goal-1',
        amount: '1000.00',
        currency: 'BRL',
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-09-01', // 8 months (Jan - Aug)
      },
    ];

    // Plans in 6 of those months (Jan - Jun)
    const plans: MonthlyProgressPlanInput[] = [
      { id: 'p1', portfolioId, name: 'P1', plannedDate: '2025-01-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p2', portfolioId, name: 'P2', plannedDate: '2025-02-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p3', portfolioId, name: 'P3', plannedDate: '2025-03-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p4', portfolioId, name: 'P4', plannedDate: '2025-04-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p5', portfolioId, name: 'P5', plannedDate: '2025-05-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p6', portfolioId, name: 'P6', plannedDate: '2025-06-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-12',
      goals,
      plans,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.planCoverage.monthsWithGoal).toBe(8);
    expect(insights.planCoverage.monthsWithPlan).toBe(6);
    expect(insights.planCoverage.monthsWithGoalButNoPlan).toBe(2);

    const planInsight = insights.insights.find((i) => i.code === 'PLAN_COVERAGE');
    expect(planInsight).toBeDefined();
    expect(planInsight?.severity).toBe('INFO');
    expect(planInsight?.description).toContain('2 competência(s) com meta configurada não houve plano registrado');
  });

  it('Critical Test 3: Plan execution bands (0%, 60%, 95%, 100%, 125%) match canonical thresholds', () => {
    expect(classifyPlanExecutionBand({ plannedCents: 100000, confirmedCents: 0 })).toBe(
      CONTRIBUTION_EXECUTION_BANDS.NO_CONFIRMED_ACTIVITY,
    );
    expect(classifyPlanExecutionBand({ plannedCents: 100000, confirmedCents: 60000 })).toBe(
      CONTRIBUTION_EXECUTION_BANDS.BELOW_PLAN,
    );
    expect(classifyPlanExecutionBand({ plannedCents: 100000, confirmedCents: 95000 })).toBe(
      CONTRIBUTION_EXECUTION_BANDS.NEAR_PLAN,
    );
    expect(classifyPlanExecutionBand({ plannedCents: 100000, confirmedCents: 100000 })).toBe(
      CONTRIBUTION_EXECUTION_BANDS.AT_PLAN,
    );
    expect(classifyPlanExecutionBand({ plannedCents: 100000, confirmedCents: 125000 })).toBe(
      CONTRIBUTION_EXECUTION_BANDS.ABOVE_PLAN,
    );

    // Distribution in a timeline with 5 plans
    const plans: MonthlyProgressPlanInput[] = [
      { id: 'p0', portfolioId, name: 'P0', plannedDate: '2025-01-10', status: 'PLANNED', items: [{ amount: '1000.00' }] },
      { id: 'p60', portfolioId, name: 'P60', plannedDate: '2025-02-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p95', portfolioId, name: 'P95', plannedDate: '2025-03-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p100', portfolioId, name: 'P100', plannedDate: '2025-04-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p125', portfolioId, name: 'P125', plannedDate: '2025-05-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
    ];

    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-60', portfolioId, type: 'BUY', tradeDate: '2025-02-12', amount: '600.00' },
      { id: 'tx-95', portfolioId, type: 'BUY', tradeDate: '2025-03-12', amount: '950.00' },
      { id: 'tx-100', portfolioId, type: 'BUY', tradeDate: '2025-04-12', amount: '1000.00' },
      { id: 'tx-125', portfolioId, type: 'BUY', tradeDate: '2025-05-12', amount: '1250.00' },
    ];

    const links: MonthlyProgressTransactionLinkInput[] = [
      { planId: 'p60', transactionId: 'tx-60', status: 'CONFIRMED' },
      { planId: 'p95', transactionId: 'tx-95', status: 'CONFIRMED' },
      { planId: 'p100', transactionId: 'tx-100', status: 'CONFIRMED' },
      { planId: 'p125', transactionId: 'tx-125', status: 'CONFIRMED' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-05',
      plans,
      transactions,
      links,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.executionDistribution.noConfirmedActivityCount).toBe(1);
    expect(insights.executionDistribution.belowPlanCount).toBe(1);
    expect(insights.executionDistribution.nearPlanCount).toBe(1);
    expect(insights.executionDistribution.atPlanCount).toBe(1);
    expect(insights.executionDistribution.abovePlanCount).toBe(1);
    expect(insights.executionDistribution.totalPlansEvaluated).toBe(5);
  });

  it('Critical Test 4: Plan COMPLETED with 60% confirmed -> status=completed and band=below plan without contradiction', () => {
    const plans: MonthlyProgressPlanInput[] = [
      {
        id: 'plan-partial',
        portfolioId,
        name: 'Plano Parcial',
        plannedDate: '2025-01-15',
        status: 'COMPLETED',
        completedAt: '2025-01-20T10:00:00Z',
        items: [{ amount: '1000.00' }],
      },
    ];
    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-1', portfolioId, type: 'BUY', tradeDate: '2025-01-18', amount: '600.00' },
    ];
    const links: MonthlyProgressTransactionLinkInput[] = [
      { planId: 'plan-partial', transactionId: 'tx-1', status: 'CONFIRMED' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-03',
      plans,
      transactions,
      links,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.planCompletion.plansCompleted).toBe(1);
    expect(insights.planCompletion.plansOpen).toBe(0);
    expect(insights.executionDistribution.belowPlanCount).toBe(1);
    expect(insights.executionDistribution.atPlanCount).toBe(0);
  });

  it('Critical Test 5: BRL and USD plans -> separated summaries, zero cross-sum, zero FX', () => {
    const plans: MonthlyProgressPlanInput[] = [
      {
        id: 'plan-brl',
        portfolioId,
        name: 'Plano Brasil',
        plannedDate: '2025-01-10',
        currency: 'BRL',
        status: 'COMPLETED',
        items: [{ amount: '12000.00' }],
      },
      {
        id: 'plan-usd',
        portfolioId,
        name: 'Plano EUA',
        plannedDate: '2025-01-10',
        currency: 'USD',
        status: 'COMPLETED',
        items: [{ amount: '1000.00' }],
      },
    ];

    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-brl', portfolioId, type: 'BUY', tradeDate: '2025-01-12', amount: '9600.00', currency: 'BRL' },
      { id: 'tx-usd', portfolioId, type: 'BUY', tradeDate: '2025-01-14', amount: '1050.00', currency: 'USD' },
    ];

    const links: MonthlyProgressTransactionLinkInput[] = [
      { planId: 'plan-brl', transactionId: 'tx-brl', status: 'CONFIRMED' },
      { planId: 'plan-usd', transactionId: 'tx-usd', status: 'CONFIRMED' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-03',
      plans,
      transactions,
      links,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    // Multi-currency summaries must be strictly separate
    expect(insights.moneyByCurrency.plannedByCurrency['BRL']?.amount).toBe('12000.00');
    expect(insights.moneyByCurrency.confirmedByCurrency['BRL']?.amount).toBe('9600.00');
    expect(insights.moneyByCurrency.confirmedToPlannedPercentByCurrency['BRL']?.percent).toBe(80.0);

    expect(insights.moneyByCurrency.plannedByCurrency['USD']?.amount).toBe('1000.00');
    expect(insights.moneyByCurrency.confirmedByCurrency['USD']?.amount).toBe('1050.00');
    expect(insights.moneyByCurrency.confirmedToPlannedPercentByCurrency['USD']?.percent).toBe(105.0);

    // Multi-currency insight emitted
    const multiInsight = insights.insights.find((i) => i.code === 'MULTI_CURRENCY_ACTIVITY');
    expect(multiInsight).toBeDefined();
    expect(multiInsight?.severity).toBe('INFO');
  });

  it('Critical Test 6: 12 months with BUY in 7 -> monthsWithPurchaseActivity=7, monthsWithoutPurchaseActivity=5', () => {
    // 7 months with BUY: Jan, Feb, Mar, Apr, May, Jun, Jul
    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-1', portfolioId, type: 'BUY', tradeDate: '2025-01-15', amount: '100.00' },
      { id: 'tx-2', portfolioId, type: 'BUY', tradeDate: '2025-02-15', amount: '100.00' },
      { id: 'tx-3', portfolioId, type: 'BUY', tradeDate: '2025-03-15', amount: '100.00' },
      { id: 'tx-4', portfolioId, type: 'BUY', tradeDate: '2025-04-15', amount: '100.00' },
      { id: 'tx-5', portfolioId, type: 'BUY', tradeDate: '2025-05-15', amount: '100.00' },
      { id: 'tx-6', portfolioId, type: 'BUY', tradeDate: '2025-06-15', amount: '100.00' },
      { id: 'tx-7', portfolioId, type: 'BUY', tradeDate: '2025-07-15', amount: '100.00' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-12',
      transactions,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.activityConsistency.monthsWithPurchaseActivity).toBe(7);
    expect(insights.activityConsistency.monthsWithoutPurchaseActivity).toBe(5);
    expect(insights.activityConsistency.activityRatePercent).toBe(58.3);
  });

  it('Critical Test 7: Goal months only: 6 with goal, 4 had BUY -> monthsWithGoalAndPurchaseActivity=4, without=2', () => {
    const goals: MonthlyProgressGoalInput[] = [
      {
        id: 'goal-1',
        amount: '1000.00',
        currency: 'BRL',
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-07-01', // Jan to Jun = 6 months
      },
    ];

    // BUY in Jan, Feb, Mar, Apr (4 months). May and Jun have goal but no BUY.
    // Jul and Aug have BUY, but NO goal!
    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-1', portfolioId, type: 'BUY', tradeDate: '2025-01-10', amount: '500.00' },
      { id: 'tx-2', portfolioId, type: 'BUY', tradeDate: '2025-02-10', amount: '500.00' },
      { id: 'tx-3', portfolioId, type: 'BUY', tradeDate: '2025-03-10', amount: '500.00' },
      { id: 'tx-4', portfolioId, type: 'BUY', tradeDate: '2025-04-10', amount: '500.00' },
      { id: 'tx-5', portfolioId, type: 'BUY', tradeDate: '2025-07-10', amount: '500.00' }, // no goal
      { id: 'tx-6', portfolioId, type: 'BUY', tradeDate: '2025-08-10', amount: '500.00' }, // no goal
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-12',
      goals,
      transactions,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.goalMonthActivity.monthsWithGoal).toBe(6);
    expect(insights.goalMonthActivity.monthsWithGoalAndPurchaseActivity).toBe(4);
    expect(insights.goalMonthActivity.monthsWithGoalWithoutPurchaseActivity).toBe(2);
    expect(insights.goalMonthActivity.activityRateInGoalMonthsPercent).toBe(66.7);
  });

  it('Critical Test 8: BUYs exist but zero confirmed links -> purchaseActivity > 0, confirmedPlanActivity = 0', () => {
    const plans: MonthlyProgressPlanInput[] = [
      {
        id: 'p1',
        portfolioId,
        name: 'Plano Aberto',
        plannedDate: '2025-01-05',
        status: 'PLANNED',
        items: [{ amount: '1000.00' }],
      },
    ];
    // Unlinked BUY transaction in the ledger
    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-unlinked', portfolioId, type: 'BUY', tradeDate: '2025-01-15', amount: '500.00' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-03',
      plans,
      transactions,
      links: [], // NO links confirmed
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.overview.monthsWithPurchaseActivity).toBe(1);
    expect(insights.overview.monthsWithConfirmedPlanActivity).toBe(0);
    expect(insights.executionDistribution.noConfirmedActivityCount).toBe(1);
  });

  it('Critical Test 9: Open plan with candidates -> ATTENTION insight emitted', () => {
    const plans: MonthlyProgressPlanInput[] = [
      {
        id: 'p-open',
        portfolioId,
        name: 'Plano com Candidato',
        plannedDate: '2025-01-10',
        status: 'PLANNED',
        items: [{ amount: '1000.00' }],
      },
    ];
    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-cand', portfolioId, type: 'BUY', tradeDate: '2025-01-12', amount: '1000.00' },
    ];
    const links: MonthlyProgressTransactionLinkInput[] = [
      { planId: 'p-open', transactionId: 'tx-cand', status: 'CANDIDATE' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-03',
      plans,
      transactions,
      links,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.candidateReview.openPlansWithCandidates).toBe(1);
    expect(insights.candidateReview.completedPlansWithCandidates).toBe(0);

    const candInsight = insights.insights.find((i) => i.code === 'OPEN_PLAN_CANDIDATES');
    expect(candInsight).toBeDefined();
    expect(candInsight?.severity).toBe('ATTENTION');
  });

  it('Critical Test 10: Completed plan with candidates -> INFO note, not treated as open task', () => {
    const plans: MonthlyProgressPlanInput[] = [
      {
        id: 'p-done',
        portfolioId,
        name: 'Plano Fechado',
        plannedDate: '2025-01-10',
        status: 'COMPLETED',
        completedAt: '2025-01-25T10:00:00Z',
        items: [{ amount: '1000.00' }],
      },
    ];
    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-cand2', portfolioId, type: 'BUY', tradeDate: '2025-01-15', amount: '200.00' },
    ];
    const links: MonthlyProgressTransactionLinkInput[] = [
      { planId: 'p-done', transactionId: 'tx-cand2', status: 'CANDIDATE' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-03',
      plans,
      transactions,
      links,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.candidateReview.openPlansWithCandidates).toBe(0);
    expect(insights.candidateReview.completedPlansWithCandidates).toBe(1);

    // OPEN_PLAN_CANDIDATES must NOT be emitted
    expect(insights.insights.find((i) => i.code === 'OPEN_PLAN_CANDIDATES')).toBeUndefined();

    // COMPLETED_PLAN_UNRESOLVED_CANDIDATES must be emitted with severity INFO
    const compInsight = insights.insights.find((i) => i.code === 'COMPLETED_PLAN_UNRESOLVED_CANDIDATES');
    expect(compInsight).toBeDefined();
    expect(compInsight?.severity).toBe('INFO');
  });

  it('Critical Test 11: Currency mismatch -> dataQuality count, no contaminated totals', () => {
    const plans: MonthlyProgressPlanInput[] = [
      {
        id: 'plan-brl',
        portfolioId,
        name: 'Plano BRL',
        plannedDate: '2025-01-10',
        currency: 'BRL',
        status: 'PLANNED',
        items: [{ amount: '1000.00' }],
      },
    ];
    // USD transaction linked to BRL plan (rejected/mismatch)
    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-usd', portfolioId, type: 'BUY', tradeDate: '2025-01-12', amount: '200.00', currency: 'USD' },
    ];
    const links: MonthlyProgressTransactionLinkInput[] = [
      { planId: 'plan-brl', transactionId: 'tx-usd', status: 'CONFIRMED' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-03',
      plans,
      transactions,
      links,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.dataQuality.currencyMismatchCount).toBe(1);
    const mismatchInsight = insights.insights.find((i) => i.code === 'CURRENCY_MISMATCH');
    expect(mismatchInsight).toBeDefined();
    expect(mismatchInsight?.severity).toBe('ATTENTION');

    // Confirmed BRL total must NOT include the USD transaction!
    expect(insights.moneyByCurrency.confirmedByCurrency['BRL']?.cents ?? 0).toBe(0);
  });

  it('Critical Test 12: Two months only -> patternInsightsAvailable = false', () => {
    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-02',
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.period.monthsInRange).toBe(2);
    expect(insights.overview.patternInsightsAvailable).toBe(false);

    // Pattern insights should NOT be emitted
    expect(insights.insights.find((i) => i.code === 'PURCHASE_ACTIVITY_PATTERN')).toBeUndefined();
    expect(insights.insights.find((i) => i.code === 'CONFIRMED_EXECUTION_PATTERN')).toBeUndefined();
  });

  it('Critical Test 13: Empty history -> deterministic empty state, safe copy preserved', () => {
    const emptyTimeline: PortfolioMonthlyProgressTimelineResult = {
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-01',
      summary: {
        monthsCount: 0,
        goalsConfiguredMonths: 0,
        totalGoalCents: 0,
        totalGoalAmount: '0.00',
        totalPlannedCents: 0,
        totalPlannedAmount: '0.00',
        totalConfirmedCents: 0,
        totalConfirmedAmount: '0.00',
        totalPurchaseActivityCents: 0,
        totalPurchaseActivityAmount: '0.00',
        plansCreated: 0,
        plansCompleted: 0,
      },
      months: [],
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
        multiCurrencyNote: 'note',
      },
      modelVersion: OPPORTUNITY_MODEL_VERSION,
    };

    const insights = deriveHistoricalContributionInsights(emptyTimeline);

    expect(insights.period.monthsInRange).toBe(0);
    expect(insights.goalCoverage.coveragePercent).toBe(0);
    expect(insights.planCompletion.plansCreated).toBe(0);
    expect(insights.executionDistribution.totalPlansEvaluated).toBe(0);
    expect(insights.streaks.longestPurchaseActivityStreak).toBe(0);
    expect(insights.modelVersion).toBe(OPPORTUNITY_MODEL_VERSION);
    expect(insights.safeCopy.behavioralScoringNote).toContain('não constitui nota de disciplina');
  });

  it('Critical Test 14: Determinism: Same input 100x -> identical outputs', () => {
    const goals: MonthlyProgressGoalInput[] = [
      { id: 'g1', amount: '1000.00', currency: 'BRL', effectiveFrom: '2025-01-01' },
    ];
    const plans: MonthlyProgressPlanInput[] = [
      { id: 'p1', portfolioId, name: 'P1', plannedDate: '2025-01-10', status: 'COMPLETED', items: [{ amount: '1000.00' }] },
      { id: 'p2', portfolioId, name: 'P2', plannedDate: '2025-02-10', status: 'PLANNED', items: [{ amount: '500.00' }] },
    ];
    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 't1', portfolioId, type: 'BUY', tradeDate: '2025-01-15', amount: '1000.00' },
    ];
    const links: MonthlyProgressTransactionLinkInput[] = [
      { planId: 'p1', transactionId: 't1', status: 'CONFIRMED' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-06',
      goals,
      plans,
      transactions,
      links,
    });

    const baselineJson = JSON.stringify(deriveHistoricalContributionInsights(timeline));

    for (let i = 0; i < 100; i++) {
      const runJson = JSON.stringify(deriveHistoricalContributionInsights(timeline));
      expect(runJson).toBe(baselineJson);
    }
  });

  it('Critical Test 15: 60-month range performance < 20ms and streaks correctness', () => {
    // 60 months with alternating activity
    const goals: MonthlyProgressGoalInput[] = [
      { id: 'g60', amount: '2000.00', currency: 'BRL', effectiveFrom: '2021-01-01' },
    ];
    const txs: MonthlyProgressTransactionInput[] = [];
    for (let y = 2021; y <= 2025; y++) {
      for (let m = 1; m <= 12; m++) {
        // Activity in odd months only
        if (m % 2 === 1) {
          txs.push({
            id: `tx-${y}-${m}`,
            portfolioId,
            type: 'BUY',
            tradeDate: `${y}-${String(m).padStart(2, '0')}-15`,
            amount: '1500.00',
          });
        }
      }
    }

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2021-01',
      toMonth: '2025-12',
      goals,
      transactions: txs,
    });

    expect(timeline.months).toHaveLength(60);

    const start = performance.now();
    const insights = deriveHistoricalContributionInsights(timeline);
    const duration = performance.now() - start;

    expect(duration).toBeLessThan(20);
    expect(insights.period.monthsInRange).toBe(60);
    expect(insights.goalCoverage.monthsWithGoal).toBe(60);
    expect(insights.activityConsistency.monthsWithPurchaseActivity).toBe(30);
  });

  it('Streaks test: Months without goal DO NOT break goal-aligned streaks', () => {
    // Competences:
    // M1 (2025-01): Goal active, BUY present -> goal streak = 1
    // M2 (2025-02): Goal active, BUY present -> goal streak = 2
    // M3 (2025-03): NO GOAL, NO BUY -> ignored for goal streak!
    // M4 (2025-04): NO GOAL, BUY present -> ignored for goal streak!
    // M5 (2025-05): Goal active, BUY present -> goal streak = 3!
    // M6 (2025-06): Goal active, NO BUY -> goal streak resets to 0.

    const goals: MonthlyProgressGoalInput[] = [
      { id: 'g-part1', amount: '1000.00', currency: 'BRL', effectiveFrom: '2025-01-01', effectiveTo: '2025-03-01' }, // Jan, Feb
      { id: 'g-part2', amount: '1000.00', currency: 'BRL', effectiveFrom: '2025-05-01', effectiveTo: '2025-07-01' }, // May, Jun
    ];

    const transactions: MonthlyProgressTransactionInput[] = [
      { id: 'tx-1', portfolioId, type: 'BUY', tradeDate: '2025-01-10', amount: '100.00' },
      { id: 'tx-2', portfolioId, type: 'BUY', tradeDate: '2025-02-10', amount: '100.00' },
      { id: 'tx-4', portfolioId, type: 'BUY', tradeDate: '2025-04-10', amount: '100.00' },
      { id: 'tx-5', portfolioId, type: 'BUY', tradeDate: '2025-05-10', amount: '100.00' },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-06',
      goals,
      transactions,
    });

    const streaks = calculateStreaks(timeline.months);

    // Overall purchase streak: Jan=1, Feb=2, Mar=0, Apr=1, May=2, Jun=0 -> max = 2
    expect(streaks.longestPurchaseActivityStreak).toBe(2);

    // Goal-aligned streak: Jan(BUY)=1, Feb(BUY)=2, [Mar, Apr skipped], May(BUY)=3, Jun(NO BUY)=0 -> max = 3!
    expect(streaks.longestGoalMonthWithActivityStreak).toBe(3);
  });

  it('Plan close timing: distinguishes plans closed in same month vs closed later without judgment', () => {
    const plans: MonthlyProgressPlanInput[] = [
      {
        id: 'p-same',
        portfolioId,
        name: 'Plano Mesmo Mês',
        plannedDate: '2025-01-05',
        status: 'COMPLETED',
        completedAt: '2025-01-20T10:00:00Z',
        items: [{ amount: '500.00' }],
      },
      {
        id: 'p-later',
        portfolioId,
        name: 'Plano Mês Posterior',
        plannedDate: '2025-02-05',
        status: 'COMPLETED',
        completedAt: '2025-03-10T10:00:00Z',
        items: [{ amount: '500.00' }],
      },
    ];

    const timeline = buildPortfolioMonthlyProgressTimeline({
      portfolioId,
      fromMonth: '2025-01',
      toMonth: '2025-04',
      plans,
    });

    const insights = deriveHistoricalContributionInsights(timeline);

    expect(insights.planCompletion.plansCompleted).toBe(2);
    expect(insights.planCompletion.plansClosedInSameMonth).toBe(1);
    expect(insights.planCompletion.plansClosedLater).toBe(1);
  });
});
