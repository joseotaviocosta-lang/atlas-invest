import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MonthlyAssessmentSection } from '../../apps/atlas-app/src/features/fiscal/components/MonthlyAssessmentSection';
import { DarfGuidanceCard } from '../../apps/atlas-app/src/features/fiscal/components/DarfGuidanceCard';
import { CostAssessmentCard } from '../../apps/atlas-app/src/features/fiscal/components/CostAssessmentCard';
import { CostEvidenceModal } from '../../apps/atlas-app/src/features/fiscal/components/CostEvidenceModal';
import { CostEvidenceSection } from '../../apps/atlas-app/src/features/fiscal/components/CostEvidenceSection';
import { FiscalSummaryCards } from '../../apps/atlas-app/src/features/fiscal/components/FiscalSummaryCards';
import { deriveNotificationCandidates } from '../../apps/atlas-app/src/features/notifications/rule-engine';
import type {
  MonthlyTaxLiabilityViewModel,
  CostAssessmentDto,
} from '../../apps/atlas-app/src/features/fiscal/types';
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
              requiredQuantity: '1200.54',
              missingQuantity: '200',
            },
            {
              assetId: ASSET_JHSF3,
              tradeDate: '2026-10-07',
              competence: '2026-10',
              resolutionStatus: 'NOT_EVALUATED',
              requiredQuantity: null,
              missingQuantity: null,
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
    expect(html).toContain('faltam');
    expect(html).toContain('200');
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
          monthlyLiability={blockedVm([
            {
              assetId: ASSET_ITSA4,
              tradeDate: '2026-10-08',
              competence: '2026-10',
              resolutionStatus: 'PARTIAL',
              requiredQuantity: '1200.54',
              missingQuantity: '200',
            },
          ])}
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
        <DarfGuidanceCard
          monthlyLiability={blockedVm([
            {
              assetId: ASSET_ITSA4,
              tradeDate: '2026-10-08',
              competence: '2026-10',
              resolutionStatus: 'PARTIAL',
            },
          ])}
        />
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

  it('assessment card separates current custody from fiscal history (no global "regularizado")', () => {
    const assessment: CostAssessmentDto = {
      custody: {
        status: 'COMPLETE',
        positionQuantity: '1000.54',
        ledgerKnownQuantity: '0',
        evidenceCoveredQuantity: '1000.54',
        totalCoveredQuantity: '1000.54',
        uncoveredQuantity: '0',
        coveragePercent: '100.00',
        verifiedKnownCost: [{ amount: '8084.36', currency: 'BRL' }],
        averageKnownCostForCoveredQuantity: { amount: '8.08', currency: 'BRL' },
        appliedEvidenceIds: ['ev-1'],
      },
      disposals: [
        {
          transactionId: 'tx-sale-1',
          tradeDate: '2026-10-08',
          soldQuantity: '200',
          normalQuantity: '200',
          dayTradeQuantity: '0',
          requiredQuantity: '1200.54',
          coveredQuantity: '1000.54',
          missingQuantity: '200',
          status: 'PARTIAL',
          evidenceIds: ['ev-1'],
        },
      ],
      taxCost: null,
    };
    const html = renderToString(
      <MemoryRouter>
        <CostAssessmentCard
          assessment={assessment}
          activeTicker="ITSA4"
          accountName="Custódia Principal"
          positionQuantity="1000.54"
          onRegularizeSale={() => {}}
        />
      </MemoryRouter>,
    );

    // Custody section: complete.
    expect(html).toContain('Custódia atual');
    expect(html).toContain('100.00');
    // Fiscal history section: the sale pendency with exact missing qty.
    expect(html).toContain('Histórico fiscal');
    expect(html).toContain('08/10/2026');
    expect(html).toContain('200');
    expect(html).toContain('regularize-sale-tx-sale-');
    // Never a global "everything is fine" claim while a sale is pending.
    expect(html).toContain('Ainda existem');
    expect(html).toContain('1 venda anterior que precisa');
    expect(html).not.toContain(
      'O motor fiscal está habilitado para apurações normais desta custódia',
    );
  });

  it('zero current position: no custody section, historical pendency still visible', () => {
    const assessment: CostAssessmentDto = {
      custody: null,
      disposals: [
        {
          transactionId: 'tx-sale-9',
          tradeDate: '2026-10-08',
          soldQuantity: '30',
          normalQuantity: '30',
          dayTradeQuantity: '0',
          requiredQuantity: '30',
          coveredQuantity: '0',
          missingQuantity: '30',
          status: 'PARTIAL',
          evidenceIds: [],
        },
      ],
      taxCost: null,
    };
    const html = renderToString(
      <MemoryRouter>
        <CostAssessmentCard
          assessment={assessment}
          activeTicker="OLD3"
          onRegularizeSale={() => {}}
        />
      </MemoryRouter>,
    );

    expect(html).toContain('Sem posição em custódia');
    expect(html).toContain('30');
    expect(html).toContain('regularize-sale-tx-sale-');
    expect(html).not.toContain('% coberto');
  });

  it('sale modal pre-fills only the missing quantity and names the sale', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CostEvidenceModal
            isOpen
            onClose={() => {}}
            portfolioId="p"
            accountId="a"
            assetId={ASSET_ITSA4}
            assetTicker="ITSA4"
            positionQuantity="1000.54"
            saleContext={{
              transactionId: 'tx-sale-1',
              tradeDate: '2026-10-08',
              soldQuantity: '200',
              missingQuantity: '200',
            }}
            initialDraft={{ quantityCovered: '200' }}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(html).toContain('data-testid="sale-regularization-context"');
    expect(html).toContain('08/10/2026');
    expect(html).toContain('value="200"');
  });

  it('evidence section shows fiscal pending chips with missing quantities and deep-link state', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(['fiscal', 'cost-assessment', 'p', 'acc-1', ASSET_ITSA4], {
      custody: {
        status: 'COMPLETE',
        positionQuantity: '1000.54',
        ledgerKnownQuantity: '0',
        evidenceCoveredQuantity: '1000.54',
        totalCoveredQuantity: '1000.54',
        uncoveredQuantity: '0',
        coveragePercent: '100.00',
        verifiedKnownCost: [],
        averageKnownCostForCoveredQuantity: null,
        appliedEvidenceIds: ['ev-1'],
      },
      disposals: [
        {
          transactionId: 'tx-sale-1',
          tradeDate: '2026-10-08',
          soldQuantity: '200',
          normalQuantity: '200',
          dayTradeQuantity: '0',
          requiredQuantity: '1200.54',
          coveredQuantity: '1000.54',
          missingQuantity: '200',
          status: 'PARTIAL',
          evidenceIds: ['ev-1'],
        },
      ],
      taxCost: null,
    });
    queryClient.setQueryData(
      ['portfolio', 'p', 'accounts'],
      [{ id: 'acc-1', name: 'Custódia Principal' }],
    );

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CostEvidenceSection
            portfolioId="p"
            positions={[]}
            selectedAssetId={ASSET_ITSA4}
            assetTickerById={{ [ASSET_ITSA4]: 'ITSA4' }}
            fiscalMissingByAsset={{ [ASSET_ITSA4]: '200' }}
            onGoToEvidence={() => {}}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(html).toContain('fiscal-pending-chips');
    expect(html).toContain('ITSA4');
    expect(html).toContain('200');
    expect(html).toContain('ações pendentes');
  });

  it('integrity card distinguishes custody coverage from fiscal history', () => {
    const withPending = renderToString(
      <MemoryRouter>
        <FiscalSummaryCards
          monthlyLiability={blockedVm([])}
          totalPositionsCount={36}
          incompleteCostCount={0}
          fiscalPendingCount={3}
        />
      </MemoryRouter>,
    );
    expect(withPending).toContain('Custódia 100%');
    expect(withPending).toContain('Histórico fiscal: 3 pendências em vendas');

    const clean = renderToString(
      <MemoryRouter>
        <FiscalSummaryCards
          monthlyLiability={blockedVm([])}
          totalPositionsCount={36}
          incompleteCostCount={0}
          fiscalPendingCount={0}
        />
      </MemoryRouter>,
    );
    expect(clean).toContain('Histórico fiscal: sem pendências');
    expect(clean).not.toContain('100% Auditada');
  });

  it('notification rule fires on fiscal sale pendencies even with complete custody', () => {
    const prefs = {
      enabled: true,
      fiscalReminders: false,
      darfReminders: false,
      costEvidenceAlerts: true,
      reconciliationAlerts: false,
      portfolioSummaryAlerts: false,
      materialNewsAlerts: false,
      materialNewsThreshold: 'HIGH' as const,
      materialNewsAlertsActivatedAt: null,
      automaticNewsMonitoring: false,
      closedAppNewsMonitoring: false,
      newsMonitoringIntervalMinutes: 30 as const,
      quietHoursEnabled: false,
      quietStart: '22:00',
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
      maxDailyNotifications: 5,
      cooldownHours: 1,
    };
    const base = {
      userId: 'u1',
      portfolioId: 'p1',
      preferences: prefs,
      now: Date.now(),
    };
    const withPending = deriveNotificationCandidates({
      ...base,
      costAssessments: [
        {
          custody: {
            status: 'COMPLETE',
            positionQuantity: '1000.54',
            ledgerKnownQuantity: '0',
            evidenceCoveredQuantity: '1000.54',
            totalCoveredQuantity: '1000.54',
            uncoveredQuantity: '0',
            coveragePercent: '100.00',
            verifiedKnownCost: [],
            averageKnownCostForCoveredQuantity: null,
            appliedEvidenceIds: ['ev-1'],
          },
          disposals: [
            {
              transactionId: 't1',
              tradeDate: '2026-10-08',
              soldQuantity: '200',
              normalQuantity: '200',
              dayTradeQuantity: '0',
              requiredQuantity: '1200.54',
              coveredQuantity: '1000.54',
              missingQuantity: '200',
              status: 'PARTIAL',
              evidenceIds: [],
            },
          ],
          taxCost: null,
        },
      ],
    });
    expect(withPending.some((n) => n.category === 'FISCAL_EVIDENCE')).toBe(true);

    const allClear = deriveNotificationCandidates({
      ...base,
      costAssessments: [
        {
          custody: {
            status: 'COMPLETE',
            positionQuantity: '1200.54',
            ledgerKnownQuantity: '0',
            evidenceCoveredQuantity: '1200.54',
            totalCoveredQuantity: '1200.54',
            uncoveredQuantity: '0',
            coveragePercent: '100.00',
            verifiedKnownCost: [],
            averageKnownCostForCoveredQuantity: null,
            appliedEvidenceIds: [],
          },
          disposals: [],
          taxCost: null,
        },
      ],
    });
    expect(allClear.some((n) => n.category === 'FISCAL_EVIDENCE')).toBe(false);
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
    expect(fiscalKeys.liability('2026-10')).toEqual(['fiscal', 'liability', '2026-10']);
    expect(fiscalKeys.monthly('2026-10')).toEqual(['fiscal', 'monthly', '2026-10']);
  });

  it('deep-link with saleId opens the modal focused on that sale', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(
      ['portfolio', 'p', 'accounts'],
      [{ id: 'acc-1', name: 'Custódia Principal' }],
    );
    queryClient.setQueryData(['fiscal', 'cost-assessment', 'p', 'acc-1', ASSET_ITSA4], {
      custody: {
        status: 'COMPLETE',
        positionQuantity: '1000.54',
        ledgerKnownQuantity: '0',
        evidenceCoveredQuantity: '1000.54',
        totalCoveredQuantity: '1000.54',
        uncoveredQuantity: '0',
        coveragePercent: '100.00',
        verifiedKnownCost: [],
        averageKnownCostForCoveredQuantity: null,
        appliedEvidenceIds: ['ev-1'],
      },
      disposals: [
        {
          transactionId: 'tx-deep-1',
          tradeDate: '2026-10-08',
          soldQuantity: '200',
          normalQuantity: '200',
          dayTradeQuantity: '0',
          requiredQuantity: '1200.54',
          coveredQuantity: '1000.54',
          missingQuantity: '200',
          status: 'PARTIAL',
          evidenceIds: ['ev-1'],
        },
      ],
      taxCost: null,
    });

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CostEvidenceSection
            portfolioId="p"
            positions={[]}
            selectedAssetId={ASSET_ITSA4}
            selectedSaleId="tx-deep-1"
            autoOpenRegularize={false}
            assetTickerById={{ [ASSET_ITSA4]: 'ITSA4' }}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Modal opened automatically on the deep-linked sale with missing qty prefilled.
    expect(html).toContain('data-testid="cost-evidence-modal"');
    expect(html).toContain('data-testid="sale-regularization-context"');
    expect(html).toContain('08/10/2026');
    expect(html).toContain('value="200"');
  });
});
