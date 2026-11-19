import type { EquityMonthlyFiscalReadModel } from './equity-monthly-fiscal-replay.service';
import type { TaxCategoryResultReadModel } from './monthly-tax-liability.read-model';

/**
 * APP-22G-R2 — 4G canonicalization (read-model bridge).
 *
 * The canonical monthly liability read model must present Brazilian equity from
 * the SINGLE authoritative equity engine (4G: `equity-monthly-fiscal-replay`,
 * backed by `equity-production-tax`). This module copies the 4G per-regime
 * numbers verbatim into the canonical category-row shape:
 *
 * - no recalculation (no rate, no loss, no IRRF, no exemption arithmetic);
 * - no duplicated rule constants (ruleId/ruleVersion come from 4G);
 * - foundation `BRAZILIAN_EQUITY` rows are dropped by the caller so the same
 *   economic fact is never presented twice (the 6015 composition already
 *   excludes them for the same reason).
 */

export type EquityRegime = 'COMMON' | 'DAY_TRADE';

export interface EquityRegimeCategoryRow extends TaxCategoryResultReadModel {
  /** Regime selector; only Brazilian equity carries it today. */
  readonly regime: EquityRegime;
  /** Official rule identity used by the 4G engine (verbatim). */
  readonly ruleId: string;
  /** Exemption policy actually evaluated for this regime (verbatim). */
  readonly exemptionStatus: string;
  /** Matched intraday quantity for day trade (verbatim; null when n/a). */
  readonly matchedQuantity: string | null;
}

function money(amount: string, currency = 'BRL'): { amount: string; currency: string } {
  return { amount, currency };
}

/** A regime row exists only when that regime has activity or a carried balance. */
function hasActivity(source: EquityMonthlyFiscalReadModel['normal']): boolean {
  const nonZero = (value: string | null | undefined): boolean =>
    value !== null && value !== undefined && !/^0(?:\.0+)?$/.test(value);
  return (
    nonZero(source.grossSales) ||
    nonZero(source.currentResult) ||
    nonZero(source.closingLoss) ||
    nonZero(source.openingLoss) ||
    nonZero(source.netTaxBefore6015Aggregation) ||
    nonZero(source.irrfUsed)
  );
}

function toRow(
  source: EquityMonthlyFiscalReadModel['normal'],
  regime: EquityRegime,
  overall: EquityMonthlyFiscalReadModel['status'],
): EquityRegimeCategoryRow {
  const blocked = overall === 'BLOCKED';
  const status = blocked ? 'BLOCKED' : source.status;
  const taxDueAmount = blocked ? null : source.netTaxBefore6015Aggregation;
  return {
    category: 'BRAZILIAN_EQUITY',
    regime,
    currency: 'BRL',
    status,
    // The bridge emits a row only when the regime had activity or is blocked.
    hasActivity: true,
    ruleVersion: source.ruleVersion,
    ruleSetStatus: 'VERIFIED',
    ruleId: source.ruleId,
    exemptionStatus: source.exemptionStatus,
    matchedQuantity: source.matchedQuantity,
    grossSales: money(source.grossSales),
    realizedResult: money(source.currentResult),
    taxableRealizedResult: money(
      source.currentResult.startsWith('-') ? '0' : source.currentResult,
    ),
    exemptionApplied: source.exemptionStatus === 'EXEMPT',
    taxableBaseBeforeLosses: money(source.taxableBaseBeforeRate),
    openingLossBalance: money(source.openingLoss),
    lossApplied: money(source.lossConsumed),
    lossGenerated: money(source.lossAdded),
    closingLossBalance: money(source.closingLoss),
    taxableBaseAfterLosses: money(source.taxableBaseBeforeRate),
    ratePercentage: blocked ? null : source.taxRate,
    taxBeforeWithholding: money(blocked ? '0' : source.grossTax),
    withholdingAvailable: money(blocked ? '0' : source.irrfCurrent),
    withholdingApplied: money(blocked ? '0' : source.irrfUsed),
    taxDue: taxDueAmount === null ? null : money(taxDueAmount),
    qualityIssues: blocked && source.reasonCode ? [source.reasonCode] : [],
    trace: [],
  };
}

/**
 * Maps the 4G equity read model to canonical category rows. Only regimes with
 * activity are emitted (no fabricated R$ 0,00 day-trade line).
 */
export function mapEquityRegimesToCategories(
  equity: EquityMonthlyFiscalReadModel | null | undefined,
): EquityRegimeCategoryRow[] {
  if (!equity) return [];
  const rows: EquityRegimeCategoryRow[] = [];
  if (hasActivity(equity.normal) || equity.status === 'BLOCKED') {
    rows.push(toRow(equity.normal, 'COMMON', equity.status));
  }
  if (hasActivity(equity.dayTrade)) {
    rows.push(toRow(equity.dayTrade, 'DAY_TRADE', equity.status));
  }
  return rows;
}
