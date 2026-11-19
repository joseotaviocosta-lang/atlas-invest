import { describe, it, expect } from 'vitest';
import { mapEquityRegimesToCategories } from '../../apps/api/src/application/fiscal/equity-regime-category.read-model';
import type { EquityMonthlyFiscalReadModel } from '../../apps/api/src/application/fiscal/equity-monthly-fiscal-replay.service';

/**
 * APP-22G-R2 — 4G as the canonical Brazilian equity path.
 *
 * The canonical read model must expose equity ONLY from the 4G engine, verbatim:
 * no recalculation, no duplicated rule constants, one classification, one
 * regime segregation. These tests pin that contract.
 */

function category(overrides: Record<string, unknown> = {}) {
  return {
    status: 'COMPLETE',
    reasonCode: null,
    grossSales: '5000',
    threshold: '20000',
    exemptionStatus: 'NOT_APPLICABLE',
    matchedQuantity: null,
    currentResult: '0',
    openingLoss: '0',
    lossAdded: '0',
    lossConsumed: '0',
    closingLoss: '0',
    taxableBaseBeforeRate: '0',
    electionStatus: 'NOT_REQUIRED',
    taxRate: '15',
    grossTax: '0',
    irrfOpening: '0',
    irrfCurrent: '0',
    irrfUsed: '0',
    irrfClosing: '0',
    irrfTerminalStatus: null,
    netTaxBefore6015Aggregation: '0',
    ruleId: 'BR-EQUITY-NORMAL',
    ruleVersion: '1.0.0',
    ...overrides,
  };
}

function equity(overrides: Partial<EquityMonthlyFiscalReadModel> = {}): EquityMonthlyFiscalReadModel {
  return {
    competence: '2026-10',
    status: 'COMPLETE',
    reasonCode: null,
    normal: category(),
    dayTrade: category({
      grossSales: '0',
      currentResult: '0',
      ruleId: 'BR-EQUITY-DAY-TRADE',
      taxRate: '20',
      exemptionStatus: 'NOT_APPLICABLE',
    }),
    compensationElection: {
      required: false,
      status: 'NOT_REQUIRED',
      currentValue: null,
      version: null,
      fingerprint: null,
    },
    ruleVersions: ['BR-EQUITY-NORMAL@1.0.0'],
    ...overrides,
  } as EquityMonthlyFiscalReadModel;
}

describe('APP-22G-R2: canonical equity rows come from the 4G engine', () => {
  it('copies 4G common figures verbatim (no recalculation)', () => {
    const rows = mapEquityRegimesToCategories(
      equity({
        normal: category({
          grossSales: '12304',
          currentResult: '6416',
          exemptionStatus: 'EXEMPT',
          taxableBaseBeforeRate: '0',
          netTaxBefore6015Aggregation: '0',
        }),
      }),
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      category: 'BRAZILIAN_EQUITY',
      regime: 'COMMON',
      status: 'COMPLETE',
      ruleId: 'BR-EQUITY-NORMAL',
      ruleVersion: '1.0.0',
      exemptionApplied: true,
      ratePercentage: '15',
    });
    expect(rows[0]!.grossSales.amount).toBe('12304');
    expect(rows[0]!.realizedResult.amount).toBe('6416');
    expect(rows[0]!.taxDue?.amount).toBe('0');
    expect(rows[0]!.exemptionStatus).toBe('EXEMPT');
  });

  it('never fabricates a day-trade row when the regime had no activity', () => {
    const rows = mapEquityRegimesToCategories(equity());
    expect(rows.map((r) => r.regime)).toEqual(['COMMON']);
  });

  it('emits a day-trade row when that regime has activity (separate buckets)', () => {
    const rows = mapEquityRegimesToCategories(
      equity({
        normal: category({ grossSales: '10000', currentResult: '500', netTaxBefore6015Aggregation: '75' }),
        dayTrade: category({
          grossSales: '4000',
          currentResult: '1000',
          netTaxBefore6015Aggregation: '200',
          exemptionStatus: 'NOT_APPLICABLE',
          ruleId: 'BR-EQUITY-DAY-TRADE',
          taxRate: '20',
          matchedQuantity: '400',
        }),
      }),
    );

    expect(rows).toHaveLength(2);
    const [common, dayTrade] = rows;
    expect(common!.regime).toBe('COMMON');
    expect(common!.taxDue?.amount).toBe('75');
    expect(common!.ratePercentage).toBe('15');
    expect(dayTrade!.regime).toBe('DAY_TRADE');
    expect(dayTrade!.taxDue?.amount).toBe('200');
    expect(dayTrade!.ratePercentage).toBe('20');
    expect(dayTrade!.matchedQuantity).toBe('400');
    // Day trade is never exempt and never shares the common loss balance.
    expect(dayTrade!.exemptionApplied).toBe(false);
    expect(dayTrade!.openingLossBalance.amount).toBe('0');
  });

  it('blocked 4G month yields BLOCKED rows with no tax conclusion', () => {
    const rows = mapEquityRegimesToCategories(
      equity({
        status: 'BLOCKED',
        reasonCode: 'MISSING_CANONICAL_COST_BASIS',
        normal: category({ reasonCode: 'MISSING_CANONICAL_COST_BASIS' }),
      }),
    );

    expect(rows[0]!.status).toBe('BLOCKED');
    expect(rows[0]!.taxDue).toBeNull();
    expect(rows[0]!.ratePercentage).toBeNull();
    expect(rows[0]!.qualityIssues).toContain('MISSING_CANONICAL_COST_BASIS');
  });

  it('FII never enters the equity mapping and vice-versa', () => {
    // The mapper only ever returns BRAZILIAN_EQUITY rows.
    const rows = mapEquityRegimesToCategories(equity());
    expect(rows.every((row) => row.category === 'BRAZILIAN_EQUITY')).toBe(true);
    // And an absent equity block produces nothing (FII path stays untouched).
    expect(mapEquityRegimesToCategories(null)).toEqual([]);
    expect(mapEquityRegimesToCategories(undefined)).toEqual([]);
  });

  it('preserves rule identity/version for audit (source metadata survives)', () => {
    const rows = mapEquityRegimesToCategories(equity());
    expect(rows[0]!.ruleId).toBe('BR-EQUITY-NORMAL');
    expect(rows[0]!.ruleVersion).toBe('1.0.0');
    expect(rows[0]!.ruleSetStatus).toBe('VERIFIED');
  });
});
