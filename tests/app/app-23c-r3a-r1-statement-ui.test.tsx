import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ConfirmationGateSection } from '../../apps/atlas-app/src/features/imports/components/ConfirmationGateSection';
import { ImportPreviewSection } from '../../apps/atlas-app/src/features/imports/components/ImportPreviewSection';
import type {
  PreviewResponse,
  PreviewCandidate,
} from '../../apps/atlas-app/src/features/imports/types';

describe('APP-23C-R3A-R1: Avenue Statement Income Single-Event Confirmation Gate UI', () => {
  const readyCrmCandidate: PreviewCandidate = {
    rowNumber: 1,
    tradeDate: '2026-09-10',
    ticker: 'CRM',
    operation: 'DIVIDEND',
    rawOperation: 'DIVIDEND',
    quantity: '0',
    unitPrice: '0',
    fees: '0.00',
    amount: '0.40',
    taxes: '0.12',
    withholding: '0.12',
    netAmount: '0.28',
    currency: 'USD',
    accountLabel: '025847080',
    brokerLabel: 'Avenue Securities LLC',
    normalizedInstitution: 'AVENUE',
    externalId: 'AVENUE-DIV-025847080-2026-09-10-CRM',
    status: 'READY',
    issues: [],
    assetId: 'asset-crm-uuid',
    assetResolution: 'RESOLVED',
    accountId: 'acc-avenue-usd-uuid',
    accountResolution: 'RESOLVED',
    exchange: 'NYSE',
    duplicate: 'NEW',
    provider: 'Avenue',
    custodyInstitutionCode: 'AVENUE',
    custodyLabel: 'Avenue Securities LLC',
    custodyStatus: 'RESOLVED',
  };

  const mockStatementPreview: PreviewResponse = {
    sourceType: 'AVENUE_PDF',
    provider: 'Avenue',
    fileName: 'Stmt_20261031.pdf',
    runId: 'test-run-123',
    detectedLayout: 'AVENUE_INVESTMENT_STATEMENT',
    detectedName: 'Avenue Securities — Investment Account Statement',
    candidates: [readyCrmCandidate],
    notices: [],
    custodySummary: [],
    custodyWarnings: [],
    avenueStatement: {
      accountNumber: '025847080',
      statementPeriod: {
        raw: '2026-10-01 to 2026-10-31',
        start: '2026-10-01',
        end: '2026-10-31',
        formatted: '01/10/2026 a 31/10/2026',
      },
      summaryTotals: {
        openingCash: '100.00',
        openingSecuritiesValue: '2000.00',
        openingTotalEquity: '2100.00',
        closingCash: '1.67',
        closingSecuritiesValue: '1997.01',
        closingTotalEquity: '1998.68',
        taxableDividends: '0.40',
        nonResidentTaxPaid: '0.12',
        totalCash: '1.67',
        netAccountBalance: '1.67',
        securitiesValue: '1997.01',
        totalPricedPortfolio: '1997.01',
      },
      positions: [
        {
          ticker: 'CRM',
          description: 'Salesforce, Inc.',
          quantity: '5.0000',
          price: '300.00',
          marketValue: '1500.00',
        },
      ],
      cashSnapshots: [
        {
          description: 'Cash balance',
          amount: '1.67',
        },
      ],
    },
    summary: {
      totalRows: 1,
      ready: 1,
      duplicates: 0,
      needsReview: 0,
      invalid: 0,
      unsupported: 0,
      ambiguousAssets: 0,
    },
  };

  it('Gate A: renders Confirmar Importação (1) and scope disclaimer when dividend is eligible and READY', () => {
    const eligibility = {
      canConfirm: true,
      importableCount: 1,
      skippedCount: 0,
      autoSkippedCount: 0,
      blockedCount: 0,
      pendingCount: 0,
      hint: null,
    };

    const scopeDisclaimer =
      'Somente o evento de provento selecionado será gravado. Posições e saldos do extrato permanecem apenas para conciliação.';

    const html = renderToString(
      <ConfirmationGateSection
        eligibility={eligibility}
        isConfirming={false}
        onConfirm={() => {}}
        onCancel={() => {}}
        isPreviewOnly={false}
        statementScopeDisclaimer={scopeDisclaimer}
      />,
    );

    // Button is visible and enabled
    expect(html).toContain('Confirmar Importação (1)');
    expect(html).not.toContain('Visualização Preliminar (Gravação Desabilitada)');
    expect(html).not.toContain('data-testid="preview-only-badge"');

    // Summary count
    expect(html).toContain('1');
    expect(html).toContain('serão importadas');

    // Scope disclaimer is rendered
    expect(html).toContain('data-testid="avenue-statement-scope-disclaimer"');
    expect(html).toContain('Somente o evento de provento selecionado será gravado');
    expect(html).toContain('Posições e saldos do extrato permanecem apenas para conciliação');
  });

  it('Gate B: preserves preview-only mode when Statement dividend is not READY or isPreviewOnly=true', () => {
    const eligibility = {
      canConfirm: false,
      importableCount: 0,
      skippedCount: 0,
      autoSkippedCount: 0,
      blockedCount: 0,
      pendingCount: 1,
      hint: '1 item precisa de revisão e não será importado agora.',
    };

    const html = renderToString(
      <ConfirmationGateSection
        eligibility={eligibility}
        isConfirming={false}
        onConfirm={() => {}}
        onCancel={() => {}}
        isPreviewOnly={true}
        statementScopeDisclaimer={null}
      />,
    );

    expect(html).toContain('data-testid="preview-only-badge"');
    expect(html).toContain('Visualização Preliminar (Gravação Desabilitada)');
    expect(html).not.toContain('Confirmar Importação');
    expect(html).toContain('data-testid="avenue-preview-only-banner"');
    expect(html).not.toContain('data-testid="avenue-statement-scope-disclaimer"');
  });

  it('Gate C: ImportPreviewSection preserves snapshot reconciliation badge and tables', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={mockStatementPreview}
        decisions={{}}
        onToggleSkip={() => {}}
        onToggleForce={() => {}}
      />,
    );

    // Snapshot section exists with reconciliation badge
    expect(html).toContain('data-testid="avenue-statement-snapshots"');
    expect(html).toContain('Snapshot para Conciliação');
    expect(html).toContain('01/10/2026 a 31/10/2026');
    expect(html).toContain('025847080');

    // Summary totals
    expect(html).toContain('$ 1.67'); // Closing cash
    expect(html).toContain('$ 1997.01'); // Closing securities
    expect(html).toContain('$ 1998.68'); // Closing equity
    expect(html).toContain('$ 0.40'); // Taxable dividends
    expect(html).toContain('$ 0.12'); // Foreign tax paid

    // Positions and cash tables
    expect(html).toContain('data-testid="avenue-positions-table"');
    expect(html).toContain('data-testid="avenue-cash-table"');

    // Dividend candidate table
    expect(html).toContain('CRM');
    expect(html).toContain('DIVIDEND');
    expect(html).toContain('USD 0,40');
    expect(html).toContain('USD 0,12');
    expect(html).toContain('USD 0,28');
  });
});
