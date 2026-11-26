import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { mapTransferCostPreview } from '@atlas/ui';
import { TransferCostPreviewView } from '../../apps/atlas-app/src/features/portfolio/components/TransferCostPreviewView';
import { costPreviewRawFixture } from '../fixtures/r3b-r1-cost-preview.fixture';

function render(raw = costPreviewRawFixture(), state: 'READY' | 'STALE' = 'READY'): string {
  const preview = mapTransferCostPreview(raw)!;
  return renderToString(
    <TransferCostPreviewView
      preview={preview}
      state={state}
      isLoading={false}
      onGenerate={() => undefined}
      onConfirm={() => undefined}
    />,
  );
}

function appliedFixture() {
  const raw = costPreviewRawFixture();
  raw.reconstruction = {
    exists: true,
    eventId: 'tcr_abc123def456abc123def456',
    appliedCost: '9700.3632',
    appliedUnitCost: '8.08',
    appliedAcquisitionDate: '2018-10-10',
    evidenceStrength: 'OWNER_DECLARATION_ONLY',
    documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
    policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
    recordedAt: '2026-11-25T23:00:00.000Z',
    status: 'ACTIVE',
  };
  raw.persistenceAllowed = false;
  return raw;
}

describe('APP-23D-R3B-R3: owner-declared cost confirmation UX', () => {
  it('renders an unchecked acknowledgement and a disabled confirmation button by default', () => {
    const html = render();
    expect(html).toContain('data-testid="transfer-cost-confirmation"');
    expect(html).toContain('data-testid="transfer-cost-acknowledgement"');
    expect(html).toContain('Confirmar custo declarado');
    expect(html).toContain(
      'Confirmo que estes valores foram informados por mim e que o documento primário de comprovação não está disponível no momento.',
    );
    expect(html).toContain('disabled=""');
    expect(html).not.toContain('data-testid="transfer-cost-confirm-modal"');
    expect(html).not.toContain('Data de aquisição:');
    expect(html).toContain('JHSF3 e SAPR4 não são');
  });

  it('shows the applied receipt and no confirmation action after the write', () => {
    const html = render(appliedFixture());
    expect(html).toContain('data-testid="transfer-cost-reconstruction-receipt"');
    expect(html).toContain('tcr_abc123def456abc123def456');
    expect(html).toContain('R$ 9.700,36');
    expect(html).toContain('R$ 8,08');
    expect(html).toContain('10/10/2018');
    expect(html).toContain('Custo aplicado por declaração do titular');
    expect(html).toContain('Documento primário pendente');
    expect(html).toContain('OWNER_DECLARATION_COST_POLICY_V1');
    expect(html).toContain('Documento primário não localizado.');
    expect(html).toContain('revisão fiscal permanece necessária');
    expect(html).not.toContain('data-testid="transfer-cost-confirmation"');
    expect(html).not.toContain('Aplicar todos');
  });

  it('keeps the documentary warning and never claims full verification', () => {
    const html = render(appliedFixture());
    expect(html).toContain('Documento primário: ausente');
    expect(html).toContain('Documento primário pendente');
    expect(html).not.toContain('Totalmente documentado');
    expect(html).not.toContain('Completamente verificado');
    expect(html).not.toContain('Evidência completa');
    expect(html).not.toContain('Verified');
  });

  it('renders the stale preview state without enabling a blind confirmation', () => {
    const html = render(costPreviewRawFixture(), 'STALE');
    expect(html).toContain('Prévia desatualizada');
    expect(html).toContain('Gere novamente antes de qualquer decisão.');
    expect(html).toContain('disabled=""');
  });
});
