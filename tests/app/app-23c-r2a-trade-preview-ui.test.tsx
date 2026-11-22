import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ImportPreviewSection } from '../../apps/atlas-app/src/features/imports/components/ImportPreviewSection';
import type { PreviewResponse, PreviewCandidate } from '../../apps/atlas-app/src/features/imports/types';

function createTradeConfirmationPreview(candidateOver: Partial<PreviewCandidate> = {}): PreviewResponse {
  const candidate: PreviewCandidate = {
    rowNumber: 1,
    tradeDate: '2026-08-14',
    settlementDate: '2026-08-17',
    ticker: 'STNE',
    operation: 'BUY',
    rawOperation: 'B',
    quantity: '2.53778',
    unitPrice: '9.5477000',
    fees: '0.00',
    principal: '24.23',
    commission: '0.00',
    transactionFee: '0.00',
    additionalFees: '0.00',
    netAmount: '24.23',
    tradeNumber: 'AVA0817',
    cusip: 'G85158106',
    description: '***STONECO LTD CLASS A COMMON SHARES',
    currency: 'USD',
    brokerLabel: 'AVENUE SECURITIES LLC',
    accountLabel: '6AU-69434',
    normalizedInstitution: 'AVENUE',
    externalId: 'AVA0817',
    status: 'NEEDS_REVIEW',
    issues: [
      {
        code: 'UNKNOWN_EXCHANGE',
        message: 'Bolsa não informada na confirmação de operação da Avenue. Verificação manual requerida.',
      },
    ],
    assetId: null,
    assetResolution: 'NOT_FOUND',
    accountId: null,
    accountResolution: 'NOT_FOUND',
    duplicate: 'NEW',
    provider: 'Avenue Securities LLC',
    ...candidateOver,
  };

  return {
    sourceType: 'AVENUE_PDF',
    provider: 'Avenue Securities LLC',
    fileName: 'Confirm_20261021.pdf',
    sourceId: 'AVENUE_TRADE_CONFIRMATION',
    sourceIssuerInstitutionCode: 'AVENUE',
    detectedLayout: 'AVENUE_TRADE_CONFIRMATION',
    detectedName: 'Avenue Trade Confirmation (Apex)',
    runId: 'test-run-id',
    candidates: [candidate],
    notices: [],
    custodySummary: [],
    custodyWarnings: [],
    summary: {
      totalRows: 1,
      ready: candidate.status === 'READY' ? 1 : 0,
      duplicates: 0,
      needsReview: candidate.status === 'NEEDS_REVIEW' ? 1 : 0,
      invalid: 0,
      unsupported: 0,
      ambiguousAssets: 0,
    },
  };
}

describe('APP-23C-R2A: Trade Confirmation Preview UI Enhancement', () => {
  it('renders the dedicated Trade Confirmation card with Identificação, Datas, and Financeiro sections', () => {
    const preview = createTradeConfirmationPreview();
    const html = renderToString(
      <ImportPreviewSection
        preview={preview}
        decisions={{}}
        onToggleSkip={() => {}}
        onToggleForce={() => {}}
      />,
    );

    // Section 26: Dedicated Card
    expect(html).toContain('data-testid="avenue-trade-confirmation-card"');
    expect(html).toContain('Detalhes da Nota de Corretagem (Trade Confirmation)');

    // Identificação block
    expect(html).toContain('Identificação');
    expect(html).toContain('STNE');
    expect(html).toContain('G85158106'); // CUSIP
    expect(html).toContain('AVA0817'); // Trade#
    expect(html).toContain('STONECO LTD CLASS A COMMON SHARES');

    // Datas block
    expect(html).toContain('Datas');
    expect(html).toContain('Data do Negócio (Trade Date)');
    expect(html).toContain('Data de Liquidação (Settlement Date)');

    // Financeiro block
    expect(html).toContain('Financeiro');
    expect(html).toContain('Quantidade');
    expect(html).toContain('2,53778');
    expect(html).toContain('Preço Unitário');
    expect(html).toContain('Principal');
    expect(html).toContain('Valor Líquido (Net Amount)');
    expect(html).toContain('USD');
  });

  it('renders BUY label cleanly (not cryptic B)', () => {
    const preview = createTradeConfirmationPreview();
    const html = renderToString(
      <ImportPreviewSection
        preview={preview}
        decisions={{}}
        onToggleSkip={() => {}}
        onToggleForce={() => {}}
      />,
    );

    // Section 28: BUY instead of B
    expect(html).toContain('>BUY<');
  });

  it('renders review status badges for foreign trade confirmation (Section 70)', () => {
    // Unresolved state
    const unresolvedPreview = createTradeConfirmationPreview();
    const htmlUnresolved = renderToString(
      <ImportPreviewSection
        preview={unresolvedPreview}
        decisions={{}}
        onToggleSkip={() => {}}
        onToggleForce={() => {}}
      />,
    );

    expect(htmlUnresolved).toContain('data-testid="preview-foreign-badge"');
    expect(htmlUnresolved).toContain('data-testid="preview-account-pending-badge"');
    expect(htmlUnresolved).toContain('Conta pendente');
    expect(htmlUnresolved).toContain('data-testid="preview-asset-pending-badge"');
    expect(htmlUnresolved).toContain('Ativo pendente');
    expect(htmlUnresolved).toContain('data-testid="preview-exchange-pending-badge"');
    expect(htmlUnresolved).toContain('Bolsa não comprovada');
    expect(htmlUnresolved).toContain('data-testid="preview-foreign-tax-badge"');
    expect(htmlUnresolved).toContain('Fiscal não suportado');

    // Fully resolved READY state
    const resolvedPreview = createTradeConfirmationPreview({
      status: 'READY',
      issues: [],
      assetId: 'asset-stne-id',
      assetResolution: 'RESOLVED',
      exchange: 'NASDAQ',
      accountId: 'account-avenue-id',
      accountResolution: 'RESOLVED',
    });

    const htmlResolved = renderToString(
      <ImportPreviewSection
        preview={resolvedPreview}
        decisions={{}}
        onToggleSkip={() => {}}
        onToggleForce={() => {}}
      />,
    );

    expect(htmlResolved).toContain('data-testid="preview-account-resolved-badge"');
    expect(htmlResolved).toContain('Conta resolvida');
    expect(htmlResolved).toContain('data-testid="preview-asset-resolved-badge"');
    expect(htmlResolved).toContain('Ativo resolvido');
    expect(htmlResolved).toContain('data-testid="preview-exchange-proven-badge"');
    expect(htmlResolved).toContain('Exchange comprovada (NASDAQ)');
    expect(htmlResolved).toContain('Pronta');
  });
});
