import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import {
  AvenueCard,
  ConfirmationGateSection,
  ImportPreviewSection,
} from '../../apps/atlas-app/src/features/imports/components';
import { detectClientSourceType } from '../../apps/atlas-app/src/features/imports/helpers';
import type { PreviewResponse } from '../../apps/atlas-app/src/features/imports/types';

describe('PROJECT ATLAS — APP-23C-R1C: Avenue PDF Import UI Wiring', () => {
  describe('Gate 1: File Picker & Accept Filters', () => {
    it('renders AvenueCard with PDF file picker and accept filter .pdf,application/pdf', () => {
      const html = renderToString(<AvenueCard onFileSelect={() => {}} />);
      expect(html).toContain('data-testid="avenue-select-file-button"');
      expect(html).toContain('Selecionar arquivo (.pdf)');
      expect(html).toContain('data-testid="avenue-file-input"');
      expect(html).toContain('accept=".pdf,application/pdf"');
      expect(html).toContain('aria-label="Selecionar arquivo Avenue em PDF"');
    });

    it('detectClientSourceType identifies .pdf as AVENUE_PDF', () => {
      const result = detectClientSourceType('Stmt_20261031.pdf', false);
      expect(result.sourceType).toBe('AVENUE_PDF');
      expect(result.formatName).toBe('Documento Avenue (PDF)');
    });

    it('detectClientSourceType keeps B3 and CSV layouts strictly intact', () => {
      const csvResult = detectClientSourceType('extrato.csv', false);
      expect(csvResult.sourceType).toBe('GENERIC_CSV');

      const b3Result = detectClientSourceType('negociacao.xlsx', true);
      expect(b3Result.sourceType).toBe('B3_NEGOTIATION_XLSX');
    });
  });

  describe('Gate 2: Confirmation Blocking (Preview Only)', () => {
    const mockEligibility = {
      canConfirm: true,
      importableCount: 2,
      skippedCount: 0,
      autoSkippedCount: 0,
      blockedCount: 0,
      pendingCount: 0,
      issues: [],
      hint: null,
    };

    it('blocks confirmation when isPreviewOnly is true', () => {
      const html = renderToString(
        <ConfirmationGateSection
          eligibility={mockEligibility}
          isConfirming={false}
          onConfirm={() => {}}
          onCancel={() => {}}
          isPreviewOnly={true}
        />,
      );

      expect(html).toContain('data-testid="preview-only-badge"');
      expect(html).toContain('Visualização Preliminar (Gravação Desabilitada)');
      expect(html).not.toContain('Confirmar Importação');
      expect(html).toContain('data-testid="avenue-preview-only-banner"');
      expect(html).toContain('As operações não são gravadas no livro-razão nesta fase');
      expect(html).toContain('Descartar');
    });

    it('allows confirmation when isPreviewOnly is false', () => {
      const html = renderToString(
        <ConfirmationGateSection
          eligibility={mockEligibility}
          isConfirming={false}
          onConfirm={() => {}}
          onCancel={() => {}}
          isPreviewOnly={false}
        />,
      );

      expect(html).not.toContain('data-testid="preview-only-badge"');
      expect(html).toContain('Confirmar Importação (2)');
    });
  });

  describe('Gate 3: Preview Section & Statement Snapshots Display', () => {
    const mockPreview: PreviewResponse = {
      sourceType: 'AVENUE_PDF',
      provider: 'Avenue',
      fileName: 'Stmt_20261031.pdf',
      runId: null,
      detectedLayout: 'AVENUE_INVESTMENT_STATEMENT',
      detectedName: 'Avenue Securities — Investment Account Statement',
      summary: {
        totalRows: 1,
        ready: 0,
        duplicates: 0,
        needsReview: 1,
        invalid: 0,
        unsupported: 0,
        ambiguousAssets: 0,
      },
      candidates: [
        {
          rowNumber: 1,
          tradeDate: '2026-10-15',
          ticker: 'AAPL',
          operation: 'DIVIDEND',
          rawOperation: 'DIVIDEND',
          quantity: '0',
          unitPrice: '0',
          fees: '0.00',
          amount: '10.00',
          withholding: '3.00',
          netAmount: '7.00',
          currency: 'USD',
          status: 'NEEDS_REVIEW',
          issues: [
            {
              code: 'UNKNOWN_EXCHANGE',
              message: 'Bolsa não informada no extrato da Avenue.',
            },
          ],
          assetId: null,
          assetResolution: 'NOT_FOUND',
          accountId: null,
          duplicate: 'NEW',
          provider: 'Avenue',
        },
      ],
      avenueStatement: {
        accountNumber: '12345678',
        statementPeriod: '10/01/2026 - 10/31/2026',
        summaryTotals: {
          netAccountBalance: '5000.00',
          totalCash: '1000.00',
          securitiesValue: '4000.00',
          totalPricedPortfolio: '5000.00',
          taxableDividends: '10.00',
          nonResidentTaxPaid: '3.00',
        },
        positions: [
          {
            ticker: 'AAPL',
            description: 'APPLE INC COM',
            quantity: '20.000',
            price: '200.00',
            marketValue: '4000.00',
          },
        ],
        cashSnapshots: [
          {
            description: 'Free Cash Balance',
            amount: '1000.00',
          },
        ],
      },
    };

    it('renders Avenue PDF badge and statement snapshots table', () => {
      const html = renderToString(
        <ImportPreviewSection
          preview={mockPreview}
          decisions={{}}
          onToggleSkip={() => {}}
          onToggleForce={() => {}}
        />,
      );

      expect(html).toContain('Avenue PDF');
      expect(html).toContain('data-testid="avenue-statement-snapshots"');
      expect(html).toContain('Extrato Avenue — Posições e Caixa de Fechamento (Snapshot)');
      expect(html).toContain('data-testid="avenue-positions-table"');
      expect(html).toContain('APPLE INC COM');
      expect(html).toContain('data-testid="avenue-cash-table"');
      expect(html).toContain('Free Cash Balance');
      expect(html).toContain('NÃO geram compras, vendas ou depósitos fictícios');
      expect(html).toContain('data-testid="import-preview-account-number"');
      expect(html).toContain('12345678');
      expect(html).toContain('Patrimônio Total (Fechamento)');
      expect(html).toContain('Total em Caixa (Fechamento)');
      expect(html).toContain('Ações / Títulos (Fechamento)');
    });

    it('renders structured period formatted as civil date range', () => {
      const previewWithStructuredPeriod: PreviewResponse = {
        ...mockPreview,
        avenueStatement: {
          ...mockPreview.avenueStatement!,
          statementPeriod: {
            raw: 'October 01, 2026 - October 31, 2026',
            startDate: '2026-10-01',
            endDate: '2026-10-31',
            formatted: '01/10/2026 a 31/10/2026',
          },
          summaryTotals: {
            ...mockPreview.avenueStatement!.summaryTotals,
            openingCash: '1.39',
            openingSecuritiesValue: '2182.59',
            openingTotalEquity: '2183.98',
            closingCash: '1.67',
            closingSecuritiesValue: '1997.01',
            closingTotalEquity: '1998.68',
          },
        },
      };

      const html = renderToString(
        <ImportPreviewSection
          preview={previewWithStructuredPeriod}
          decisions={{}}
          onToggleSkip={() => {}}
          onToggleForce={() => {}}
        />,
      );

      expect(html).toContain('01/10/2026 a 31/10/2026');
      expect(html).toContain('Conta Avenue:');
      expect(html).toContain('12345678');
      expect(html).toContain('$ 1998.68');
      expect(html).toContain('$ 1.67');
      expect(html).toContain('$ 1997.01');
      expect(html).toContain('data-testid="avenue-opening-values"');
      expect(html).toContain('Valores de abertura:');
      expect(html).toContain('1.39');
      expect(html).toContain('2182.59');
      expect(html).toContain('2183.98');
    });
  });
});
