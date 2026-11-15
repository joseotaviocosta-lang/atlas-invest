/**
 * APP-16Z: Historical Contribution Insights & Goal Consistency (Pure Domain Engine)
 *
 * Principles:
 * - Descriptive Historical Analytics (NEVER Behavioral Scoring).
 * - Zero gamification, zero investor grades, zero moral/psychological judgment.
 * - Pure deterministic replay transformation (zero I/O, zero side-effects).
 * - Multi-currency honesty: never cross currencies (no BRL + USD sum, zero FX).
 * - Explicit denominators on all percentage coverage metrics.
 * - Status !== Financial Execution: 'COMPLETED' means tracking closed, not 100% execution.
 * - BUY transactions are strictly ledger purchase activity, never called external contributions.
 * - Open plan candidates vs completed plan candidates strictly separated.
 * - Historical valuation and target versioning safely flagged as UNAVAILABLE.
 */

import { OPPORTUNITY_MODEL_VERSION } from './types';
import type {
  MoneyByCurrency,
  PortfolioMonthlyProgressEntryDto,
  PortfolioMonthlyProgressTimelineResult,
} from './contribution-tracking';

// ---------------------------------------------------------------------------
// Constants & Band Definitions
// ---------------------------------------------------------------------------

export const CONTRIBUTION_EXECUTION_BANDS = {
  NO_CONFIRMED_ACTIVITY: 'NO_CONFIRMED_ACTIVITY',
  BELOW_PLAN: 'BELOW_PLAN',
  NEAR_PLAN: 'NEAR_PLAN',
  AT_PLAN: 'AT_PLAN',
  ABOVE_PLAN: 'ABOVE_PLAN',
} as const;

export type ContributionExecutionBand =
  (typeof CONTRIBUTION_EXECUTION_BANDS)[keyof typeof CONTRIBUTION_EXECUTION_BANDS];

export const CONTRIBUTION_EXECUTION_BAND_LABELS: Record<ContributionExecutionBand, string> = {
  NO_CONFIRMED_ACTIVITY: 'Sem atividade confirmada',
  BELOW_PLAN: 'Abaixo do planejado',
  NEAR_PLAN: 'Próximo do planejado',
  AT_PLAN: 'Dentro da faixa planejada',
  ABOVE_PLAN: 'Acima do planejado',
};

export const CANONICAL_INSIGHT_ORDER = [
  'OPEN_PLAN_CANDIDATES',
  'CURRENCY_MISMATCH',
  'GOAL_COVERAGE',
  'PLAN_COVERAGE',
  'PURCHASE_ACTIVITY_PATTERN',
  'CONFIRMED_EXECUTION_PATTERN',
  'COMPLETED_PLAN_UNRESOLVED_CANDIDATES',
  'MULTI_CURRENCY_ACTIVITY',
  'HISTORICAL_VALUATION_UNAVAILABLE',
] as const;

export type HistoricalContributionInsightCode = (typeof CANONICAL_INSIGHT_ORDER)[number];

// ---------------------------------------------------------------------------
// Interfaces & Contracts
// ---------------------------------------------------------------------------

export interface HistoricalContributionInsightItem {
  code: HistoricalContributionInsightCode | string;
  severity: 'INFO' | 'ATTENTION';
  title: string;
  description: string;
  supportingMetrics?: Record<string, string | number | boolean>;
}

export interface HistoricalGoalCoverage {
  monthsInRange: number;
  monthsWithGoal: number;
  coveragePercent: number; // e.g., 66.7
}

export interface HistoricalPlanCoverage {
  monthsInRange: number;
  monthsWithGoal: number;
  monthsWithPlan: number;
  monthsWithGoalButNoPlan: number;
  planCoveragePercent: number;
}

export interface HistoricalPlanCompletion {
  plansCreated: number;
  plansCompleted: number;
  plansOpen: number;
  plansCancelled: number;
  plansClosedInSameMonth: number;
  plansClosedLater: number;
}

