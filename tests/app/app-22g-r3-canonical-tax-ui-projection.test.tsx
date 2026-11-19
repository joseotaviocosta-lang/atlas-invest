import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { mapToMonthlyTaxLiabilityViewModel } from '@atlas/ui';
import { FiscalSummaryCards } from '../../apps/atlas-app/src/features/fiscal/components/FiscalSummaryCards';
import { MonthlyAssessmentSection } from '../../apps/atlas-app/src/features/fiscal/components/MonthlyAssessmentSection';
import { DarfGuidanceCard } from '../../apps/atlas-app/src/features/fiscal/components/DarfGuidanceCard';

/**
 * APP-22G-R3 (PILOT-010): the UI must project the canonical 4G result verbatim.
 * Realized gain (6416) and taxable base (0, exempt) are DIFFERENT truths and
 * zero tax is NOT a payable DARF.
 */

const money = (amount: string) => ({ amount, currency: 'BRL' });

function rawLiability(overrides: Record<string, unknown> = {}) {
  return {
    competence: '2026-10',
    status: 'PARTIAL',
    ruleVersions: ['1.0.0'],
    categories: [
      {
        category: 'BRAZILIAN_EQUITY',
        regime: 'COMMON',
        currency: 'BRL',
        status: 'COMPLETE',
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
    closingLossBalances: [],
    dataQuality: { status: 'OK', issues: [], issueCount: 0 },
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

describe('APP-22G-R3: canonical 4G result projected into the monthly UI', () => {
  it('keeps realized gain and taxable base independent (exempt month)', () => {
    const vm = mapToMonthlyTaxLiabilityViewModel(rawLiability())!;
    const row = vm.categories[0]!;
    expect(row.realizedResultFormatted).toContain('6.416,00');
    expect(row.taxableBaseBeforeLossesFormatted).toContain('0,00');
    expect(row.exemptionApplied).toBe(true);
    expect(row.taxDueFormatted).toContain('0,00');
    expect(row.regime).toBe('COMMON');
  });

  it('zero tax is not a payable DARF (hasTaxDue false), positive tax is', () => {
    expect(mapToMonthlyTaxLiabilityViewModel(rawLiability())!.hasTaxDue).toBe(false);

    const payable = rawLiability({
      taxDue: money('962.40'),
      categories: [
        {
          ...(rawLiability() as unknown as { categories: Record<string, unknown>[] }).categories[0],
          exemptionApplied: false,
          taxableBaseBeforeLosses: money('6416'),
          taxableBaseAfterLosses: money('6416'),
          taxBeforeWithholding: money('962.40'),
          taxDue: money('962.40'),
        },
      ],
    });
    expect(mapToMonthlyTaxLiabilityViewModel(payable)!.hasTaxDue).toBe(true);
  });

  it('null tax due stays "not determined", never a fabricated zero', () => {
    const vm = mapToMonthlyTaxLiabilityViewModel(
      rawLiability({
        taxDue: null,
        categories: [
          {
            ...(rawLiability() as unknown as { categories: Record<string, unknown>[] }).categories[0],
            status: 'PARTIAL',
            taxDue: null,
            qualityIssues: ['MISSING_REQUIRED_WITHHOLDING'],
          },
        ],
      }),
    )!;
    expect(vm.categories[0]!.taxDueFormatted).toBe('—');
    expect(vm.hasTaxDue).toBe(false);
  });

  it('hero shows the realized gain (6416), not the taxable base (0)', () => {
    const html = renderToString(
      <FiscalSummaryCards
        monthlyLiability={mapToMonthlyTaxLiabilityViewModel(rawLiability())}
        totalPositionsCount={36}
        incompleteCostCount={0}
      />,
    );
    expect(html).toContain('Ganhos Realizados no M');
    expect(html).toContain('6.416,00');
    expect(html).toContain('Ganho isento no m');
    // PARTIAL month: the total is honest about the incomplete category.
    expect(html).toContain('Sem imposto nas categorias completas (mês parcial)');
    expect(html).not.toContain('DARF a recolher');
  });

  it('a COMPLETE month with zero tax states "Sem imposto a recolher"', () => {
    const html = renderToString(
      <FiscalSummaryCards
        monthlyLiability={mapToMonthlyTaxLiabilityViewModel(rawLiability({ status: 'COMPLETE' }))}
        totalPositionsCount={36}
        incompleteCostCount={0}
      />,
    );
    expect(html).toContain('Sem imposto a recolher');
    expect(html).not.toContain('mês parcial');
  });

  it('regime row shows realized gain and the exempt badge', () => {
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection monthlyLiability={mapToMonthlyTaxLiabilityViewModel(rawLiability())} />
      </MemoryRouter>,
    );
    expect(html).toContain('Ações brasileiras — Operações comuns');
    expect(html).toContain('6.416,00');
    expect(html).toContain('Isenta');
    expect(html).toContain('equity-exempt-badge');
    // Gross sales and taxable base remain separate, auditable facts.
    expect(html).toContain('Aliena');
    expect(html).toContain('12.304,00');
    expect(html).toContain('Base tribut');
    expect(html).toContain('BR-EQUITY-NORMAL');
    // The exempt month must not be labelled blocked for equity.
    expect(html).not.toContain('MISSING_RULE_SET');
  });

  it('a loss month is not presented as exempt', () => {
    const base = (rawLiability() as unknown as { categories: Record<string, unknown>[] }).categories[0];
    const lossMonth = rawLiability({
      categories: [
        {
          ...base,
          realizedResult: money('-500.00'),
          taxableRealizedResult: money('0'),
          exemptionApplied: false,
          taxableBaseBeforeLosses: money('0'),
          taxDue: money('0'),
        },
      ],
    });
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection monthlyLiability={mapToMonthlyTaxLiabilityViewModel(lossMonth)} />
      </MemoryRouter>,
    );
    expect(html).toContain('500,00');
    expect(html).not.toContain('Isenta');
  });

  it('zero DARF renders "Sem imposto a recolher" without payment instructions', () => {
    const html = renderToString(
      <MemoryRouter>
        <DarfGuidanceCard monthlyLiability={mapToMonthlyTaxLiabilityViewModel(rawLiability())} />
      </MemoryRouter>,
    );
    expect(html).toContain('Sem imposto a recolher');
    expect(html).not.toContain('A Recolher');
    expect(html).not.toContain('Sicalc');
    expect(html).not.toContain('Valor a Pagar');
  });

  it('positive DARF still renders payable guidance (control)', () => {
    const payable = rawLiability({
      taxDue: money('962.40'),
      categories: [
        {
          ...(rawLiability() as unknown as { categories: Record<string, unknown>[] }).categories[0],
          exemptionApplied: false,
          taxableBaseBeforeLosses: money('6416'),
          taxableBaseAfterLosses: money('6416'),
          taxBeforeWithholding: money('962.40'),
          taxDue: money('962.40'),
        },
      ],
    });
    const html = renderToString(
      <MemoryRouter>
        <DarfGuidanceCard monthlyLiability={mapToMonthlyTaxLiabilityViewModel(payable)} />
      </MemoryRouter>,
    );
    expect(html).toContain('A Recolher');
    expect(html).toContain('962,40');
    expect(html).toContain('Sicalc');
  });
});
