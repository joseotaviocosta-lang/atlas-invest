import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ImportPreviewSection } from '../../apps/atlas-app/src/features/imports/components/ImportPreviewSection';
import type { PreviewResponse, PreviewCandidate } from '../../apps/atlas-app/src/features/imports/types';

/**
 * PROJECT ATLAS — APP-23C-R1E
 * FOREIGN DIVIDEND PREVIEW SEMANTICS — GROSS/WITHHOLDING/NET DISPLAY WITHOUT TRADE COLUMNS
 * PILOT-014: FOREIGN_DIVIDEND_PREVIEW_USES_TRADE_COLUMNS
 */

function createDividendCandidate(over: Partial<PreviewCandidate> = {}): PreviewCandidate {
  return {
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
    brokerLabel: 'Avenue Securities LLC',
    accountLabel: '025847080',
    status: 'NEEDS_REVIEW',
    issues: [
      {
        code: 'UNKNOWN_EXCHANGE',
        message: 'Bolsa não informada no extrato da Avenue. Verificação manual requerida.',
      },
    ],
    assetId: null,
    assetResolution: 'NOT_FOUND',
    accountId: null,
    duplicate: 'NEW',
    provider: 'Avenue',
    custodyInstitutionCode: 'AVENUE',
    custodyLabel: 'Avenue Securities LLC',
    custodyStatus: 'RESOLVED',
    ...over,
  };
}

function createBuyCandidate(over: Partial<PreviewCandidate> = {}): PreviewCandidate {
  return {
    rowNumber: 2,
    tradeDate: '2026-10-15',
    ticker: 'STNE',
    operation: 'BUY',
    rawOperation: 'BUY',
    quantity: '2.53778',
    unitPrice: '13.79',
    fees: '0.00',
    currency: 'USD',
    brokerLabel: 'Avenue Securities LLC',
    accountLabel: '6AU-69434',
    status: 'NEEDS_REVIEW',
    issues: [],
    assetId: null,
    assetResolution: 'NOT_FOUND',
    accountId: null,
    duplicate: 'NEW',
    provider: 'Avenue',
    ...over,
  };
}

function createSellCandidate(over: Partial<PreviewCandidate> = {}): PreviewCandidate {
  return {
    rowNumber: 3,
    tradeDate: '2026-10-20',
    ticker: 'AAPL',
    operation: 'SELL',
    rawOperation: 'SELL',
    quantity: '10.00000',
    unitPrice: '220.50',
    fees: '1.25',
    currency: 'USD',
    brokerLabel: 'Avenue Securities LLC',
    accountLabel: '6AU-69434',
    status: 'READY',
    issues: [],
    assetId: 'asset-aapl',
    assetResolution: 'RESOLVED',
    accountId: 'acc-1',
    duplicate: 'NEW',
    provider: 'Avenue',
    ...over,
  };
}

function createPreviewResponse(candidates: PreviewCandidate[]): PreviewResponse {
  return {
    sourceType: 'AVENUE_PDF',
    provider: 'Avenue',
    fileName: 'Stmt_20261031.pdf',
    runId: null,
    detectedLayout: 'AVENUE_INVESTMENT_STATEMENT',
    detectedName: 'Avenue Securities — Investment Account Statement',
    candidates,
    summary: {
      totalRows: candidates.length,
      ready: candidates.filter((c) => c.status === 'READY').length,
      duplicates: 0,
      needsReview: candidates.filter((c) => c.status === 'NEEDS_REVIEW').length,
      invalid: 0,
      unsupported: 0,
      ambiguousAssets: 0,
    },
    sourceId: 'AVENUE_INVESTMENT_STATEMENT',
    sourceIssuerInstitutionCode: 'AVENUE',
    custodySummary: [
      {
        institutionCode: 'AVENUE',
        label: 'Avenue Securities LLC',
        rowCount: candidates.length,
        matchedInstitutionId: null,
        matchedAccountId: null,
        status: 'RESOLVED',
      },
    ],
    custodyWarnings: [],
  };
}

const noop = () => undefined;

