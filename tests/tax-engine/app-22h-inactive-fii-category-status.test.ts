import { describe, expect, it } from 'vitest';
import { Money } from '@atlas/domain';
import {
  calculateMonthlyTaxLiability,
  replayMonthlyTaxLiability,
  type FiscalEvent,
  type TaxLossBalance,
  type TaxRuleSet,
  type TaxWithholdingCredit,
} from '@atlas/tax-engine';
import { PRODUCTION_TAX_RULE_REGISTRY } from '../../apps/api/src/application/fiscal/fiscal-rule-registry';
import {
  collectMonthlyQualityIssues,
  deriveMonthlyLiabilityStatus,
  isActiveMonthlyCategory,
} from '../../apps/api/src/application/fiscal/monthly-category-activity';
import { fiscalEvent, income, sale } from './liability-helpers';

/**
 * APP-22H (PILOT-011) — an inactive FII category must not degrade monthly
 * completeness, while a real FII sale must keep failing closed when the canonical
 * IRRF evidence is absent. Loss carryforward is always preserved.
 */

const FII_RULE: TaxRuleSet = PRODUCTION_TAX_RULE_REGISTRY.find(
  (rule) => rule.taxCategory === 'FII',
)!;

function fiiCredit(amount: string): TaxWithholdingCredit[] {
  return [
    {
      category: 'FII',
      currency: 'BRL',
      amount: Money.from(amount, 'BRL'),
      source: 'FISCAL_EVENT',
    },
  ];
}

function openingFiiLoss(amount: string): TaxLossBalance[] {
  return [
    {
      category: 'FII',
      currency: 'BRL',
      amount: Money.from(amount, 'BRL'),
      provenance: 'REPLAY',
    },
  ];
}

function calc(input: {
  events?: FiscalEvent[];
  credits?: TaxWithholdingCredit[];
  opening?: TaxLossBalance[];
  competence?: string;
  ruleSets?: TaxRuleSet[];
}) {
  return calculateMonthlyTaxLiability({
    competence: input.competence ?? '2026-10',
    events: input.events ?? [],
    ruleSets: input.ruleSets ?? PRODUCTION_TAX_RULE_REGISTRY,
    ...(input.credits ? { withholdingCredits: input.credits } : {}),
    ...(input.opening ? { openingLossBalances: input.opening } : {}),
  });
}

function fiiSale(id: string, date: string, proceeds: string, realized?: string): FiscalEvent {
  return sale(id, date, proceeds, realized, 'FII');
}

/** Read-model-shaped row (post-merge canonical categories). */
function row(over: Partial<{
  category: string;
  status: string;
  grossSales: string;
  realizedResult: string;
  taxDue: string | null;
  qualityIssues: string[];
}> = {}) {
  return {
    category: over.category ?? 'FII',
    status: over.status ?? 'COMPLETE',
    grossSales: { amount: over.grossSales ?? '0', currency: 'BRL' },
    realizedResult: { amount: over.realizedResult ?? '0', currency: 'BRL' },
    taxDue: over.taxDue === undefined ? null : over.taxDue === null ? null : { amount: over.taxDue, currency: 'BRL' },
    qualityIssues: over.qualityIssues ?? [],
  };
}