export interface HistoricalExecutionDistribution {
  noConfirmedActivityCount: number;
  belowPlanCount: number;
  nearPlanCount: number;
  atPlanCount: number;
  abovePlanCount: number;
  totalPlansEvaluated: number;
}

export interface HistoricalActivityConsistency {
  monthsWithPurchaseActivity: number;
  monthsWithoutPurchaseActivity: number;
  activityRatePercent: number;
}

export interface HistoricalGoalMonthActivity {
  monthsWithGoal: number;
  monthsWithGoalAndPurchaseActivity: number;
  monthsWithGoalWithoutPurchaseActivity: number;
  activityRateInGoalMonthsPercent: number;
}

export interface HistoricalCandidateReview {
  monthsWithCandidates: number;
  plansWithCandidates: number;
  openPlansWithCandidates: number;
  completedPlansWithCandidates: number;
  candidateTransactionCount: number;
  candidateByCurrency: MoneyByCurrency;
}

export interface HistoricalCurrencyExecutionRatio {
  plannedCents: number;
  confirmedCents: number;
  percent: number;
}

export interface HistoricalMoneyByCurrency {
  plannedByCurrency: MoneyByCurrency;
  confirmedByCurrency: MoneyByCurrency;
  candidateByCurrency: MoneyByCurrency;
  purchaseActivityByCurrency: MoneyByCurrency;
  confirmedToPlannedPercentByCurrency: Record<string, HistoricalCurrencyExecutionRatio>;
}

export interface HistoricalStreaks {
  longestPurchaseActivityStreak: number;
  currentPurchaseActivityStreak: number;
  longestGoalMonthWithActivityStreak: number;
}

export interface HistoricalPlanCreationPattern {
  monthsWithMultiplePlans: number;
}

export interface HistoricalContributionDataQuality {
  historicalValuationAvailable: false;
  historicalTargetsAvailable: false;
  monthsAnalyzed: number;
  monthsWithLedgerData: number;
  currencyMismatchCount: number;
}

export interface HistoricalContributionSafeCopy {
  historicalValuationNote: string;
  historicalTargetNote: string;
  cashSourceNote: string;
  multiCurrencyNote: string;
  behavioralScoringNote: string;
}

export interface HistoricalContributionInsights {
  portfolioId: string;
  period: {
    fromMonth: string;
    toMonth: string;
    monthsInRange: number;
  };
  overview: {
    monthsInRange: number;
    monthsWithGoal: number;
    monthsWithPlan: number;
    monthsWithPurchaseActivity: number;
    monthsWithConfirmedPlanActivity: number;
    patternInsightsAvailable: boolean;
  };
  goalCoverage: HistoricalGoalCoverage;
  planCoverage: HistoricalPlanCoverage;
  planCompletion: HistoricalPlanCompletion;
  executionDistribution: HistoricalExecutionDistribution;
  activityConsistency: HistoricalActivityConsistency;
  goalMonthActivity: HistoricalGoalMonthActivity;
  candidateReview: HistoricalCandidateReview;
  moneyByCurrency: HistoricalMoneyByCurrency;
  streaks: HistoricalStreaks;
  planCreationPattern: HistoricalPlanCreationPattern;
  insights: HistoricalContributionInsightItem[];
  dataQuality: HistoricalContributionDataQuality;
  safeCopy: HistoricalContributionSafeCopy;
  modelVersion: string;
}

// ---------------------------------------------------------------------------
// Pure Helpers
// ---------------------------------------------------------------------------

/**
 * Classifies an individual contribution plan into canonical execution bands.
 *
 * Thresholds:
 * - NO_CONFIRMED_ACTIVITY: confirmedCents == 0
 * - BELOW_PLAN: confirmedCents > 0 and < 90% of plannedCents
 * - NEAR_PLAN: >= 90% and < 100% of plannedCents
 * - AT_PLAN: >= 100% and <= 110% of plannedCents
 * - ABOVE_PLAN: > 110% of plannedCents (or plannedCents == 0 with confirmed > 0)
 */