describe('APP-23C-R1E: Foreign Dividend Preview Semantics (PILOT-014)', () => {
  it('renders gross, foreign withholding, and net for foreign dividend without trade quantity or unit price zeros', () => {
    const candidate = createDividendCandidate({
      amount: '0.40',
      withholding: '0.12',
      netAmount: '0.28',
    });
    const html = renderToString(
      <ImportPreviewSection
        preview={createPreviewResponse([candidate])}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    // Shows income semantics
    expect(html).toContain('data-testid="preview-income-withholding"');
    expect(html).toContain('Bruto');
    expect(html).toContain('USD 0,40');
    expect(html).toContain('Retenção no exterior');
    expect(html).toContain('USD 0,12');
    expect(html).toContain('Líquido');
    expect(html).toContain('USD 0,28');

    // Never labels foreign withholding as IRRF
    expect(html).not.toContain('IRRF');

    // Does NOT render quantity as 0
    expect(html).toContain('data-testid="preview-qty-na"');
    expect(html).not.toMatch(/<td[^>]*text-align:\s*right[^>]*>\s*0\s*<\/td>/);

    // Does NOT render unit price as USD 0,00
    expect(html).toContain('data-testid="preview-unit-price-na"');

    // Ticker and operation
    expect(html).toContain('CRM');
    expect(html).toContain('DIVIDEND');

    // Foreign tax badges
    expect(html).toContain('data-testid="preview-foreign-badge"');
    expect(html).toContain('Exterior');
    expect(html).toContain('data-testid="preview-foreign-tax-badge"');
    expect(html).toContain('Fiscal não suportado');

    // Review status
    expect(html).toContain('Precisa de Revisão');
  });

  it('renders missing withholding as em-dash (—) and not as zero', () => {
    const candidate = createDividendCandidate({
      amount: '1.50',
      withholding: null,
      netAmount: '1.50',
    });
    const html = renderToString(
      <ImportPreviewSection
        preview={createPreviewResponse([candidate])}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    expect(html).toContain('data-testid="preview-income-withholding"');
    expect(html).toContain('Bruto');
    expect(html).toContain('USD 1,50');
    expect(html).toContain('Retenção no exterior');
    // Em dash for missing withholding
    expect(html).toContain('—');
  });

  it('renders known zero withholding as explicit USD 0,00', () => {
    const candidate = createDividendCandidate({
      amount: '5.00',
      withholding: '0.00',
      netAmount: '5.00',
    });
    const html = renderToString(
      <ImportPreviewSection
        preview={createPreviewResponse([candidate])}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    expect(html).toContain('data-testid="preview-income-withholding"');
    expect(html).toContain('Bruto');
    expect(html).toContain('USD 5,00');
    expect(html).toContain('Retenção no exterior');
    expect(html).toContain('USD 0,00');
    expect(html).toContain('Líquido');
    expect(html).toContain('USD 5,00');
  });

  it('preserves BUY trades with real quantity and unit price (STNE regression)', () => {
    const candidate = createBuyCandidate();
    const html = renderToString(
      <ImportPreviewSection
        preview={createPreviewResponse([candidate])}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    // STNE BUY must render real quantity and price
    expect(html).toContain('STNE');
    expect(html).toContain('BUY');
    expect(html).toContain('2,53778');
    expect(html).toContain('USD 13,79');

    // Does NOT render NA tags
    expect(html).not.toContain('data-testid="preview-qty-na"');
    expect(html).not.toContain('data-testid="preview-unit-price-na"');
    expect(html).not.toContain('data-testid="preview-income-withholding"');
  });

  it('preserves SELL trades with real quantity and unit price', () => {
    const candidate = createSellCandidate();
    const html = renderToString(
      <ImportPreviewSection
        preview={createPreviewResponse([candidate])}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    expect(html).toContain('AAPL');
    expect(html).toContain('SELL');
    expect(html).toContain('10');
    expect(html).toContain('USD 220,50');

    expect(html).not.toContain('data-testid="preview-qty-na"');
    expect(html).not.toContain('data-testid="preview-unit-price-na"');
    expect(html).not.toContain('data-testid="preview-income-withholding"');
  });
});
