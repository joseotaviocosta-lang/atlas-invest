import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { AnnualIrpfSupportReport } from '../../apps/atlas-app/src/features/fiscal/components/AnnualIrpfSupportReport';
import type { AnnualTaxReportingViewModel } from '../../apps/atlas-app/src/features/fiscal/types';

describe('PROJECT ATLAS — APP-20E: Desktop Annual IRPF Support Report UX Tests', () => {
  const mockViewModelComplete: AnnualTaxReportingViewModel = {
    taxSubjectId: 'user-uuid-1',
    calendarYear: 2025,
    declarationExercise: 2026,
    overallStatus: 'READY_FOR_REPORTING',
    overallStatusLabel: 'Pronto para Declaração',
    overallStatusVariant: 'success',
    isReadyForReporting: true,
    reportingRuleVersion: '1.0.0',
    generatedAt: '2026-11-16T10:00:00Z',
    disclaimer: 'Documento de suporte e conferência. Não substitui a declaração oficial.',
    totalItemCount: 2,
    totalBlockedCount: 0,
    blockedItems: [],
    pendingConfirmations: [],
    packageFingerprint: 'fingerprint-abc',
    sections: [
      {
        section: 'BENS_E_DIREITOS',
        title: 'Bens e Direitos',
        status: 'READY_FOR_REPORTING',
        statusLabel: 'Pronto',
        statusVariant: 'success',
        itemCount: 1,
        blockedCount: 0,
        isComplete: true,
        blockingReasons: [],
        items: [
          {
            reportingItemId: 'item-1',
            section: 'BENS_E_DIREITOS',
            category: 'AÇÕES',
            officialMappingCode: '31',
            officialMappingLabel: 'Ações',
            mappingStatus: 'OFFICIAL',
            mappingStatusLabel: 'Oficial',
            mappingStatusVariant: 'success',
            description: '100 ações de PETR4 - Petróleo Brasileiro S.A.',
            ticker: 'PETR4',
            assetId: 'asset-1',
            closingQuantity: '100',
            closingCostBasis: '3500.00',
            currency: 'BRL',
            reportingStatus: 'READY_FOR_REPORTING',
            isBlocked: false,
            blockingReasons: [],
            sourceReferences: ['ledger-tx-1'],
            sourceFingerprint: 'fp-1',
            ruleVersion: '1.0.0',
          },
        ],
      },
      {
        section: 'RENDIMENTOS_ISENTOS',
        title: 'Rendimentos Isentos e Não Tributáveis',
        status: 'READY_FOR_REPORTING',
        statusLabel: 'Pronto',
        statusVariant: 'success',
        itemCount: 1,
        blockedCount: 0,
        isComplete: true,
        blockingReasons: [],
        items: [
          {
            reportingItemId: 'item-2',
            section: 'RENDIMENTOS_ISENTOS',
            category: 'DIVIDENDOS',
            officialMappingCode: '09',
            officialMappingLabel: 'Lucros e dividendos recebidos',
            mappingStatus: 'OFFICIAL',
            mappingStatusLabel: 'Oficial',
            mappingStatusVariant: 'success',
            description: 'Dividendos pagos por PETR4',
            ticker: 'PETR4',
            grossAmount: '250.00',
            withheldAmount: '0.00',
            netAmount: '250.00',
            currency: 'BRL',
            reportingStatus: 'READY_FOR_REPORTING',
            isBlocked: false,
            blockingReasons: [],
            sourceReferences: ['ledger-inc-1'],
            sourceFingerprint: 'fp-2',
            ruleVersion: '1.0.0',
          },
        ],
      },
    ],
  };

  const mockViewModelPartial: AnnualTaxReportingViewModel = {
    ...mockViewModelComplete,
    overallStatus: 'BLOCKED_BY_DEPENDENCIES',
    overallStatusLabel: 'Incompleto / Pendente',
    overallStatusVariant: 'warning',
    isReadyForReporting: false,
    totalBlockedCount: 1,
    sections: [
      {
        ...mockViewModelComplete.sections[0],
        status: 'BLOCKED_BY_DEPENDENCIES',
        statusLabel: 'Pendente',
        statusVariant: 'warning',
        isComplete: false,
        blockedCount: 1,
        items: [
          {
            ...mockViewModelComplete.sections[0].items[0],
            isBlocked: true,
            blockingReasons: ['Custo de aquisição desconhecido para compras anteriores a 2020'],
          },
        ],
      },
    ],
  };

  it('renders Relatório de Apoio ao IRPF with disclaimer and COMPLETE badge', () => {
    const html = renderToString(
      <AnnualIrpfSupportReport
        viewModel={mockViewModelComplete}
        isLoading={false}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );

    expect(html).toContain('data-testid="annual-irpf-support-report"');
    expect(html).toContain('Relatório de Apoio ao IRPF');
    expect(html).toContain('Documento de suporte e conferência');
    expect(html).toContain('Aviso Legal');
    expect(html).toContain('data-testid="irpf-report-status-badge"');
    expect(html).toContain('Pronto para Declaração');
    expect(html).toContain('PETR4');
    expect(html).toContain('R$ 3.500,00');
    expect(html).toContain('R$ 250,00');
    // Does NOT render false official claims
    expect(html).not.toContain('Declaração Oficial');
    expect(html).not.toContain('Transmitir para Receita');
  });

  it('renders visible warning banner when report has PARTIAL / blocked data', () => {
    const html = renderToString(
      <AnnualIrpfSupportReport
        viewModel={mockViewModelPartial}
        isLoading={false}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );

    expect(html).toContain('data-testid="irpf-support-partial-banner"');
    expect(html).toContain('Relatório Parcial:');
    expect(html).toContain('Custo de aquisição desconhecido para compras anteriores a 2020');
  });

  it('renders skeleton on loading state and error card on error state', () => {
    const htmlLoading = renderToString(
      <AnnualIrpfSupportReport
        viewModel={null}
        isLoading={true}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );
    expect(htmlLoading).toContain('data-testid="irpf-support-loading"');

    const htmlError = renderToString(
      <AnnualIrpfSupportReport
        viewModel={null}
        isLoading={false}
        isError={true}
        error={new Error('Falha de conexão')}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );
    expect(htmlError).toContain('Falha ao carregar relatório de apoio IRPF');
    expect(htmlError).toContain('Falha de conexão');
  });
});
