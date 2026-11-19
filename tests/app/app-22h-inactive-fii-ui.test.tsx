import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { mapToMonthlyTaxLiabilityViewModel } from '@atlas/ui';
import { FiscalSummaryCards } from '../../apps/atlas-app/src/features/fiscal/components/FiscalSummaryCards';
import { MonthlyAssessmentSection } from '../../apps/atlas-app/src/features/fiscal/components/MonthlyAssessmentSection';

/**
 * APP-22H (PILOT-011): an inactive FII category must not be presented as an
 * assessed category, and a month that is COMPLETE must say so without a
 * fabricated "partial" notice.
 */

const money = (amount: string) => ({ amount, currency: 'BRL' });

function liability(overrides: Record<string, unknown> = {}) {
  return {
    competence: '2026-10',
    status: 'COMPLETE',
    ruleVersions: ['1.0.0'],
    categories: [
      {
        category: 'FII',
        currency: 'BRL',
        status: 'COMPLETE',
        hasActivity: false,
        ruleVersion: '1.0.0',
        ruleSetStatus: 'VERIFIED',
        grossSales: money('0'),
        realizedResult: money('0'),
        taxableRealizedResult: money('0'),
        exemptionApplied: false,
        taxableBaseBeforeLosses: money('0'),
        openingLossBalance: money('145.17'),
        lossApplied: money('0'),
        lossGenerated: money('0'),
        closingLossBalance: money('145.17'),
        taxableBaseAfterLosses: money('0'),
        ratePercentage: '20',
        taxBeforeWithholding: money('0'),
        withholdingAvailable: money('0'),
        withholdingApplied: money('0'),
        taxDue: money('0'),
        qualityIssues: [],
        trace: [],
      },
      {
        category: 'BRAZILIAN_EQUITY',
        regime: 'COMMON',
        currency: 'BRL',
        status: 'COMPLETE',
        hasActivity: true,
        ruleId: 'BR-EQUITY-NORMAL',
        ruleVersion: '1.0.0',
        ruleSetStatus: 'VERIFIED',
        grossSales: money('12304'),
        realizedResult: money('6416'),
        taxableRealizedResult: money('6416'),
        exemptionApplied: true,
        taxableBaseBeforeLosses: money('0'),
        openingLossBalance: money('0'),
        lossApplied: money('0'),
        lossGenerated: money('0'),
        closingLossBalance: money('0'),
        taxableBaseAfterLosses: money('0'),
        ratePercentage: '15',
        taxBeforeWithholding: money('0'),
        withholdingAvailable: money('0'),
        withholdingApplied: money('0'),
        taxDue: money('0'),
        qualityIssues: [],
        trace: [],
      },
    ],
    totalTaxBeforeCredits: money('0'),
    creditsApplied: money('0'),
    taxDue: money('0'),
    openingLossBalances: [],
    closingLossBalances: [
      { category: 'FII', currency: 'BRL', amount: money('145.17'), provenance: 'REPLAY' },
    ],
    dataQuality: { status: 'COMPLETE', issues: [], issueCount: 0 },
    capabilities: {
      foundationOnly: false,
      productionRuleVerified: true,
      withholdingSupported: true,
      taxLiabilitySupported: true,
    },
    calculationVersion: '1',
    engineVersion: '1',
    limitations: [],
    traceSummary: [],
    costEvidenceEnrichment: { enabled: true },
    costBasisBlockers: [],
    ...overrides,
  } as never;
}

describe('APP-22H — inactive FII category in the monthly UI', () => {
  it('does not present an inactive category as assessed (no rate, gain or exemption)', () => {
    const vm = mapToMonthlyTaxLiabilityViewModel(liability())!;
    const fiiOnly = { ...vm, categories: vm.categories.filter((c) => c.regime === undefined) };
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection monthlyLiability={fiiOnly} />
      </MemoryRouter>,
    );
    expect(html).toContain('Sem operações tributáveis no mês');
    expect(html).toContain('inactive-category-note');
    expect(html).not.toContain('Isenta');
    // The inactive FII row must not advertise its 20% statutory rate as if assessed.
    expect(html).not.toContain('20%');
    // No fabricated realized gain for the inert category.
    expect(html).not.toContain('6.416,00');
  });

  it('keeps the equity row fully represented in the same table', () => {
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection monthlyLiability={mapToMonthlyTaxLiabilityViewModel(liability())} />
      </MemoryRouter>,
    );
    expect(html).toContain('6.416,00');
    expect(html).toContain('12.304,00');
    expect(html).toContain('Isenta');
  });

  it('shows a COMPLETE month as "Sem imposto a recolher" and keeps the FII loss', () => {
    const html = renderToString(
      <FiscalSummaryCards
        monthlyLiability={mapToMonthlyTaxLiabilityViewModel(liability())}
        totalPositionsCount={36}
        incompleteCostCount={0}
      />,
    );
    expect(html).toContain('Sem imposto a recolher');
    expect(html).not.toContain('mês parcial');
    expect(html).toContain('145,17');
    expect(html).toContain('6.416,00');
  });

  it('legacy payload without the explicit signal keeps the category active', () => {
    const legacy = liability();
    const vm = mapToMonthlyTaxLiabilityViewModel({
      ...(legacy as unknown as Record<string, unknown>),
      categories: (legacy as unknown as { categories: Record<string, unknown>[] }).categories.map(
        ({ hasActivity: _ignored, ...rest }) => rest,
      ),
    } as never)!;
    expect(vm.categories.every((c) => c.hasActivity)).toBe(true);
  });
});
