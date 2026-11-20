import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ImportPreviewSection } from '../../apps/atlas-app/src/features/imports/components/ImportPreviewSection';
import type { PreviewResponse, PreviewCandidate } from '../../apps/atlas-app/src/features/imports/types';

/**
 * APP-23E — a foreign row can be "ready to import" while its tax stays
 * unsupported. The preview must show both facts without confusing them.
 */

function candidate(over: Partial<PreviewCandidate> = {}): PreviewCandidate {
  return {
    rowNumber: 1,
    tradeDate: '2026-10-15',
    ticker: 'AAPL',
    operation: 'BUY',
    rawOperation: 'BUY',
    quantity: '0.5',
    unitPrice: '212.34',
    fees: '0',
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
    ...over,
  };
}

function preview(over: Partial<PreviewResponse> = {}): PreviewResponse {
  return {
    sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
    provider: 'ATLAS',
    fileName: 'modelo.csv',
    runId: null,
    candidates: [candidate()],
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

describe('APP-23E — foreign preview badges', () => {
  it('shows Exterior and "Fiscal não suportado" on an importable foreign row', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview()}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    expect(html).toContain('Exterior');
    expect(html).toContain('Fiscal não suportado');
    expect(html).toContain('USD');
    expect(html).toContain('Avenue');
  });

  it('does not tag a Brazilian row as foreign', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview({
          sourceId: 'B3_INVESTOR_EXPORT',
          candidates: [
            candidate({
              ticker: 'ITSA4',
              currency: 'BRL',
              operation: 'BUY',
              brokerLabel: 'NUBANK',
              custodyInstitutionCode: 'NUBANK',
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

    expect(html).not.toContain('preview-foreign-badge');
    expect(html).not.toContain('Fiscal não suportado');
  });
});