export function classifyPlanExecutionBand(params: {
  plannedCents: number;
  confirmedCents: number;
}): ContributionExecutionBand {
  const { plannedCents, confirmedCents } = params;

  if (confirmedCents <= 0) {
    return CONTRIBUTION_EXECUTION_BANDS.NO_CONFIRMED_ACTIVITY;
  }
  if (plannedCents <= 0) {
    return CONTRIBUTION_EXECUTION_BANDS.ABOVE_PLAN;
  }

  const ratio = confirmedCents / plannedCents;

  if (ratio < 0.9) {
    return CONTRIBUTION_EXECUTION_BANDS.BELOW_PLAN;
  }
  if (ratio < 1.0) {
    return CONTRIBUTION_EXECUTION_BANDS.NEAR_PLAN;
  }
  if (ratio <= 1.1) {
    return CONTRIBUTION_EXECUTION_BANDS.AT_PLAN;
  }
  return CONTRIBUTION_EXECUTION_BANDS.ABOVE_PLAN;
}

/**
 * Computes descriptive purchase activity and goal-aligned activity streaks.
 *
 * Streaks rules:
 * - longestPurchaseActivityStreak: longest continuous sequence of months with purchaseActivity.
 * - currentPurchaseActivityStreak: current continuous sequence ending at the latest month.
 * - longestGoalMonthWithActivityStreak: continuous sequence of GOAL months with purchase activity.
 *   CRITICAL: Months WITHOUT a goal DO NOT break the goal-month streak because they were not eligible.
 */
export function calculateStreaks(months: PortfolioMonthlyProgressEntryDto[]): HistoricalStreaks {
  if (months.length === 0) {
    return {
      longestPurchaseActivityStreak: 0,
      currentPurchaseActivityStreak: 0,
      longestGoalMonthWithActivityStreak: 0,
    };
  }

  // 1. Longest Purchase Activity Streak
  let longestPurchase = 0;
  let currentRun = 0;
  for (const m of months) {
    if (m.purchaseTransactionCount > 0) {
      currentRun++;
      if (currentRun > longestPurchase) {
        longestPurchase = currentRun;
      }
    } else {
      currentRun = 0;
    }
  }

  // 2. Current Purchase Activity Streak (from the latest month backwards)
  let currentPurchase = 0;
  for (let i = months.length - 1; i >= 0; i--) {
    if (months[i]!.purchaseTransactionCount > 0) {
      currentPurchase++;
    } else {
      break;
    }
  }

  // 3. Longest Goal-Aligned Streak (months with goal configured)
  // Months without a goal are non-eligible and DO NOT break this streak.
  const goalMonths = months.filter((m) => m.goal !== null);
  let longestGoalRun = 0;
  let currentGoalRun = 0;
  for (const gm of goalMonths) {
    if (gm.purchaseTransactionCount > 0) {
      currentGoalRun++;
      if (currentGoalRun > longestGoalRun) {
        longestGoalRun = currentGoalRun;
      }
    } else {
      currentGoalRun = 0;
    }
  }

  return {
    longestPurchaseActivityStreak: longestPurchase,
    currentPurchaseActivityStreak: currentPurchase,
    longestGoalMonthWithActivityStreak: longestGoalRun,
  };
}

// ---------------------------------------------------------------------------
// Main Pure Domain Engine
// ---------------------------------------------------------------------------

/**
 * Derives comprehensive historical contribution discipline insights from an existing
 * APP-16Y monthly progress timeline.
 *
 * Rules:
 * - 100% deterministic pure function (same inputs => same outputs, same order).
 * - Zero side effects, zero DB queries, zero external provider calls.
 * - Multi-currency aggregates are strictly isolated.
 * - Explicit denominators on all proportions.
 * - Pattern insights require at least 3 months of history.
 */
