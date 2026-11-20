import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ImportPreviewSection } from '../../apps/atlas-app/src/features/imports/components/ImportPreviewSection';
import type { PreviewResponse, PreviewCandidate } from '../../apps/atlas-app/src/features/imports/types';

/**
 * APP-23G — cash is presented as a cash movement, never as an investment trade,
 * and never with a tax conclusion.
 */

function cash(over: Partial<PreviewCandidate> = {}): PreviewCandidate {
  return {
    rowNumber: 1,
    tradeDate: '2026-10-21',
    ticker: '',
    operation: 'DEPOSIT',
    rawOperation: 'DEPOSIT',
    quantity: '0',
    unitPrice: '0',
    fees: '0',
    amount: '1000.00',
    currency: 'USD',
    brokerLabel: 'AVENUE',
    accountLabel: 'Avenue - Investment Account',
    status: 'READY',
    issues: [],
    assetId: null,
    assetResolution: 'NOT_FOUND',
    accountId: 'acc-avenue',
    duplicate: 'NEW',
    provider: 'ATLAS',
    custodyInstitutionCode: 'AVENUE',
    custodyLabel: 'AVENUE',
    custodyStatus: 'RESOLVED',
    ...over,
  };
}

function preview(over: Partial<PreviewResponse> = {}): PreviewResponse {
  return {
    sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
    provider: 'ATLAS',
    fileName: 'modelo.csv',
    runId: null,
    candidates: [cash()],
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

describe('APP-23G — cash preview', () => {
  it('labels a deposit as a cash movement without tax', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview()}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );
    expect(html).toContain('Movimentação de caixa');
    expect(html).toContain('sem apuração tributária');
    expect(html).toContain('USD');
    expect(html).not.toContain('IRRF');
  });

  it('shows the same cash semantics for a Brazilian deposit', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview({
          candidates: [
            cash({
              currency: 'BRL',
              brokerLabel: 'NUBANK',
              custodyInstitutionCode: 'NUBANK',
              custodyLabel: 'NUBANK',
            }),
          ],
          custodySummary: [
            {
              institutionCode: 'NUBANK',
              label: 'NUBANK',
              rowCount: 1,
              matchedInstitutionId: 'inst-nubank',
              matchedAccountId: 'acc-br',
              status: 'RESOLVED',
            },
          ],
        })}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );
    expect(html).toContain('Movimentação de caixa');
    expect(html).not.toContain('preview-foreign-badge');
  });
});
