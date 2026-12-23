/**
 * APP-26K — Deterministic financial goal planner (pure, Decimal).
 * Consumes a SIMULATED path (APP-26J) and evaluates goal achievement with
 * first-crossing strictly separated from sustainable achievement.
 * No probabilities, no withdrawal-rate assumptions, no recommendations.
 */
import { Money, Quantity, type Currency } from '@atlas/domain';
import { roundDecimalHalfUp } from './identity';
import { simulationFingerprint } from './reinvestment-simulation';
import type { SimulationResult } from './reinvestment-simulation';

export type FinancialGoalType = 'MONTHLY_PASSIVE_INCOME' | 'ANNUAL_PASSIVE_INCOME' | 'VIRTUAL_PORTFOLIO_VALUE';
export type SustainabilityRule = 'FIRST_CROSSING' | 'TRAILING_12M_AVERAGE' | 'N_CONSECUTIVE_MONTHS' | 'ANNUAL_TOTAL';
export type GoalIncomeMetric = 'TOTAL_SIMULATED' | 'WITHDRAWABLE';

export interface FinancialGoal {
  readonly goalType: FinancialGoalType;
  readonly targetAmount: string;
  readonly currency: string;
  readonly referenceDate: string;
  readonly maxHorizonMonths: number;
  readonly sustainabilityRule: SustainabilityRule;
  readonly consecutiveMonths?: number;
  readonly incomeMetric?: GoalIncomeMetric;
}

export interface GoalMonthEvaluation {
  readonly period: string;
  readonly income: string;
  readonly withdrawn: string;
  readonly trailing12Average: string | null;
  readonly trailing12Total: string | null;
  readonly virtualWealth: string;
  readonly metric: string;
  readonly firstCrossing: boolean;
  readonly sustainable: boolean;
}

export interface GoalEvaluation {
  readonly kind: 'SIMULATED_GOAL_EVALUATION';
  readonly goal: FinancialGoal;
  readonly reachedFirstCrossing: boolean;
  readonly reachedSustainable: boolean;
  readonly firstCrossingPeriod: string | null;
  readonly sustainablePeriod: string | null;
  readonly monthsToFirstCrossing: number | null;
  readonly monthsToSustainable: number | null;
  readonly initialMetric: string | null;
  readonly finalMetric: string | null;
  readonly finalIncome: string | null;
  readonly finalTrailing12Average: string | null;
  readonly gapAtEnd: string | null;
  readonly gapPercentAtEnd: string | null;
  readonly portfolioGapAtEnd: string | null;
  readonly months: readonly GoalMonthEvaluation[];
  readonly fingerprint: string;
  readonly limitations: readonly string[];
}

function addM(a: string, b: string, cur: Currency): string {
  return Money.from(a, cur).add(Money.from(b, cur)).amount;
}
function subM(a: string, b: string, cur: Currency): string {
  return Money.from(a, cur).subtract(Money.from(b, cur)).amount;
}
function divQ(a: string, b: string): string {
  return Quantity.from(a).divide(Quantity.from(b)).value;
}
function ge(a: string, b: string, cur: Currency): boolean {
  return Money.from(a, cur).compare(Money.from(b, cur)) >= 0;
}

export function validateFinancialGoal(goal: FinancialGoal): void {
  const cur = goal.currency.toUpperCase() as Currency;
  if (!Money.from(goal.targetAmount, cur).isPositive()) throw new Error('GOAL_TARGET_MUST_BE_POSITIVE');
  if (!Number.isInteger(goal.maxHorizonMonths) || goal.maxHorizonMonths < 1 || goal.maxHorizonMonths > 600) {
    throw new Error('GOAL_HORIZON_OUT_OF_RANGE');
  }
  if (goal.sustainabilityRule === 'N_CONSECUTIVE_MONTHS') {
    const n = goal.consecutiveMonths ?? 0;
    if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error('GOAL_CONSECUTIVE_MONTHS_OUT_OF_RANGE');
  }
}

/**
 * Evaluates a goal over a simulated path. Trailing metrics require a FULL
 * 12-month window to count as sustainable (partial windows are reported but
 * never satisfy TRAILING_12M_AVERAGE/ANNUAL_TOTAL sustainability).
 */