describe('APP-22H — inactive FII category status (PILOT-011)', () => {
  it('CASE 1 — inactive FII with prior loss: no phantom withholding issue', () => {
    const liability = calc({ opening: openingFiiLoss('145.17') });
    const fii = liability.categories.find((c) => c.category === 'FII')!;

    expect(fii.qualityIssues).not.toContain('MISSING_REQUIRED_WITHHOLDING');
    expect(fii.status).toBe('COMPLETE');
    expect(fii.taxDue).not.toBeNull();
    expect(fii.taxDue!.amount).toBe('0');
    // The carryforward balance survives even though the category is inert.
    expect(fii.openingLossBalance.amount).toBe('145.17');
    expect(fii.closingLossBalance.amount).toBe('145.17');
    expect(liability.closingLossBalances.map((b) => b.amount.amount)).toContain('145.17');
    expect(liability.dataQuality.issues ?? []).not.toContain('MISSING_REQUIRED_WITHHOLDING');
  });

  it('CASE 2 — active FII sale without canonical IRRF still fails closed', () => {
    const liability = calc({ events: [fiiSale('s1', '2026-10-10', '2000', '1000')] });
    const fii = liability.categories.find((c) => c.category === 'FII')!;

    expect(fii.qualityIssues).toContain('MISSING_REQUIRED_WITHHOLDING');
    expect(fii.status).toBe('PARTIAL');
    expect(fii.taxDue).toBeNull();
    expect(liability.status).toBe('PARTIAL');
    expect(liability.taxDue).toBeNull();
  });

  it('CASE 3 — active FII sale with verified IRRF produces the normal result', () => {
    const liability = calc({
      events: [fiiSale('s1', '2026-10-10', '2000', '1000')],
      credits: fiiCredit('0.1'),
    });
    const fii = liability.categories.find((c) => c.category === 'FII')!;

    expect(fii.qualityIssues).not.toContain('MISSING_REQUIRED_WITHHOLDING');
    expect(fii.status).toBe('COMPLETE');
    expect(fii.taxBeforeWithholding.amount).toBe('200');
    expect(fii.withholdingApplied.amount).toBe('0.1');
    expect(fii.taxDue!.amount).toBe('199.9');
    expect(liability.status).toBe('COMPLETE');
  });

  it('CASE 4 — buy-only competence requires no withholding', () => {
    const liability = calc({
      events: [fiscalEvent({ id: 'b1', category: 'FII', eventType: 'PURCHASE', date: '2026-10-08' })],
    });

    expect(liability.status).toBe('NO_ACTIVITY');
    expect(liability.categories).toHaveLength(0);
    expect(liability.dataQuality.issues ?? []).not.toContain('MISSING_REQUIRED_WITHHOLDING');
  });

  it('CASE 5 — a competence with no events creates no inactive-category pollution', () => {
    const liability = calc({});

    expect(liability.status).toBe('NO_ACTIVITY');
    expect(liability.categories).toHaveLength(0);
    expect(liability.dataQuality.issues ?? []).toHaveLength(0);
    expect(liability.taxDue?.amount ?? '0').toBe('0');
  });

  it('CASE 6 — loss carryforward is unchanged by the inactivity fix', () => {
    const liability = calc({
      events: [fiiSale('s1', '2026-10-10', '2000', '-500')],
      credits: fiiCredit('0.1'),
      opening: openingFiiLoss('145.17'),
    });
    const fii = liability.categories.find((c) => c.category === 'FII')!;

    expect(fii.lossGenerated.amount).toBe('500');
    expect(fii.closingLossBalance.amount).toBe('645.17');
    expect(fii.taxDue!.amount).toBe('0');
    expect(liability.status).toBe('COMPLETE');
  });

  it('CASE 7 — equity COMPLETE + inactive FII aggregates to COMPLETE', () => {
    const rows = [
      row({ category: 'BRAZILIAN_EQUITY', status: 'COMPLETE', grossSales: '12304', realizedResult: '6416', taxDue: '0' }),
      row({ category: 'FII', status: 'COMPLETE', taxDue: '0', qualityIssues: [] }),
    ];

    expect(rows.some(isActiveMonthlyCategory)).toBe(true);
    expect(deriveMonthlyLiabilityStatus(rows)).toBe('COMPLETE');
    expect(collectMonthlyQualityIssues(rows)).toEqual([]);
  });

  it('CASE 8 — an active FII sale keeps the month PARTIAL when legitimately unresolved', () => {
    const rows = [
      row({ category: 'BRAZILIAN_EQUITY', status: 'COMPLETE', grossSales: '12304', realizedResult: '6416', taxDue: '0' }),
      row({
        category: 'FII',
        status: 'PARTIAL',
        grossSales: '2000',
        realizedResult: '1000',
        taxDue: null,
        qualityIssues: ['MISSING_REQUIRED_WITHHOLDING'],
      }),
    ];

    expect(deriveMonthlyLiabilityStatus(rows)).toBe('PARTIAL');
    expect(collectMonthlyQualityIssues(rows)).toEqual(['MISSING_REQUIRED_WITHHOLDING']);
  });

  it('CASE 9 — prior FII loss survives months with no activity', () => {
    const months = replayMonthlyTaxLiability({
      months: [
        {
          competence: '2026-08',
          events: [fiiSale('s-aug', '2026-08-10', '2000', '-145.17')],
        },
        { competence: '2026-09', events: [] },
        { competence: '2026-10', events: [] },
      ],
      ruleSets: PRODUCTION_TAX_RULE_REGISTRY,
    });

    const august = months.find((m) => m.competence.value === '2026-08')!;
    const september = months.find((m) => m.competence.value === '2026-09')!;
    const october = months.find((m) => m.competence.value === '2026-10')!;

    expect(august.closingLossBalances.find((b) => b.category === 'FII')!.amount.amount).toBe('145.17');
    expect(september.categories.find((c) => c.category === 'FII')!.closingLossBalance.amount).toBe('145.17');
    expect(october.categories.find((c) => c.category === 'FII')!.closingLossBalance.amount).toBe('145.17');
    expect(october.categories.find((c) => c.category === 'FII')!.qualityIssues).not.toContain(
      'MISSING_REQUIRED_WITHHOLDING',
    );
  });

  it('CASE 10 — reactivation applies the preserved loss in the next active month', () => {
    const months = replayMonthlyTaxLiability({
      months: [
        {
          competence: '2026-08',
          events: [fiiSale('s-aug', '2026-08-10', '2000', '-145.17')],
        },
        { competence: '2026-09', events: [] },
        {
          competence: '2026-10',
          events: [fiiSale('s-oct', '2026-10-10', '2000', '1000')],
        },
      ],
      ruleSets: PRODUCTION_TAX_RULE_REGISTRY,
      withholdingCreditsByCompetence: { '2026-08': fiiCredit('0.1') },
    });

    const october = months.find((m) => m.competence.value === '2026-10')!;
    const fii = october.categories.find((c) => c.category === 'FII')!;

    expect(fii.openingLossBalance.amount).toBe('145.17');
    expect(fii.lossApplied.amount).toBe('145.17');
    expect(fii.taxableBaseBeforeLosses.amount).toBe('1000');
    expect(fii.taxableBaseAfterLosses.amount).toBe('854.83');
    expect(fii.closingLossBalance.amount).toBe('0');
    // The sale is active, so the missing IRRF evidence must still fail closed.
    expect(fii.qualityIssues).toContain('MISSING_REQUIRED_WITHHOLDING');
    expect(fii.status).toBe('PARTIAL');
  });

  it('CASE 11 — a category with only an opening loss is inert, never "blocked" by rule coverage', () => {
    const rows = [row({ category: 'FII', status: 'COMPLETE', taxDue: '0' })];
    expect(rows.some(isActiveMonthlyCategory)).toBe(false);
    expect(collectMonthlyQualityIssues(rows)).toEqual([]);
  });

  it('CASE 12 — the withholding requirement stays sale-scoped even though the rule declares a rate', () => {
    const withoutSale = calc({ opening: openingFiiLoss('10') });
    const withSale = calc({
      events: [fiiSale('s1', '2026-10-10', '100', '10')],
      opening: openingFiiLoss('10'),
    });

    expect(FII_RULE.components?.withholding?.ratePercentage).toBeDefined();
    expect(withoutSale.categories[0]!.qualityIssues).not.toContain('MISSING_REQUIRED_WITHHOLDING');
    expect(withSale.categories[0]!.qualityIssues).toContain('MISSING_REQUIRED_WITHHOLDING');
  });

  it('CASE 13 — income-only FII month is active but needs no withholding evidence', () => {
    const liability = calc({
      events: [income('i1', '2026-10-15', '50', 'FII')],
    });
    const fii = liability.categories.find((c) => c.category === 'FII')!;

    expect(fii.hasActivity).toBe(true);
    expect(fii.grossSales.amount).toBe('0');
    expect(fii.taxDue!.amount).toBe('0');
    expect(fii.qualityIssues).not.toContain('MISSING_REQUIRED_WITHHOLDING');
    expect(liability.status).toBe('COMPLETE');
  });

  it('CASE 14 — the explicit engine signal decides activity, never the zero amounts', () => {
    const inert = row({ category: 'FII', status: 'COMPLETE', taxDue: '0' });

    expect(isActiveMonthlyCategory({ ...inert, hasActivity: false })).toBe(false);
    expect(isActiveMonthlyCategory({ ...inert, hasActivity: true })).toBe(true);
    expect(deriveMonthlyLiabilityStatus([{ ...inert, hasActivity: false }])).toBe('NO_ACTIVITY');
    expect(deriveMonthlyLiabilityStatus([{ ...inert, hasActivity: true }])).toBe('COMPLETE');
  });
});
