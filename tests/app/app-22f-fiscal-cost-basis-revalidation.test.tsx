import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { MonthlyAssessmentSection } from '../../apps/atlas-app/src/features/fiscal/components/MonthlyAssessmentSection';
import { DarfGuidanceCard } from '../../apps/atlas-app/src/features/fiscal/components/DarfGuidanceCard';
import type { MonthlyTaxLiabilityViewModel } from '../../apps/atlas-app/src/features/fiscal/types';
import { fiscalKeys, portfolioKeys, marketKeys } from '../../apps/atlas-app/src/lib/query-keys';

const ASSET_ITSA4 = 'a3333333-3333-4111-8111-111111111111';
const ASSET_JHSF3 = 'b3333333-3333-4111-8111-111111111111';

function blockedVm(
  blockers: MonthlyTaxLiabilityViewModel['costBasisBlockers'],
): MonthlyTaxLiabilityViewModel {
  return {
    competence: '2026-10',
    competenceLabel: '10/2026',
    status: 'BLOCKED',
    statusLabel: 'Apuração bloqueada',
    statusColor: '#ef4444',
    isComplete: false,
    isPartial: false,
    isBlocked: true,
    isNoActivity: false,
    hasTaxDue: false,
    taxDueFormatted: '—',
    productionRuleVerified: false,
    categories: [
      {
        categoryLabel: 'Ações',
        currency: 'BRL',
        status: 'BLOCKED',
        statusLabel: 'Bloqueado',
        statusColor: '#ef4444',
        ruleVersion: null,
        grossSalesFormatted: '— (Bloqueado)',
        realizedResultFormatted: '—',
        taxableBaseBeforeLossesFormatted: '—',
        openingLossFormatted: 'R$ 0,00',
        lossAppliedFormatted: 'R$ 0,00',
        lossGeneratedFormatted: 'R$ 0,00',
        closingLossFormatted: 'R$ 0,00',
        taxableBaseAfterLossesFormatted: '—',
        rateFormatted: '15%',
        taxBeforeWithholdingFormatted: '—',
        withholdingAppliedFormatted: 'R$ 0,00',
        taxDueFormatted: '—',
        qualityLabels: ['Custo de aquisição incompleto'],
        trace: [],
      },
    ],
    openingLosses: [],
    closingLosses: [],
    totalOpeningLossFormatted: 'R$ 0,00',
    totalClosingLossFormatted: 'R$ 0,00',
    qualityLabels: ['Custo de aquisição incompleto'],
    limitations: [],
    costBasisBlockers: blockers,
    costEvidenceEnrichmentEnabled: true,
    trace: [],
    disclaimer: 'Demonstrativo fiscal para conferência.',
    accessibilitySummary: 'Apuração bloqueada.',
  };
}

const TICKERS: Record<string, string> = {
  [ASSET_ITSA4]: 'ITSA4',
  [ASSET_JHSF3]: 'JHSF3',
};

