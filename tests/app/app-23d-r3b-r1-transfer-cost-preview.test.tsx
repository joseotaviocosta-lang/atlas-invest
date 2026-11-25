import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { mapTransferCostPreview } from '@atlas/ui';
import { TransferCostPreviewView } from '../../apps/atlas-app/src/features/portfolio/components/TransferCostPreviewView';
import { costPreviewRawFixture } from '../fixtures/r3b-r1-cost-preview.fixture';

function renderReady(): string {
  const preview = mapTransferCostPreview(costPreviewRawFixture())!;
  return renderToString(
    <TransferCostPreviewView
      preview={preview}
      state="READY"
      isLoading={false}
      onGenerate={() => undefined}
    />,
  );
}

describe('APP-23D-R3B-R1: TransferCostPreviewView', () => {
  it('renders the before/after table, evidence, confidence and fiscal boundary', () => {
    const html = renderReady();

    expect(html).toContain('data-testid="transfer-cost-preview"');
    expect(html).toContain('Prévia de reconstrução de custo');
    expect(html).toContain('Pré-visualizar reconstrução');
    expect(html).toContain(
      'Esta prévia usa valores declarados pelo titular. Documento primário ainda não localizado.',
    );
    expect(html).toContain('Nenhuma gravação será realizada.');
    expect(html).toContain('Declaração do titular');
    expect(html).toContain('Documento primário: ausente');
    expect(html).toContain('data-testid="transfer-cost-preview-before-after"');
    expect(html).toContain('1.000,54');
    expect(html).toContain('R$ 8.084,36');
    expect(html).toContain('R$ 8,08');
    expect(html).toContain('R$ 13.057,05');
    expect(html).toContain('R$ 4.972,68');
    expect(html).toContain('Incompleta');
    expect(html).toContain('Conhecida');
    expect(html).toContain('outros gaps');
    expect(html).toContain('data-testid="transfer-cost-preview-evidence"');
    expect(html).toContain('Cobertura da evidência declarada: 100,00%');
    expect(html).toContain('R$ 9.700,36');
    expect(html).toContain('10/10/2018');
    expect(html).toContain('Lote');
    expect(html).toContain('Verificado internamente');
    expect(html).toContain('data-testid="transfer-cost-preview-confidence"');
    expect(html).toContain('Parcial');
    expect(html).toContain('Outros gaps preservados');
    expect(html).toContain('Evidência pendente');
    expect(html).toContain('não declara');
    expect(html).toContain('data-testid="transfer-cost-preview-tax"');
    expect(html).toContain('Impacto fiscal potencial — revisão necessária');
    expect(html).toContain('Nenhum imposto foi recalculado ou aplicado');
    expect(html).toContain('A reconstrução também altera a base histórica consumida por vendas posteriores.');
    expect(html).toContain('Outros gaps de confiança permanecem.');
    expect(html).toContain('Referência da prévia:');
  });

  it('never exposes a persistence action', () => {
    const html = renderReady();
    expect(html).not.toMatch(
      />\s*(Aplicar|Confirmar gravação|Corrigir|Salvar custo|Atualizar ledger)\s*</i,
    );
    expect(html).not.toContain('Aplicar reconstrução');
    expect(html).not.toContain('Confirmar gravação');
    expect(html).not.toContain('Salvar custo');
    expect(html).not.toContain('Atualizar ledger');
  });

  it('does not leak raw enums or internal keys', () => {
    const html = renderReady();
    expect(html).not.toContain('OWNER_DECLARATION_ONLY');
    expect(html).not.toContain('PRIMARY_DOCUMENT_ABSENT');
    expect(html).not.toContain('EVIDENCE_PENDING');
    expect(html).not.toContain('TRANSFER_IN_COST_INCOMPLETE');
    expect(html).not.toContain('TAX_IMPACT.');
    expect(html).not.toContain('PREVIEW.');
    expect(html).not.toContain('>VERIFIED<');
  });

  it('shows the disclosure before generation and never renders a false complete message', () => {
    const html = renderToString(
      <TransferCostPreviewView
        preview={null}
        state="NOT_GENERATED"
        isLoading={false}
        onGenerate={() => undefined}
      />,
    );
    expect(html).toContain(
      'Esta prévia usa valores declarados pelo titular. Documento primário ainda não localizado.',
    );
    expect(html).toContain('Nenhuma gravação será realizada.');
    expect(html).toContain('Pré-visualizar reconstrução');
    expect(html).toContain('Documento primário: ausente');
    expect(html).not.toContain('data-testid="transfer-cost-preview-before-after"');
    expect(html).not.toContain('A rentabilidade ficará confiável');
    expect(html).not.toContain('rentabilidade completa');
  });

  it('renders a stale preview as stale while keeping the no-write gate', () => {
    const preview = mapTransferCostPreview(costPreviewRawFixture())!;
    const html = renderToString(
      <TransferCostPreviewView
        preview={preview}
        state="STALE"
        isLoading={false}
        onGenerate={() => undefined}
      />,
    );
    expect(html).toContain('Prévia desatualizada');
    expect(html).toContain('Gere novamente antes de qualquer decisão.');
    expect(html).toContain('Nenhuma gravação será realizada.');
  });
});