export function deriveHistoricalContributionInsights(
  timeline: PortfolioMonthlyProgressTimelineResult,
): HistoricalContributionInsights {
  const months = timeline.months ?? [];
  const monthsInRange = months.length;
  const fromMonth = timeline.fromMonth ?? (months[0]?.competence ?? '');
  const toMonth = timeline.toMonth ?? (months[months.length - 1]?.competence ?? '');

  // 1. Month eligibility & counts
  let monthsWithGoal = 0;
  let monthsWithPlan = 0;
  let monthsWithGoalButNoPlan = 0;
  let monthsWithPurchaseActivity = 0;
  let monthsWithConfirmedPlanActivity = 0;
  let monthsWithGoalAndPurchaseActivity = 0;
  let monthsWithGoalWithoutPurchaseActivity = 0;
  let monthsWithMultiplePlans = 0;
  let monthsWithLedgerData = 0;
  let currencyMismatchCount = 0;

  // Flatten all plans across months
  const allPlans: Array<{
    plan: PortfolioMonthlyProgressEntryDto['plans'][number];
    monthCompetence: string;
  }> = [];

  for (const m of months) {
    const hasGoal = m.goal !== null;
    const hasPlan = m.plans.length > 0;
    const hasPurchase = m.purchaseTransactionCount > 0;
    const hasLedger = m.purchaseTransactionCount > 0 || m.sellTransactionCount > 0;

    let hasConfirmedPlan = false;
    for (const p of m.plans) {
      allPlans.push({ plan: p, monthCompetence: m.competence });
      if (p.confirmedCents > 0) {
        hasConfirmedPlan = true;
      }
    }

    if (hasGoal) {
      monthsWithGoal++;
      if (!hasPlan) {
        monthsWithGoalButNoPlan++;
      }
      if (hasPurchase) {
        monthsWithGoalAndPurchaseActivity++;
      } else {
        monthsWithGoalWithoutPurchaseActivity++;
      }
    }

    if (hasPlan) {
      monthsWithPlan++;
    }
    if (m.plans.length > 1) {
      monthsWithMultiplePlans++;
    }
    if (hasPurchase) {
      monthsWithPurchaseActivity++;
    }
    if (hasConfirmedPlan) {
      monthsWithConfirmedPlanActivity++;
    }
    if (hasLedger) {
      monthsWithLedgerData++;
    }
    if (m.dataQuality?.currencyMismatchCount) {
      currencyMismatchCount += m.dataQuality.currencyMismatchCount;
    }
  }

  const monthsWithoutPurchaseActivity = Math.max(0, monthsInRange - monthsWithPurchaseActivity);

  // Percentages with 1 decimal place
  const goalCoveragePercent =
    monthsInRange > 0 ? Math.round((monthsWithGoal / monthsInRange) * 1000) / 10 : 0;
  const planCoveragePercent =
    monthsInRange > 0 ? Math.round((monthsWithPlan / monthsInRange) * 1000) / 10 : 0;
  const activityRatePercent =
    monthsInRange > 0 ? Math.round((monthsWithPurchaseActivity / monthsInRange) * 1000) / 10 : 0;
  const activityRateInGoalMonthsPercent =
    monthsWithGoal > 0
      ? Math.round((monthsWithGoalAndPurchaseActivity / monthsWithGoal) * 1000) / 10
      : 0;

  // 2. Plan Completion & Close Timing
  let plansCreated = 0;
  let plansCompleted = 0;
  let plansOpen = 0;
  let plansCancelled = 0;
  let plansClosedInSameMonth = 0;
  let plansClosedLater = 0;

  // 3. Execution Distribution
  let noConfirmedActivityCount = 0;
  let belowPlanCount = 0;
  let nearPlanCount = 0;
  let atPlanCount = 0;
  let abovePlanCount = 0;

  // 4. Candidate Backlog Review
  let monthsWithCandidates = 0;
  let plansWithCandidates = 0;
  let openPlansWithCandidates = 0;
  let completedPlansWithCandidates = 0;
  let candidateTransactionCount = 0;
  const candidateByCurrency: MoneyByCurrency = {};

  for (const m of months) {
    let monthHadCandidates = false;
    if ((m.totalCandidateTransactionCount ?? 0) > 0 || (m.totalCandidateCents ?? 0) > 0) {
      monthHadCandidates = true;
    }
    if (m.candidateByCurrency) {
      for (const [, item] of Object.entries(m.candidateByCurrency)) {
        if (item.cents > 0 || (item.transactionCount ?? 0) > 0) {
          monthHadCandidates = true;
        }
      }
    }
    if (monthHadCandidates) {
      monthsWithCandidates++;
    }
  }

  for (const { plan, monthCompetence } of allPlans) {
    plansCreated++;
    if (plan.status === 'COMPLETED') {
      plansCompleted++;
      if (plan.completedAt) {
        const completedComp =
          typeof plan.completedAt === 'string' ? plan.completedAt.slice(0, 7) : '';
        const plannedComp = plan.plannedDate.slice(0, 7) || monthCompetence;
        if (completedComp === plannedComp) {
          plansClosedInSameMonth++;
        } else if (completedComp > plannedComp) {
          plansClosedLater++;
        }
      }
    } else if (plan.status === 'PLANNED') {
      plansOpen++;
    } else if (plan.status === 'CANCELLED') {
      plansCancelled++;
    }

    // Execution band classification (evaluates non-cancelled plans, or all evaluated plans)
    const band = classifyPlanExecutionBand({
      plannedCents: plan.plannedCents,
      confirmedCents: plan.confirmedCents,
    });

    switch (band) {
      case CONTRIBUTION_EXECUTION_BANDS.NO_CONFIRMED_ACTIVITY:
        noConfirmedActivityCount++;
        break;
      case CONTRIBUTION_EXECUTION_BANDS.BELOW_PLAN:
        belowPlanCount++;
        break;
      case CONTRIBUTION_EXECUTION_BANDS.NEAR_PLAN:
        nearPlanCount++;
        break;
      case CONTRIBUTION_EXECUTION_BANDS.AT_PLAN:
        atPlanCount++;
        break;
      case CONTRIBUTION_EXECUTION_BANDS.ABOVE_PLAN:
        abovePlanCount++;
        break;
    }

    // Candidate evaluation
    const planCandidateTxs = plan.candidateTransactionCount ?? 0;
    const planCandidateCents = plan.candidateCents ?? 0;
    if (planCandidateTxs > 0 || planCandidateCents > 0) {
      plansWithCandidates++;
      candidateTransactionCount += planCandidateTxs;

      const curr = (plan.currency || 'BRL').toUpperCase();
      const existing = candidateByCurrency[curr] ?? {
        currency: curr,
        cents: 0,
        amount: '0.00',
        transactionCount: 0,
      };
      const newCents = existing.cents + planCandidateCents;
      candidateByCurrency[curr] = {
        currency: curr,
        cents: newCents,
        amount: (newCents / 100).toFixed(2),
        transactionCount: (existing.transactionCount ?? 0) + planCandidateTxs,
      };

      if (plan.status === 'PLANNED') {
        openPlansWithCandidates++;
      } else if (plan.status === 'COMPLETED') {
        completedPlansWithCandidates++;
      }
    }
  }

  // If summary has higher-level candidate aggregates, unify safely
  if (timeline.summary?.totalCandidateByCurrency) {
    for (const [curr, item] of Object.entries(timeline.summary.totalCandidateByCurrency)) {
      if (!candidateByCurrency[curr] && (item.cents > 0 || (item.transactionCount ?? 0) > 0)) {
        candidateByCurrency[curr] = { ...item };
      }
    }
  }

  // 5. Streaks
  const streaks = calculateStreaks(months);

  // 6. Money aggregates by currency (from timeline summary)
  const plannedByCurrency: MoneyByCurrency = timeline.summary?.totalPlannedByCurrency ?? {};
  const confirmedByCurrency: MoneyByCurrency = timeline.summary?.totalConfirmedByCurrency ?? {};
  const candidateByCurrSummary: MoneyByCurrency =
    Object.keys(candidateByCurrency).length > 0
      ? candidateByCurrency
      : (timeline.summary?.totalCandidateByCurrency ?? {});
  const purchaseActivityByCurrency: MoneyByCurrency =
    timeline.summary?.totalPurchaseActivityByCurrency ?? {};

  // Confirmed to planned percent by currency
  const confirmedToPlannedPercentByCurrency: Record<string, HistoricalCurrencyExecutionRatio> = {};
  const allCurrencies = Array.from(
    new Set([
      ...Object.keys(plannedByCurrency),
      ...Object.keys(confirmedByCurrency),
      ...Object.keys(purchaseActivityByCurrency),
    ]),
  ).sort();

  for (const curr of allCurrencies) {
    const pCents = plannedByCurrency[curr]?.cents ?? 0;
    const cCents = confirmedByCurrency[curr]?.cents ?? 0;
    const pct = pCents > 0 ? Math.round((cCents / pCents) * 1000) / 10 : 0;
    confirmedToPlannedPercentByCurrency[curr] = {
      plannedCents: pCents,
      confirmedCents: cCents,
      percent: pct,
    };
  }

  // 7. Minimum history & Pattern eligibility (>= 3 months)
  const patternInsightsAvailable = monthsInRange >= 3;

  // 8. Canonical Deterministic Insights
  const insightsMap = new Map<HistoricalContributionInsightCode, HistoricalContributionInsightItem>();

  // A. OPEN_PLAN_CANDIDATES (ATTENTION)
  if (openPlansWithCandidates > 0) {
    insightsMap.set('OPEN_PLAN_CANDIDATES', {
      code: 'OPEN_PLAN_CANDIDATES',
      severity: 'ATTENTION',
      title: 'Planos abertos com transações candidatas',
      description: `${openPlansWithCandidates} plano(s) aberto(s) possui(em) correspondências candidatas pendentes de revisão.`,
      supportingMetrics: {
        openPlansWithCandidates,
        candidateTransactionCount,
      },
    });
  }

  // B. CURRENCY_MISMATCH (ATTENTION)
  if (currencyMismatchCount > 0) {
    insightsMap.set('CURRENCY_MISMATCH', {
      code: 'CURRENCY_MISMATCH',
      severity: 'ATTENTION',
      title: 'Incompatibilidade de moedas identificada',
      description: `${currencyMismatchCount} ocorrência(s) de transações ou planos com moedas divergentes registradas no histórico.`,
      supportingMetrics: {
        currencyMismatchCount,
      },
    });
  }

  // C. GOAL_COVERAGE (INFO)
  if (monthsInRange > 0) {
    insightsMap.set('GOAL_COVERAGE', {
      code: 'GOAL_COVERAGE',
      severity: 'INFO',
      title: 'Cobertura de metas mensais',
      description: `Meta mensal configurada em ${monthsWithGoal} de ${monthsInRange} competências (${goalCoveragePercent}%).`,
      supportingMetrics: {
        monthsWithGoal,
        monthsInRange,
        coveragePercent: goalCoveragePercent,
      },
    });
  }

  // D. PLAN_COVERAGE (INFO)
  if (monthsInRange > 0) {
    let planDesc = `Planos criados em ${monthsWithPlan} de ${monthsInRange} competências (${planCoveragePercent}%).`;
    if (monthsWithGoalButNoPlan > 0) {
      planDesc += ` Em ${monthsWithGoalButNoPlan} competência(s) com meta configurada não houve plano registrado.`;
    }
    insightsMap.set('PLAN_COVERAGE', {
      code: 'PLAN_COVERAGE',
      severity: 'INFO',
      title: 'Planejamento de aportes',
      description: planDesc,
      supportingMetrics: {
        monthsWithPlan,
        monthsWithGoal,
        monthsWithGoalButNoPlan,
        monthsInRange,
        planCoveragePercent,
      },
    });
  }

  // E. PURCHASE_ACTIVITY_PATTERN (INFO - requires patternInsightsAvailable)
  if (patternInsightsAvailable) {
    insightsMap.set('PURCHASE_ACTIVITY_PATTERN', {
      code: 'PURCHASE_ACTIVITY_PATTERN',
      severity: 'INFO',
      title: 'Regularidade de compras no ledger',
      description: `Compras registradas em ${monthsWithPurchaseActivity} de ${monthsInRange} competências (${activityRatePercent}%). Maior sequência contínua: ${streaks.longestPurchaseActivityStreak} mês(es).`,
      supportingMetrics: {
        monthsWithPurchaseActivity,
        monthsInRange,
        activityRatePercent,
        longestPurchaseActivityStreak: streaks.longestPurchaseActivityStreak,
        currentPurchaseActivityStreak: streaks.currentPurchaseActivityStreak,
      },
    });
  }

  // F. CONFIRMED_EXECUTION_PATTERN (INFO - requires patternInsightsAvailable & plansCreated > 0)
  if (patternInsightsAvailable && plansCreated > 0) {
    insightsMap.set('CONFIRMED_EXECUTION_PATTERN', {
      code: 'CONFIRMED_EXECUTION_PATTERN',
      severity: 'INFO',
      title: 'Execução financeira dos planos',
      description: `Dos ${plansCreated} plano(s) avaliado(s): ${atPlanCount} dentro da faixa planejada, ${nearPlanCount} próximo(s), ${belowPlanCount} abaixo, ${abovePlanCount} acima e ${noConfirmedActivityCount} sem atividade confirmada.`,
      supportingMetrics: {
        totalPlansEvaluated: plansCreated,
        atPlanCount,
        nearPlanCount,
        belowPlanCount,
        abovePlanCount,
        noConfirmedActivityCount,
      },
    });
  }

  // G. COMPLETED_PLAN_UNRESOLVED_CANDIDATES (INFO)
  if (completedPlansWithCandidates > 0) {
    insightsMap.set('COMPLETED_PLAN_UNRESOLVED_CANDIDATES', {
      code: 'COMPLETED_PLAN_UNRESOLVED_CANDIDATES',
      severity: 'INFO',
      title: 'Planos concluídos com possíveis correspondências',
      description: `${completedPlansWithCandidates} plano(s) concluído(s) possui(em) possíveis correspondências no período que não foram vinculadas antes da conclusão.`,
      supportingMetrics: {
        completedPlansWithCandidates,
      },
    });
  }

  // H. MULTI_CURRENCY_ACTIVITY (INFO - if multiple currencies)
  if (allCurrencies.length > 1) {
    insightsMap.set('MULTI_CURRENCY_ACTIVITY', {
      code: 'MULTI_CURRENCY_ACTIVITY',
      severity: 'INFO',
      title: 'Atividade em múltiplas moedas',
      description: `Planos e compras identificados em moedas distintas (${allCurrencies.join(
        ', ',
      )}). Totais e execuções são mantidos isolados sem conversão cambial.`,
      supportingMetrics: {
        currenciesCount: allCurrencies.length,
        currencies: allCurrencies.join(','),
      },
    });
  }

  // I. HISTORICAL_VALUATION_UNAVAILABLE (INFO)
  insightsMap.set('HISTORICAL_VALUATION_UNAVAILABLE', {
    code: 'HISTORICAL_VALUATION_UNAVAILABLE',
    severity: 'INFO',
    title: 'Valuation histórico indisponível',
    description:
      'Métricas de rentabilidade e evolução patrimonial não são calculadas retroativamente devido à ausência de valuation histórico auditável.',
    supportingMetrics: {
      historicalValuationAvailable: false,
    },
  });

  // Sort canonical deterministically
  const sortedInsights: HistoricalContributionInsightItem[] = [];
  for (const code of CANONICAL_INSIGHT_ORDER) {
    const item = insightsMap.get(code);
    if (item) {
      sortedInsights.push(item);
    }
  }

  // Safe copy definitions
  const safeCopy: HistoricalContributionSafeCopy = {
    historicalValuationNote:
      'Valuation histórico não disponível; apenas patrimônio da competência mais recente foi avaliado quando disponível.',
    historicalTargetNote:
      'Targets de alocação históricos não disponíveis; metas não são retroprojetadas.',
    cashSourceNote:
      'Compras registradas no ledger refletem transações BUY executadas; não inferem aporte de capital externo nem saldo em conta.',
    multiCurrencyNote:
      'Valores em moedas distintas são totalizados de forma isolada; nenhuma conversão cambial (FX) é aplicada.',
    behavioralScoringNote:
      'Análise puramente descritiva da execução de planos e histórico de compras; não constitui nota de disciplina, ranking ou avaliação comportamental.',
  };

  return {
    portfolioId: timeline.portfolioId,
    period: {
      fromMonth,
      toMonth,
      monthsInRange,
    },
    overview: {
      monthsInRange,
      monthsWithGoal,
      monthsWithPlan,
      monthsWithPurchaseActivity,
      monthsWithConfirmedPlanActivity,
      patternInsightsAvailable,
    },
    goalCoverage: {
      monthsInRange,
      monthsWithGoal,
      coveragePercent: goalCoveragePercent,
    },
    planCoverage: {
      monthsInRange,
      monthsWithGoal,
      monthsWithPlan,
      monthsWithGoalButNoPlan,
      planCoveragePercent,
    },
    planCompletion: {
      plansCreated,
      plansCompleted,
      plansOpen,
      plansCancelled,
      plansClosedInSameMonth,
      plansClosedLater,
    },
    executionDistribution: {
      noConfirmedActivityCount,
      belowPlanCount,
      nearPlanCount,
      atPlanCount,
      abovePlanCount,
      totalPlansEvaluated: plansCreated,
    },
    activityConsistency: {
      monthsWithPurchaseActivity,
      monthsWithoutPurchaseActivity,
      activityRatePercent,
    },
    goalMonthActivity: {
      monthsWithGoal,
      monthsWithGoalAndPurchaseActivity,
      monthsWithGoalWithoutPurchaseActivity,
      activityRateInGoalMonthsPercent,
    },
    candidateReview: {
      monthsWithCandidates,
      plansWithCandidates,
      openPlansWithCandidates,
      completedPlansWithCandidates,
      candidateTransactionCount,
      candidateByCurrency: candidateByCurrSummary,
    },
    moneyByCurrency: {
      plannedByCurrency,
      confirmedByCurrency,
      candidateByCurrency: candidateByCurrSummary,
      purchaseActivityByCurrency,
      confirmedToPlannedPercentByCurrency,
    },
    streaks,
    planCreationPattern: {
      monthsWithMultiplePlans,
    },
    insights: sortedInsights,
    dataQuality: {
      historicalValuationAvailable: false,
      historicalTargetsAvailable: false,
      monthsAnalyzed: monthsInRange,
      monthsWithLedgerData,
      currencyMismatchCount,
    },
    safeCopy,
    modelVersion: OPPORTUNITY_MODEL_VERSION,
  };
}