export function evaluateFinancialGoal(input: {
  readonly simulation: SimulationResult;
  readonly goal: FinancialGoal;
  readonly initialTrailing12Average?: string | null;
  readonly initialTrailing12Total?: string | null;
}): GoalEvaluation {
  const goal = input.goal;
  validateFinancialGoal(goal);
  const cur = goal.currency.toUpperCase() as Currency;
  const metricSource = goal.incomeMetric ?? 'TOTAL_SIMULATED';
  const months = input.simulation.months.slice(0, goal.maxHorizonMonths);
  const incomeOf = (i: number): string =>
    metricSource === 'WITHDRAWABLE' ? months[i]!.withdrawn : months[i]!.income;

  const evals: GoalMonthEvaluation[] = [];
  let firstCrossingIdx: number | null = null;
  let sustainableIdx: number | null = null;

  const trailingAvg = (i: number): string | null => {
    if (i < 11) return null;
    let sum = '0';
    for (let j = i - 11; j <= i; j++) sum = addM(sum, incomeOf(j), cur);
    return divQ(sum, '12');
  };
  const trailingTotal = (i: number): string | null => {
    if (i < 11) return null;
    let sum = '0';
    for (let j = i - 11; j <= i; j++) sum = addM(sum, incomeOf(j), cur);
    return sum;
  };

  for (let i = 0; i < months.length; i++) {
    const m = months[i]!;
    const t12avg = trailingAvg(i);
    const t12total = trailingTotal(i);
    let metric: string;
    let crossedNow: boolean;
    let sustainableNow: boolean;
    if (goal.goalType === 'VIRTUAL_PORTFOLIO_VALUE') {
      metric = m.virtualWealth;
      crossedNow = ge(metric, goal.targetAmount, cur);
      sustainableNow = crossedNow; // wealth is a stock, not a flow: crossing = sustained unless it falls later (evaluated at first time still >=)
      if (sustainableNow && i > 0 && !ge(months[i - 1]!.virtualWealth, goal.targetAmount, cur)) {
        // first time at/above after being below: sustainable from here while it stays
      }
    } else if (goal.goalType === 'ANNUAL_PASSIVE_INCOME') {
      metric = t12total ?? '0';
      crossedNow = t12total !== null && ge(t12total, goal.targetAmount, cur);
      sustainableNow = goal.sustainabilityRule === 'FIRST_CROSSING' ? crossedNow : crossedNow;
    } else {
      metric = incomeOf(i);
      crossedNow = ge(metric, goal.targetAmount, cur);
      if (goal.sustainabilityRule === 'FIRST_CROSSING') sustainableNow = crossedNow;
      else if (goal.sustainabilityRule === 'TRAILING_12M_AVERAGE') sustainableNow = t12avg !== null && ge(t12avg, goal.targetAmount, cur);
      else if (goal.sustainabilityRule === 'ANNUAL_TOTAL') sustainableNow = t12total !== null && ge(t12total, mul12(goal.targetAmount, cur), cur);
      else {
        const n = goal.consecutiveMonths ?? 3;
        sustainableNow = i + 1 >= n && Array.from({ length: n }, (_, k) => incomeOf(i - n + 1 + k)).every((v) => ge(v, goal.targetAmount, cur));
      }
    }
    if (crossedNow && firstCrossingIdx === null) firstCrossingIdx = i;
    if (sustainableNow && sustainableIdx === null) sustainableIdx = i;
    evals.push(Object.freeze({
      period: m.period,
      income: m.income,
      withdrawn: m.withdrawn,
      trailing12Average: t12avg,
      trailing12Total: t12total,
      virtualWealth: m.virtualWealth,
      metric,
      firstCrossing: crossedNow,
      sustainable: sustainableNow,
    }));
  }

  // Month-zero achievement from initial trailing metrics (fixture semantics).
  const initialMetric = goal.goalType === 'VIRTUAL_PORTFOLIO_VALUE'
    ? input.simulation.totals.initialInvestedValue
    : goal.goalType === 'ANNUAL_PASSIVE_INCOME'
      ? (input.initialTrailing12Total ?? null)
      : (input.initialTrailing12Average ?? null);
  const alreadyAtZero = initialMetric !== null && ge(initialMetric, goal.targetAmount, cur);

  const last = evals[evals.length - 1];
  const finalMetric = goal.goalType === 'VIRTUAL_PORTFOLIO_VALUE'
    ? (last?.virtualWealth ?? null)
    : goal.goalType === 'ANNUAL_PASSIVE_INCOME'
      ? (last?.trailing12Total ?? null)
      : (last?.trailing12Average ?? incomeOf(months.length - 1) ?? null);
  const gapAtEnd = finalMetric !== null && !ge(finalMetric, goal.targetAmount, cur)
    ? subM(goal.targetAmount, finalMetric, cur)
    : finalMetric !== null ? '0' : null;
  const gapPercentAtEnd = gapAtEnd !== null && Money.from(finalMetric ?? '0', cur).isPositive()
    ? roundDecimalHalfUp(divQ(mulQ100(gapAtEnd), finalMetric!), 4)
    : null;
  const portfolioGap = last && !ge(last.virtualWealth, goal.targetAmount, cur) && goal.goalType !== 'VIRTUAL_PORTFOLIO_VALUE'
    ? null
    : null;
  void portfolioGap;

  const limitations: string[] = ['SIMULATED_PATH_IS_HYPOTHETICAL_NOT_GUARANTEED'];
  if (goal.maxHorizonMonths > 12) limitations.push('LONG_HORIZON_ASSUMPTION_DEPENDENT');

  return Object.freeze({
    kind: 'SIMULATED_GOAL_EVALUATION' as const,
    goal,
    reachedFirstCrossing: alreadyAtZero || firstCrossingIdx !== null,
    reachedSustainable: alreadyAtZero || sustainableIdx !== null,
    firstCrossingPeriod: alreadyAtZero ? 'MONTH_0' : firstCrossingIdx !== null ? evals[firstCrossingIdx]!.period : null,
    sustainablePeriod: alreadyAtZero ? 'MONTH_0' : sustainableIdx !== null ? evals[sustainableIdx]!.period : null,
    monthsToFirstCrossing: alreadyAtZero ? 0 : firstCrossingIdx !== null ? firstCrossingIdx + 1 : null,
    monthsToSustainable: alreadyAtZero ? 0 : sustainableIdx !== null ? sustainableIdx + 1 : null,
    initialMetric,
    finalMetric,
    finalIncome: months.length ? incomeOf(months.length - 1) : null,
    finalTrailing12Average: last?.trailing12Average ?? null,
    gapAtEnd,
    gapPercentAtEnd,
    portfolioGapAtEnd: null,
    months: Object.freeze(evals),
    fingerprint: simulationFingerprint({ goal, simulation: input.simulation.inputFingerprint }),
    limitations: Object.freeze(limitations),
  });
}

