import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { AnnualIrpfSupportReport } from '../../apps/atlas-app/src/features/fiscal/components/AnnualIrpfSupportReport';
import type { AnnualTaxReportingViewModel } from '../../apps/atlas-app/src/features/fiscal/types';

describe('PROJECT ATLAS — APP-21E: Printable IRPF Support Report & A4 Layout Tests', () => {
  const mockViewModelReady: AnnualTaxReportingViewModel = {
    taxSubjectId: 'user-uuid-1',
    calendarYear: 2025,
    declarationExercise: 2026,
    overallStatus: 'READY',
    overallStatusLabel: 'Pronto p/ Declaração',
    overallStatusVariant: 'success',
    isReadyForReporting: true,
    reportingRuleVersion: '1.2.0',
    generatedAt: '2026-11-16T18:00:00Z',
    disclaimer: 'Documento de suporte e conferência. Não substitui a declaração oficial.',
    totalItemCount: 3,
    totalBlockedCount: 0,
    blockedItems: [],
    pendingConfirmations: [],
    packageFingerprint: 'pkg-ready-123',
    sections: [
      {
        section: 'BENS_E_DIREITOS',
        title: 'Bens e Direitos',
        status: 'READY',
        statusLabel: 'Pronto p/ Declaração',
        statusVariant: 'success',
        itemCount: 2,
        blockedCount: 0,
        isComplete: true,
        blockingReasons: [],
        items: [
          {
            reportingItemId: 'item-petr4',
            section: 'BENS_E_DIREITOS',
            category: 'AÇÕES',
            officialMappingCode: '31',
            officialMappingLabel: 'Ações',
            mappingStatus: 'OFFICIAL',
            mappingStatusLabel: 'Oficial',
            mappingStatusVariant: 'success',
            description: '100 ações de PETR4 - Petróleo Brasileiro S.A.',
            ticker: 'PETR4',
            assetId: 'asset-petr4',
            payerId: '33000167000101',
            payerName: 'Petróleo Brasileiro S.A. Petrobras',
            closingQuantity: '100',
            closingCostBasis: '3500.00',
            currency: 'BRL',
            reportingStatus: 'READY',
            isBlocked: false,
            blockingReasons: [],
            sourceReferences: ['ledger-1'],
            sourceFingerprint: 'fp-1',
            ruleVersion: '1.2.0',
          },
          {
            reportingItemId: 'item-hglg11',
            section: 'BENS_E_DIREITOS',
            category: 'FII',
            officialMappingCode: '73',
            officialMappingLabel: 'Fundos de Investimento Imobiliário',
            mappingStatus: 'OFFICIAL',
            mappingStatusLabel: 'Oficial',
            mappingStatusVariant: 'success',
            description: '50 cotas de CSHG Logística FII',
            ticker: 'HGLG11',
            assetId: 'asset-hglg11',
            payerId: '11728688000147', // FUND CNPJ for custody
            payerName: 'CSHG Logística Fundo de Investimento Imobiliário',
            closingQuantity: '50',
            closingCostBasis: '8000.00',
            currency: 'BRL',
            reportingStatus: 'READY',
            isBlocked: false,
            blockingReasons: [],
            sourceReferences: ['ledger-2'],
            sourceFingerprint: 'fp-2',
            ruleVersion: '1.2.0',
          },
        ],
      },
      {
        section: 'RENDIMENTOS_ISENTOS',
        title: 'Rendimentos Isentos e Não Tributáveis',
        status: 'READY',
        statusLabel: 'Pronto p/ Declaração',
        statusVariant: 'success',
        itemCount: 1,
        blockedCount: 0,
        isComplete: true,
        blockingReasons: [],
        items: [
          {
            reportingItemId: 'item-hglg11-rend',
            section: 'RENDIMENTOS_ISENTOS',
            category: 'FII_RENDIMENTOS',
            officialMappingCode: '26',
            officialMappingLabel: 'Outros (Rendimentos de FII)',
            mappingStatus: 'OFFICIAL',
            mappingStatusLabel: 'Oficial',
            mappingStatusVariant: 'success',
            description: 'Rendimento de FII HGLG11 pago pela Administradora CSHG',
            ticker: 'HGLG11',
            assetId: 'asset-hglg11',
            payerId: '61809182000130', // FUND_ADMINISTRATOR CNPJ for income
            payerName: 'Credit Suisse Hedging-Griffo Corretora de Valores S.A.',
            grossAmount: '220.00',
            withheldAmount: '0.00',
            netAmount: '220.00',
            currency: 'BRL',
            reportingStatus: 'READY',
            isBlocked: false,
            blockingReasons: [],
            sourceReferences: ['inc-1'],
            sourceFingerprint: 'fp-3',
            ruleVersion: '1.2.0',
          },
        ],
      },
    ],
  };

  const mockViewModelPartial: AnnualTaxReportingViewModel = {
    ...mockViewModelReady,
    overallStatus: 'PARTIAL',
    overallStatusLabel: 'Parcial / Incompleto',
    overallStatusVariant: 'warning',
    isReadyForReporting: false,
    totalBlockedCount: 1,
    sections: [
      {
        ...mockViewModelReady.sections[0],
        status: 'PARTIAL',
        statusLabel: 'Parcial / Incompleto',
        statusVariant: 'warning',
        isComplete: false,
        blockedCount: 1,
        items: [
          {
            reportingItemId: 'item-uncovered',
            section: 'BENS_E_DIREITOS',
            category: 'AÇÕES',
            officialMappingCode: '31',
            officialMappingLabel: 'Ações',
            mappingStatus: 'REQUIRES_CONFIRMATION',
            mappingStatusLabel: 'Requer Confirmação',
            mappingStatusVariant: 'warning',
            description: '10 ações de NEW3',
            ticker: 'NEW3',
            assetId: 'asset-new3',
            payerId: undefined, // Missing CNPJ
            payerName: undefined,
            closingQuantity: '10',
            closingCostBasis: '150.00',
            currency: 'BRL',
            reportingStatus: 'REQUIRES_CONFIRMATION',
            isBlocked: true,
            blockingReasons: ['MISSING_FISCAL_IDENTITY'],
            sourceReferences: ['ledger-3'],
            sourceFingerprint: 'fp-4',
            ruleVersion: '1.2.0',
          },
        ],
      },
    ],
  };

  it('renders Print / Save to PDF entry point with keyboard shortcut hint (Ctrl+P)', () => {
    const html = renderToString(
      <AnnualIrpfSupportReport
        viewModel={mockViewModelReady}
        isLoading={false}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );

    expect(html).toContain('data-testid="irpf-print-button"');
    expect(html).toContain('Imprimir / Salvar em PDF');
    expect(html).toContain('Ctrl+P');
    expect(html).toContain('aria-label="Imprimir relatório de apoio ou salvar como PDF"');
  });

  it('disables the print button when loading, error, or viewModel is missing', () => {
    const htmlLoading = renderToString(
      <AnnualIrpfSupportReport
        viewModel={null}
        isLoading={true}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );
    expect(htmlLoading).toContain('disabled=""');
  });

  it('renders print-only document header with year, exercise, generated timestamp and metrics', () => {
    const html = renderToString(
      <AnnualIrpfSupportReport
        viewModel={mockViewModelReady}
        isLoading={false}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );

    expect(html).toContain('data-testid="irpf-print-header"');
    expect(html).toContain('Project Atlas — Relatório de Apoio ao IRPF');
    expect(html).toContain('Ano-base:');
    expect(html).toContain('2025');
    expect(html).toContain('Exercício:');
    expect(html).toContain('2026');
    expect(html).toContain('Total de Itens Declaráveis:');
    expect(html).toContain('3');
    expect(html).toContain('COMPLETO');
  });

  it('formats CNPJs to canonical XX.XXX.XXX/XXXX-XX representation in table presentation', () => {
    const html = renderToString(
      <AnnualIrpfSupportReport
        viewModel={mockViewModelReady}
        isLoading={false}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );

    // Petrobras formatted CNPJ
    expect(html).toContain('33.000.167/0001-01');
    // HGLG11 FUND formatted CNPJ in Bens e Direitos
    expect(html).toContain('11.728.688/0001-47');
    // HGLG11 Administrator formatted CNPJ in Rendimentos
    expect(html).toContain('61.809.182/0001-30');
    // Does NOT render unformatted 14 digits or ticker placeholder
    expect(html).not.toContain('CNPJ/Fonte: 33000167000101');
    expect(html).not.toContain('CNPJ/Fonte: PETR4');
  });

  it('renders "Não informado" when CNPJ is missing instead of zero or ticker', () => {
    const html = renderToString(
      <AnnualIrpfSupportReport
        viewModel={mockViewModelPartial}
        isLoading={false}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );

    // React renderToString inserts <!-- --> between string expressions
    expect(html).toMatch(/CNPJ\/Fonte:\s*(<!-- -->)?\s*Não informado/);
    expect(html).toContain('MISSING_FISCAL_IDENTITY');
    expect(html).toContain('data-testid="irpf-support-partial-banner"');
    expect(html).toContain('PARCIAL — DADOS PENDENTES');
  });

  it('renders legal disclaimer clearly in document', () => {
    const html = renderToString(
      <AnnualIrpfSupportReport
        viewModel={mockViewModelReady}
        isLoading={false}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );

    expect(html).toContain('data-testid="irpf-support-disclaimer"');
    expect(html).toContain('Documento de suporte e conferência');
    expect(html).toContain('Não substitui a declaração oficial');
    expect(html).toContain('O Atlas não realiza a transmissão para a Receita Federal');
  });

  it('ensures all sections have the print-friendly class irpf-print-section', () => {
    const html = renderToString(
      <AnnualIrpfSupportReport
        viewModel={mockViewModelReady}
        isLoading={false}
        isError={false}
        calendarYear={2025}
        onYearChange={() => {}}
      />
    );

    expect(html).toContain('irpf-print-section');
    expect(html).toContain('data-testid="irpf-section-card-BENS_E_DIREITOS"');
    expect(html).toContain('data-testid="irpf-section-card-RENDIMENTOS_ISENTOS"');
  });
});
