import {
  deriveLiabilityStatusFromCategoryStatuses,
  type TaxCategoryLiabilityStatus,
} from '@atlas/tax-engine';

/**
 * APP-22H — canonical "does this category carry taxable activity in the
 * competence?" predicate (single definition for the monthly layers).
 *
 * The tax engine reports every category that carries an opening-loss balance so
 * the balance is never lost. A category materialized only that way has NO
 * tax-relevant event in the competence: it is INACTIVE and must neither require
 * withholding nor degrade monthly completeness. The engine exposes the fact
 * explicitly (`hasActivity`); the decimal fallback below only exists for shapes
 * produced before that signal (e.g. already-persisted fixtures).
 *
 * Amounts are compared by exact decimal string shape — never float arithmetic.
 */
export interface MonthlyCategoryActivityShape {
  readonly status: string;
  /** Canonical signal from the engine; absent on legacy/derived shapes. */
  readonly hasActivity?: boolean;
  readonly taxDue: { readonly amount: string } | null;
  readonly grossSales: { readonly amount: string };
  readonly realizedResult: { readonly amount: string };
  readonly qualityIssues?: readonly string[];
}

function isNonZeroAmount(value: string): boolean {
  return !/^-?0(?:\.0+)?$/.test(value.trim());
}

export function isActiveMonthlyCategory(row: MonthlyCategoryActivityShape): boolean {
  if (typeof row.hasActivity === 'boolean') return row.hasActivity;
  // Legacy fallback: a resolved zero alone is NOT activity; only real movement is.
  return isNonZeroAmount(row.grossSales.amount) || isNonZeroAmount(row.realizedResult.amount);
}

function normalizeCategoryStatus(status: string): TaxCategoryLiabilityStatus {
  if (status === 'COMPLETE' || status === 'BLOCKED') return status;
  // Unknown/PARTIAL degrade conservatively — never promoted to COMPLETE.
  return 'PARTIAL';
}

/**
 * Month status derived from the canonical (post-merge) category rows.
 * A competence with no active category is NO_ACTIVITY (never a fabricated
 * COMPLETE); an inert category counts as resolved for aggregation purposes.
 */
export function deriveMonthlyLiabilityStatus(
  rows: readonly MonthlyCategoryActivityShape[],
): 'COMPLETE' | 'PARTIAL' | 'BLOCKED' | 'NO_ACTIVITY' {
  if (!rows.some(isActiveMonthlyCategory)) return 'NO_ACTIVITY';
  return deriveLiabilityStatusFromCategoryStatuses(
    rows.map((row) =>
      isActiveMonthlyCategory(row) ? normalizeCategoryStatus(row.status) : 'COMPLETE',
    ),
  );
}

/**
 * Data-quality issues of the competence, restricted to categories that actually
 * carry taxable activity. An inert category cannot create a pendency for the
 * month (it has no event that could require evidence).
 */
export function collectMonthlyQualityIssues(
  rows: readonly MonthlyCategoryActivityShape[],
): string[] {
  const issues = new Set<string>();
  for (const row of rows) {
    if (!isActiveMonthlyCategory(row)) continue;
    for (const issue of row.qualityIssues ?? []) issues.add(issue);
  }
  return [...issues].sort();
}
