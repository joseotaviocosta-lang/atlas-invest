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

describe('APP-23D-R3B-R2: transfer cost policy UX', () => {
  it('renders the read-only policy disclosure with the selected policy', () => {
    const html = renderReady();
    expect(html).toContain('data-testid="transfer-cost-policy"');
    expect(html).toContain('Entender a política de custo declarado');
    expect(html).toContain('Política C — persistência condicional com proveniência permanente');
    expect(html).toContain('Elegível sob condições (gate humano pendente)');
    expect(html).toContain(
      'O Atlas pode futuramente usar esta declaração para cálculo operacional, mas a ausência de documento primário continuará registrada.',
    );
    expect(html).toContain('data-testid="transfer-cost-policy-dimensions"');
    expect(html).toContain('Confiança de cálculo de custo');
    expect(html).toContain('Confiança documental');
    expect(html).toContain('Confiança de evidência fiscal');
    expect(html).toContain('Confiança de performance (TWR)');
    expect(html).toContain('Referência de auditoria:');
    expect(html).toContain('OWNER_DECLARATION_COST_POLICY_V1');
  });

  it('keeps the documentary gap and the TWR partial visible', () => {
    const html = renderReady();
    expect(html).toContain('Documento primário pendente');
    expect(html).toContain('Documento primário não localizado.');
    expect(html).toContain('Parcial');
    expect(html).toContain('Resolvido operacionalmente');
    expect(html).toContain('continua parcial');
  });

  it('shows the future workbench labels without claiming they are current', () => {
    const html = renderReady();
    expect(html).toContain('Custo aplicado por declaração do titular');
    expect(html).toContain('Após aplicação operacional futura');
    expect(html).toContain('Somente com documento primário');
  });

  it('requires explicit acknowledgement text and describes the two-step gate', () => {
    const html = renderReady();
    expect(html).toContain(
      'Confirmo que estes valores foram informados por mim e que o documento primário de comprovação não está disponível no momento.',
    );
    expect(html).toContain('caixa de ciência (nunca pré-marcada)');
    expect(html).toContain('modal de confirmação final');
    expect(html).toContain('nunca pré-marcada');
  });

  it('declares tax review and the explicit human gate', () => {
    const html = renderReady();
    expect(html).toContain('Confirmação humana obrigatória');
    expect(html).toContain('Revisão fiscal necessária');
    expect(html).toContain('nenhum imposto é recalculado automaticamente');
    expect(html).toContain('data-testid="transfer-cost-confirmation"');
    expect(html).toContain('data-testid="transfer-cost-acknowledgement"');
    expect(html).toContain('Confirmar custo declarado');
  });

  it('exposes no batch action and no pre-checked acknowledgement', () => {
    const html = renderReady();
    expect(html).not.toContain('Aplicar todos');
    expect(html).not.toContain('Aplicar reconstrução');
    expect(html).not.toContain('Confirmar gravação');
    expect(html).not.toContain('Salvar custo');
    expect(html).not.toContain('type="checkbox" checked');
    expect(html).not.toContain('JHSF3 e SAPR4 serão alterados');
    expect(html).toContain('JHSF3 e SAPR4 não são');
  });
});
