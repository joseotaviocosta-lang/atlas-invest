import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { DarfGuidanceCard } from '../../apps/atlas-app/src/features/fiscal/components/DarfGuidanceCard';
import { MonthlyAssessmentSection } from '../../apps/atlas-app/src/features/fiscal/components/MonthlyAssessmentSection';
import type { MonthlyTaxLiabilityViewModel } from '../../apps/atlas-app/src/features/fiscal/types';

/**
 * APP-22F-R3 (PILOT-008) UI invariants:
 * - a block caused by rule coverage must NOT claim incomplete cost basis;
 * - the cost CTA appears only when server cost blockers exist;
 * - the monthly table states the real cause.
 */
const EQUITY_LABEL = 'Ações e ETFs — Swing Trade';

function liability(overrides: Partial<MonthlyTaxLiabilityViewModel> = {}): MonthlyTaxLiabilityViewModel {
  return {
    competence: '2026-10',
    competenceLabel: '10/2026',
    status: 'PARTIAL',
    statusLabel: 'Parcial',
    statusColor: '#EAB308',
    isComplete: false,
    isPartial: true,
    isBlocked: false,
    isNoActivity: false,
    hasTaxDue: false,
    taxDueFormatted: '—',
    productionRuleVerified: true,
    categories: [
      {
        categoryLabel: EQUITY_LABEL,
        currency: 'BRL',
        status: 'BLOCKED',
        grossSalesFormatted: 'R$ 12.304,00',
        netGainFormatted: 'R$ 6.416,00',
        taxableBaseBeforeLossesFormatted: 'R$ 6.416,00',
        openingLossFormatted: 'R$ 0,00',
        lossAppliedFormatted: 'R$ 0,00',
        lossGeneratedFormatted: 'R$ 0,00',
        closingLossFormatted: 'R$ 0,00',
        taxableBaseAfterLossesFormatted: 'R$ 6.416,00',
        rateFormatted: '—',
        taxBeforeWithholdingFormatted: 'R$ 0,00',
        withholdingAppliedFormatted: 'R$ 0,00',
        taxDueFormatted: '—',
        qualityLabels: ['Regra fiscal de produção não cadastrada para esta categoria'],
        trace: [],
      },
    ],
    openingLosses: [],
    closingLosses: [],
    totalOpeningLossFormatted: 'R$ 0,00',
    totalClosingLossFormatted: 'R$ 145,17',
    qualityLabels: [],
    limitations: [],
    costBasisBlockers: [],
    costEvidenceEnrichmentEnabled: true,
    trace: [],
    disclaimer: 'Apoio informativo.',
    accessibilitySummary: 'Competência 10/2026: parcial.',
    ...overrides,
  };
}

describe('APP-22F-R3: block reasons are derived from real data', () => {
  it('rule-coverage block never claims incomplete cost basis', () => {
    const html = renderToString(
      <MemoryRouter>
        <DarfGuidanceCard monthlyLiability={liability()} onGoToEvidence={() => {}} />
      </MemoryRouter>,
    );

    expect(html).toContain('darf-blocked-rule-reason');
    expect(html).toContain('o custo de aquisição está completo');
    expect(html).not.toContain('Custo de aquisição documentalmente incompleto');
    expect(html).not.toContain('darf-goto-evidence-btn');
  });

  it('cost block keeps the cost copy and the Base de Custo action', () => {
    const html = renderToString(
      <MemoryRouter>
        <DarfGuidanceCard
          monthlyLiability={liability({
            isBlocked: true,
            status: 'BLOCKED',
            costBasisBlockers: [
              {
                assetId: 'asset-itsa4',
                tradeDate: '2026-10-08',
                competence: '2026-10',
                resolutionStatus: 'PARTIAL',
                requiredQuantity: '1200.54',
                missingQuantity: '200',
              },
            ],
          })}
          affectedTickers={['ITSA4']}
          onGoToEvidence={() => {}}
        />
      </MemoryRouter>,
    );

    expect(html).toContain('Custo de aquisição documentalmente incompleto');
    expect(html).toContain('ITSA4');
    expect(html).toContain('darf-goto-evidence-btn');
    expect(html).not.toContain('darf-blocked-rule-reason');
  });

  it('monthly section names the rule gap instead of cost when cost is clean', () => {
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection monthlyLiability={liability()} />
      </MemoryRouter>,
    );

    expect(html).toContain('monthly-blocked-rule-reason');
    expect(html).toContain('não por custo');
    expect(html).toContain(EQUITY_LABEL);
    expect(html).not.toContain('cost-basis-blockers');
    expect(html).not.toContain('ausência de custo de aquisição comprovado');
  });

  it('with zero cost blockers and zero blocked categories there is no blocker UI', () => {
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection
          monthlyLiability={liability({
            status: 'COMPLETE',
            isPartial: false,
            isComplete: true,
            hasTaxDue: true,
            categories: [],
          })}
        />
      </MemoryRouter>,
    );

    expect(html).not.toContain('monthly-blocked-rule-reason');
    expect(html).not.toContain('cost-basis-blockers');
    expect(html).not.toContain('Apuração Bloqueada');
  });
});
