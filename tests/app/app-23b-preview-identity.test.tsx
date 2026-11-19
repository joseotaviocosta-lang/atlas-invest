import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ImportPreviewSection } from '../../apps/atlas-app/src/features/imports/components/ImportPreviewSection';
import { InstitutionSourcesCard } from '../../apps/atlas-app/src/features/imports/components/InstitutionSourcesCard';
import type { PreviewResponse, PreviewCandidate } from '../../apps/atlas-app/src/features/imports/types';

/**
 * APP-23B — the preview must show where the document came from and who holds
 * the custody, as two distinct facts, and must never invent a custodian.
 */

function candidate(over: Partial<PreviewCandidate> = {}): PreviewCandidate {
  return {
    rowNumber: 1,
    tradeDate: '2026-10-08',
    ticker: 'ITSA4',
    operation: 'BUY',
    rawOperation: 'Compra',
    quantity: '100',
    unitPrice: '10.5',
    fees: '0',
    currency: 'BRL',
    brokerLabel: 'NU INVEST CORRETORA DE VALORES S.A.',
    accountLabel: 'NU INVEST CORRETORA DE VALORES S.A.',
    status: 'READY',
    issues: [],
    assetId: 'asset-itsa4',
    assetResolution: 'RESOLVED',
    accountId: 'acc-nubank',
    duplicate: 'NEW',
    provider: 'B3',
    custodyInstitutionCode: 'NUBANK',
    custodyLabel: 'NU INVEST CORRETORA DE VALORES S.A.',
    custodyStatus: 'RESOLVED',
    ...over,
  };
}

function preview(over: Partial<PreviewResponse> = {}): PreviewResponse {
  return {
    sourceType: 'B3_NEGOTIATION_XLSX',
    provider: 'B3',
    fileName: 'negociacao-2026-10.xlsx',
    runId: null,
    candidates: [candidate()],
    detectedLayout: 'B3_NEGOTIATION',
    detectedName: 'Negociação',
    summary: {
      totalRows: 1,
      ready: 1,
      duplicates: 0,
      needsReview: 0,
      invalid: 0,
      unsupported: 0,
      ambiguousAssets: 0,
    },
    sourceId: 'B3_INVESTOR_EXPORT',
    sourceIssuerInstitutionCode: 'B3',
    custodySummary: [
      {
        institutionCode: 'NUBANK',
        label: 'NU INVEST CORRETORA DE VALORES S.A.',
        rowCount: 1,
        matchedInstitutionId: 'inst-nubank',
        matchedAccountId: 'acc-nubank',
        status: 'RESOLVED',
      },
    ],
    custodyWarnings: [],
    ...over,
  };
}

const noop = () => undefined;

describe('APP-23B — preview source/custody identity', () => {
  it('shows the B3 document source and the Nubank custody separately', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview()}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    expect(html).toContain('import-preview-identity');
    expect(html).toContain('Origem');
    expect(html).toContain('B3 — Área do Investidor');
    expect(html).toContain('Instituição');
    expect(html).toContain('Nubank');
    expect(html).toContain('linha');
    expect(html).not.toContain('Instituição não identificada');
  });

  it('never fabricates a custodian when the document did not inform one', () => {
    const html = renderToString(
      <ImportPreviewSection
        preview={preview({
          candidates: [
            candidate({
              custodyInstitutionCode: null,
              custodyLabel: null,
              custodyStatus: 'NOT_INFORMED',
            }),
          ],
          custodySummary: [
            {
              institutionCode: null,
              label: null,
              rowCount: 1,
              matchedInstitutionId: null,
              matchedAccountId: null,
              status: 'NOT_INFORMED',
            },
          ],
          custodyWarnings: ['UNKNOWN_INSTITUTION'],
        })}
        decisions={{}}
        onToggleSkip={noop}
        onToggleForce={noop}
      />,
    );

    expect(html).toContain('Instituição não identificada');
    expect(html).toContain('Resolva a instituição antes de confirmar');
    expect(html).not.toContain('Nubank');
  });

  it('keeps the Nubank card honest about the B3 path for listed assets', () => {
    const html = renderToString(<InstitutionSourcesCard />);

    expect(html).toContain(
      'Investimentos negociados na B3 podem aparecer nos arquivos da Área do Investidor.',
    );
    expect(html).toContain('CDB, fundos e Caixinhas: documento específico, em preparação.');
    expect(html).toContain('Em preparação');
    // No overpromise: the card must not claim full Nubank coverage through B3.
    expect(html).not.toContain('Importe todos os investimentos');
    expect(html).not.toContain('Suportado');
    expect(html).not.toContain('Conectar');
  });
});