describe('APP-22F: fiscal cost-basis revalidation recovery flow', () => {
  it('blocked monthly lists each remaining asset with human-readable reason (never ticker-only)', () => {
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection
          monthlyLiability={blockedVm([
            {
              assetId: ASSET_ITSA4,
              tradeDate: '2026-10-08',
              competence: '2026-10',
              resolutionStatus: 'PARTIAL',
            },
            {
              assetId: ASSET_JHSF3,
              tradeDate: '2026-10-07',
              competence: '2026-10',
              resolutionStatus: 'NOT_EVALUATED',
            },
          ])}
          assetTickerById={TICKERS}
          onGoToEvidence={() => {}}
          onReload={() => {}}
        />
      </MemoryRouter>,
    );

    expect(html).toContain('cost-basis-blockers');
    expect(html).toContain('ITSA4');
    expect(html).toContain('JHSF3');
    expect(html).toContain('falta comprovação do custo de aquisição');
    expect(html).toContain('08/10/2026');
    expect(html).toContain('cobertura parcial');
    expect(html).toContain('evidência ainda não avaliada');
    // Recovery actions are explicit and safe to hit.
    expect(html).toContain('Ver pendências');
    expect(html).toContain('Recarregar apuração');
    expect(html).toContain('reload-monthly-assessment-btn');
  });

  it('partial remediation lists only the remainder (resolved assets disappear)', () => {
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection
          monthlyLiability={blockedVm([
            {
              assetId: ASSET_JHSF3,
              tradeDate: '2026-10-07',
              competence: '2026-10',
              resolutionStatus: 'PARTIAL',
            },
          ])}
          assetTickerById={TICKERS}
          onGoToEvidence={() => {}}
          onReload={() => {}}
        />
      </MemoryRouter>,
    );

    expect(html).toContain('JHSF3');
    expect(html).not.toContain('ITSA4');
    expect(html).toContain('1 comprovação');
  });

  it('no blockers means no blocker panel, even when blocked for another reason', () => {
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection monthlyLiability={blockedVm([])} assetTickerById={TICKERS} />
      </MemoryRouter>,
    );

    expect(html).toContain('Apuração Bloqueada (Fail-Closed)');
    expect(html).not.toContain('cost-basis-blockers');
  });

  it('reload button reflects loading state to prevent double clicks', () => {
    const html = renderToString(
      <MemoryRouter>
        <MonthlyAssessmentSection
          monthlyLiability={blockedVm([
            {
              assetId: ASSET_ITSA4,
              tradeDate: '2026-10-08',
              competence: '2026-10',
              resolutionStatus: 'PARTIAL',
            },
          ])}
          assetTickerById={TICKERS}
          onReload={() => {}}
          isReloading
        />
      </MemoryRouter>,
    );

    expect(html).toContain('Carregando...');
    expect(html).toContain('disabled');
  });

  it('DarfGuidanceCard shows server-derived tickers, never a hardcoded list', () => {
    const html = renderToString(
      <MemoryRouter>
        <DarfGuidanceCard
          monthlyLiability={blockedVm([])}
          affectedTickers={['ITSA4']}
          onGoToEvidence={() => {}}
        />
      </MemoryRouter>,
    );

    expect(html).toContain('ITSA4');
    expect(html).not.toContain('JHSF3');
    expect(html).not.toContain('SAPR4');
    expect(html).toContain('darf-goto-evidence-btn');
  });

  it('DarfGuidanceCard without ticker context stays generic instead of inventing assets', () => {
    const html = renderToString(
      <MemoryRouter>
        <DarfGuidanceCard monthlyLiability={blockedVm([])} />
      </MemoryRouter>,
    );

    expect(html).toContain('Ativos afetados:');
    expect(html).not.toContain('ITSA4, JHSF3, SAPR4');
  });

  it('quotation refreshes and fiscal reads use disjoint query-key namespaces (no coupling)', () => {
    const fiscalRoots = new Set([
      fiscalKeys.all[0],
      fiscalKeys.monthly('2026-10')[0],
      fiscalKeys.liability('2026-10')[0],
      fiscalKeys.inputs('2026-10')[0],
    ]);
    expect(fiscalRoots).toEqual(new Set(['fiscal']));

    const quoteRoots = new Set([
      portfolioKeys.valuation('p')[0],
      portfolioKeys.allocation('p')[0],
      marketKeys.quotes('p')[0],
      ['opportunity-radar', 'p'][0],
      ['portfolio-news', 'p'][0],
    ]);
    for (const root of quoteRoots) {
      expect(fiscalRoots.has(root)).toBe(false);
    }
    // Fiscal keys are stable and namespaced for targeted invalidation.
    expect(fiscalKeys.liability('2026-10')).toEqual(['fiscal', 'liability', '2026-10']);
    expect(fiscalKeys.monthly('2026-10')).toEqual(['fiscal', 'monthly', '2026-10']);
  });
});
