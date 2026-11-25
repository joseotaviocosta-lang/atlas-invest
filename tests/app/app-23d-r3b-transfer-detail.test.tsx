import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { TransferEvidenceDetail } from '../../apps/atlas-app/src/features/portfolio/components/TransferEvidenceDetail';
import type { TransferEvidenceRecordVM } from '@atlas/ui';

function record(): TransferEvidenceRecordVM {
  return {
    gapId: 'evg_3e4ae2299545c8e8',
    traceIds: ['evg_3e4ae2299545c8e8', 'evg_opening'],
    ticker: 'ITSA4',
    assetName: 'Itaúsa',
    assetTypeLabel: 'STOCK',
    accountName: 'Custódia Principal',
    institutionName: 'B3 / Corretora Principal',
    institutionTypeLabel: 'BROKER',
    quantityFormatted: '1.200,54',
    tradeDateDisplay: '31/12/2025',
    settlementDateDisplay: null,
    currency: 'BRL',
    source: 'B3',
    provider: 'B3',
    notes: 'Importado de relatorio-consolidado-anual-2025.xlsx (linha 15)',
    createdAtDisplay: '06/11/2026',
    readiness: 'READY_FOR_HUMAN_CONFIRMATION',
    readinessLabel: 'Requer confirmação humana',
    readinessVariant: 'warning',
    strength: 'OWNER_DECLARATION_ONLY',
    strengthLabel: 'Declaração do titular',
    strengthVariant: 'warning',
    currentPosition: {
      accountQuantityFormatted: '1.000,54',
      portfolioQuantityFormatted: '1.000,54',
      totalCostFormatted: '—',
      averageCostFormatted: '—',
      costBasisStatusLabel: 'Custo incompleto',
    },
    quantityProvenance: {
      transferQuantityFormatted: '1.200,54',
      totalAcquisitionQuantityFormatted: '1.200,54',
      sharePercentFormatted: '100,00%',
      fullyTransferOriginated: true,
    },
    appliedTransferStatusLabel: 'Entrada não pareada',
    evidence: {
      coveredQuantityFormatted: '1.200,54',
      coveragePercentFormatted: '100,00%',
      totalHistoricalCostFormatted: 'R$ 9.700,36',
      unitCostsFormatted: ['R$ 8,08'],
      acquisitionDatesDisplay: ['10/10/2018'],
      verifiedCount: 1,
      strengthLabel: 'Declaração do titular',
    },
    evidencePresent: [
      { label: 'Registro de transferência de custódia', detail: '1200.54 cotas' },
      { label: 'Evidência de custo registrada', detail: '1 registro VERIFIED' },
    ],
    evidenceMissing: [
      {
        label: 'Nota de corretagem / confirmação de negociação',
        detail: 'documento original',
      },
    ],
    checklist: [
      {
        key: 'originalQuantity',
        label: 'Quantidade original',
        status: 'PRESENT',
        statusLabel: 'Comprovado',
        statusVariant: 'positive',
        detail: '1.200,54',
      },
      {
        key: 'originalAcquisitionDate',
        label: 'Data original de aquisição',
        status: 'PRESENT',
        statusLabel: 'Comprovado',
        statusVariant: 'positive',
        detail: '10/10/2018',
      },
      {
        key: 'historicalCost',
        label: 'Custo histórico',
        status: 'PRESENT',
        statusLabel: 'Comprovado',
        statusVariant: 'positive',
        detail: 'R$ 9.700,36',
      },
      {
        key: 'priorBroker',
        label: 'Corretora anterior',
        status: 'MISSING',
        statusLabel: 'Faltando',
        statusVariant: 'negative',
      },
      {
        key: 'supportingDocument',
        label: 'Documento comprobatório',
        status: 'MISSING',
        statusLabel: 'Faltando',
        statusVariant: 'negative',
        detail: 'Evidência confirmada manualmente; documento primário não localizado.',
      },
    ],
    impactedMetricLabels: ['TWR', 'Série histórica', 'Posição inicial', 'Custo'],
    affectedPresetLabels: ['1 mês', '3 meses', '6 meses', 'No ano', '1 ano', 'Início'],
    taxImpactLabel:
      'Pode afetar ganho de capital futuro. Nenhum cálculo fiscal foi executado nesta fase.',
    taxImpactDetail: 'TAX_IMPACT.TRANSFER_COST_AFFECTS_FUTURE_CAPITAL_GAIN',
    previewBlockers: [
      'Confirmação humana explícita é obrigatória antes de qualquer gravação.',
      'Documento primário ainda não localizado.',
      'Corretora anterior não comprovada.',
    ],
    prefersNoWrite: true,
  };
}

describe('APP-23D-R3B: TransferEvidenceDetail', () => {
  it('renders transfer facts, current cost, evidence checklist and readiness', () => {
    const html = renderToString(<TransferEvidenceDetail record={record()} />);

    expect(html).toContain('data-testid="transfer-evidence-detail"');
    expect(html).toContain('ITSA4');
    expect(html).toContain('Itaúsa');
    expect(html).toContain('Requer confirmação humana');
    expect(html).toContain('Declaração do titular');
    expect(html).toContain('1.200,54');
    expect(html).toContain('31/12/2025');
    expect(html).toContain('Custódia Principal');
    expect(html).toContain('B3 / Corretora Principal');
    expect(html).toContain('Custo incompleto');
    expect(html).toContain('Entrada não pareada');
    expect(html).toContain('100,00%');
    expect(html).toContain('R$ 9.700,36');
    expect(html).toContain('R$ 8,08');
    expect(html).toContain('10/10/2018');
    expect(html).toContain('Quantidade original');
    expect(html).toContain('Data original de aquisição');
    expect(html).toContain('Custo histórico');
    expect(html).toContain('Corretora anterior');
    expect(html).toContain('Documento comprobatório');
    expect(html).toContain('Comprovado');
    expect(html).toContain('Faltando');
    expect(html).toContain('Evidência existente');
    expect(html).toContain('Evidência faltante');
    expect(html).toContain('Registro de transferência de custódia');
    expect(html).toContain('Nota de corretagem / confirmação de negociação');
  });

  it('renders the preview design as not writable and never exposes mutation actions', () => {
    const html = renderToString(<TransferEvidenceDetail record={record()} />);
    expect(html).toContain('Prévia de reconstrução (design)');
    expect(html).toContain('Gravação permitida nesta fase:');
    expect(html).toContain('não');
    expect(html).toContain('Confirmação humana explícita é obrigatória antes de qualquer gravação.');
    expect(html).toContain(
      'Nenhum custo, data ou transação é criado ou alterado nesta fase.',
    );
    expect(html).not.toMatch(/Corrigir|Aplicar|Inferir|Gravar|Ajustar posição/i);
  });

  it('never leaks raw enums or internal keys into the primary UX', () => {
    const html = renderToString(<TransferEvidenceDetail record={record()} />);
    expect(html).not.toContain('READY_FOR_HUMAN_CONFIRMATION');
    expect(html).not.toContain('OWNER_DECLARATION_ONLY');
    expect(html).not.toContain('TRANSFER_IN_COST_INCOMPLETE');
    expect(html).not.toContain('HUMAN_CONFIRMATION_REQUIRED');
    expect(html).not.toContain('EVIDENCE.');
  });
});
