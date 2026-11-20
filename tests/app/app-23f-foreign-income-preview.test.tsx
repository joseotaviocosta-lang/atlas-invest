import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ImportPreviewSection } from '../../apps/atlas-app/src/features/imports/components/ImportPreviewSection';
import type { PreviewResponse, PreviewCandidate } from '../../apps/atlas-app/src/features/imports/types';

/**
 * APP-23F — a foreign dividend shows gross, foreign withholding and net, always
 * in the event currency, and never calls the withholding "IRRF".
 */

function dividend(over: Partial<PreviewCandidate> = {}): PreviewCandidate {
  return {
    rowNumber: 1,
    tradeDate: '2026-10-20',
    ticker: 'AAPL',
    operation: 'DIVIDEND',
    rawOperation: 'DIVIDEND',
    quantity: '0',
    unitPrice: '0',
    fees: '0',
    amount: '10.00',
    currency: 'USD',
    brokerLabel: 'AVENUE',
    accountLabel: 'Avenue - Investment Account',
    status: 'READY',
    issues: [],
    assetId: 'asset-aapl',
    assetResolution: 'RESOLVED',
    accountId: 'acc-avenue',
    duplicate: 'NEW',
    provider: 'ATLAS',
    custodyInstitutionCode: 'AVENUE',
    custodyLabel: 'AVENUE',
    custodyStatus: 'RESOLVED',
    withholding: '3.00',
    netAmount: '7.00',
    ...over,
  };
}

function preview(over: Partial<PreviewResponse> = {}): PreviewResponse {
  return {
    sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
    provider: 'ATLAS',
    fileName: 'modelo.csv',
    runId: null,
    candidates: [dividend()],
    detectedLayout: null,
    detectedName: 'Modelo do Atlas',
    summary: {
      totalRows: 1,
      ready: 1,
      duplicates: 0,
      needsReview: 0,
      invalid: 0,
      unsupported: 0,
      ambiguousAssets: 0,
    },
    sourceId: 'ATLAS_UNIVERSAL_TEMPLATE',
    sourceIssuerInstitutionCode: null,
    custodySummary: [
      {
        institutionCode: 'AVENUE',
        label: 'AVENUE',
        rowCount: 1,
        matchedInstitutionId: 'inst-avenue',
        matchedAccountId: 'acc-avenue',
        status: 'RESOLVED',
      },
    ],
    custodyWarnings: [],
    ...over,
  };
}

const noop = () => undefined;

describe('APP-23F — foreign income preview', () => {
  it('shows gross, foreign withholding and net in USD', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview()}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    expect(html).toContain('Retenção no exterior');
    expect(html).toContain('Bruto');
    expect(html).toContain('Líquido');
    expect(html).toContain('USD');
    expect(html).toContain('Exterior');
    expect(html).toContain('Fiscal não suportado');
  });

  it('never labels foreign withholding as IRRF', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview()}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );
    expect(html).not.toContain('IRRF');
  });

  it('renders a missing withholding as a dash, not zero', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview({
          candidates: [dividend({ withholding: null, netAmount: null })],
        })}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );
    expect(html).toContain('preview-income-withholding');
    expect(html).toContain('—');
    expect(html).not.toContain('US$ 0,00');
  });
});
