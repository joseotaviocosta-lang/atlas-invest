import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FiscalIdentityOverrideModal } from '../../apps/atlas-app/src/features/fiscal/components/FiscalIdentityOverrideModal';
import { AnnualIrpfSupportReport } from '../../apps/atlas-app/src/features/fiscal/components/AnnualIrpfSupportReport';
import type { AnnualTaxReportingViewModel } from '../../apps/atlas-app/src/features/fiscal/types';

describe('PROJECT ATLAS — APP-21F: Fiscal Completeness Management UX Tests', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  it('1. Renders FiscalIdentityOverrideModal with inputs, role selector, and guidance', () => {
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <FiscalIdentityOverrideModal
          isOpen={true}
          onClose={() => {}}
          assetId="asset-uuid-1"
          ticker="XPML11"
          defaultRole="PAYING_SOURCE"
          initialTaxId="28757546000100"
          initialLegalName="XP Malls FII"
        />
      </QueryClientProvider>
    );

    expect(html).toContain('data-testid="fiscal-identity-override-modal"');
    expect(html).toContain('Revisar Dados Fiscais — XPML11');
    expect(html).toContain('data-testid="fiscal-override-role-select"');
    expect(html).toContain('data-testid="fiscal-override-tax-id-input"');
    expect(html).toContain('data-testid="fiscal-override-legal-name-input"');
    expect(html).toContain('data-testid="fiscal-override-notes-input"');
    expect(html).toContain('data-testid="fiscal-override-submit-button"');
    expect(html).toContain('Completude Fiscal:');
  });

  it('2. Does not render FiscalIdentityOverrideModal when isOpen is false', () => {
    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <FiscalIdentityOverrideModal
          isOpen={false}
          onClose={() => {}}
          assetId="asset-uuid-1"
          ticker="XPML11"
        />
      </QueryClientProvider>
    );

    expect(html).not.toContain('data-testid="fiscal-identity-override-modal"');
  });

  it('3. Renders correction button for blocked items and edit button for complete items in AnnualIrpfSupportReport', () => {
    const mockViewModel: AnnualTaxReportingViewModel = {
      taxSubjectId: 'user-1',
      calendarYear: 2025,
      declarationExercise: 2026,
      overallStatus: 'PARTIAL',
      overallStatusLabel: 'Parcial / Incompleto',
      overallStatusVariant: 'warning',
      isReadyForReporting: false,
      reportingRuleVersion: '1.2.0',
      generatedAt: '2026-11-16T18:00:00Z',
      disclaimer: 'Documento de conferência.',
      totalItemCount: 2,
      totalBlockedCount: 1,
      blockedItems: [],
      pendingConfirmations: [],
      packageFingerprint: 'pkg-123',
      sections: [
        {
          section: 'BENS_E_DIREITOS',
          title: 'Bens e Direitos',
          status: 'PARTIAL',
          statusLabel: 'Parcial',
          statusVariant: 'warning',
          itemCount: 2,
          blockedCount: 1,
          isComplete: false,
          blockingReasons: ['MISSING_FISCAL_IDENTITY'],
          items: [
            {
              reportingItemId: 'item-complete',
              section: 'BENS_E_DIREITOS',
              category: 'AÇÕES',
              officialMappingCode: '31',
              officialMappingLabel: 'Ações',
              mappingStatus: 'OFFICIAL',
              mappingStatusLabel: 'Oficial',
              mappingStatusVariant: 'success',
              description: 'PETR4',
              ticker: 'PETR4',
              assetId: 'asset-petr4',
              payerId: '33000167000101',
              payerName: 'Petrobras S.A.',
              closingQuantity: '100',
              closingCostBasis: '3500.00',
              currency: 'BRL',
              reportingStatus: 'READY',
              isBlocked: false,
              blockingReasons: [],
              sourceReferences: ['tx-1'],
              sourceFingerprint: 'fp-1',
              ruleVersion: '1.2.0',
            },
            {
              reportingItemId: 'item-blocked',
              section: 'BENS_E_DIREITOS',
              category: 'FII',
              officialMappingCode: '73',
              officialMappingLabel: 'FII',
              mappingStatus: 'PROVISIONAL',
              mappingStatusLabel: 'Provisório',
              mappingStatusVariant: 'warning',
              description: 'XPML11',
              ticker: 'XPML11',
              assetId: 'asset-xpml11',
              payerId: '00000000000000',
              payerName: 'XP Malls FII',
              closingQuantity: '50',
              closingCostBasis: '5000.00',
              currency: 'BRL',
              reportingStatus: 'BLOCKED',
              isBlocked: true,
              blockingReasons: ['MISSING_FISCAL_IDENTITY'],
              sourceReferences: ['tx-2'],
              sourceFingerprint: 'fp-2',
              ruleVersion: '1.2.0',
            },
          ],
        },
      ],
    };

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <AnnualIrpfSupportReport
          viewModel={mockViewModel}
          isLoading={false}
          isError={false}
          calendarYear={2025}
          onYearChange={() => {}}
        />
      </QueryClientProvider>
    );

    // Edit button on complete item
    expect(html).toContain('data-testid="edit-fiscal-identity-item-complete"');
    expect(html).toContain('✏️ Editar Dados Fiscais');

    // Corrigir button on blocked item
    expect(html).toContain('data-testid="edit-fiscal-identity-item-blocked"');
    expect(html).toContain('🔧 Corrigir CNPJ');
  });
});