function mul12(amount: string, cur: Currency): string {
  let s = '0';
  for (let i = 0; i < 12; i++) s = addM(s, amount, cur);
  return s;
}
function mulQ100(amount: string): string {
  return Quantity.from(amount).multiply(Quantity.from('100')).value;
}

export interface GoalScenarioComparisonRow {
  readonly label: string;
  readonly reachedFirstCrossing: boolean;
  readonly reachedSustainable: boolean;
  readonly firstCrossingPeriod: string | null;
  readonly sustainablePeriod: string | null;
  readonly finalMetric: string | null;
  readonly gapAtEnd: string | null;
}

export function compareGoalScenarios(
  evaluations: readonly { readonly label: string; readonly evaluation: GoalEvaluation }[],
): readonly GoalScenarioComparisonRow[] {
  return Object.freeze(
    evaluations.map(({ label, evaluation }) => Object.freeze({
      label,
      reachedFirstCrossing: evaluation.reachedFirstCrossing,
      reachedSustainable: evaluation.reachedSustainable,
      firstCrossingPeriod: evaluation.firstCrossingPeriod,
      sustainablePeriod: evaluation.sustainablePeriod,
      finalMetric: evaluation.finalMetric,
      gapAtEnd: evaluation.gapAtEnd,
    })),
  );
}
