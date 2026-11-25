import { describe, it, expect } from 'vitest';
import { mapTransferCostPreview } from '@atlas/ui';
import { costPreviewRawFixture } from '../fixtures/r3b-r1-cost-preview.fixture';

describe('APP-23D-R3B-R1: transfer cost preview view model', () => {
  it('maps the declared-cost preview to Portuguese before/after values', () => {
    const vm = mapTransferCostPreview(costPreviewRawFixture());
    expect(vm).not.toBeNull();
    if (!vm) return;

    expect(vm.ticker).toBe('ITSA4');
    expect(vm.stateLabel).toBe('Prévia pronta (efêmera)');
    expect(vm.ownerDeclarationLabel).toBe('Declaração do titular');
    expect(vm.strengthLabel).toBe('Declaração do titular');
    expect(vm.documentaryStatusLabel).toBe('Documento primário: ausente');
    expect(vm.internalStatusLabel).toBe(
      'Status interno: verificado (não é prova documental primária)',
    );
    expect(vm.ownerBanner).toBe(
      'Esta prévia usa valores declarados pelo titular. Documento primário ainda não localizado.',
    );
    expect(vm.noWriteLabel).toBe('Nenhuma gravação será realizada.');
    expect(vm.evidence.coverageLabel).toBe('Cobertura da evidência declarada: 100,00%');
    expect(vm.evidence.declaredTotalCost).toBe('R$ 9.700,36');
    expect(vm.evidence.declaredUnitCost).toBe('R$ 8,08');
    expect(vm.evidence.acquisitionDates).toBe('10/10/2018');
    expect(vm.evidence.lots).toHaveLength(3);
    expect(vm.evidence.sourceLabel).toContain('Declaração do titular');

    const rows = new Map(vm.beforeAfterRows.map((row) => [row.key, row]));
    expect(rows.get('quantity')?.before).toBe('1.000,54');
    expect(rows.get('quantity')?.after).toBe('1.000,54');
    expect(rows.get('totalCost')?.before).toBe('—');
    expect(rows.get('totalCost')?.after).toBe('R$ 8.084,36');
    expect(rows.get('averageCost')?.before).toBe('—');
    expect(rows.get('averageCost')?.after).toBe('R$ 8,08');
    expect(rows.get('marketValue')?.before).toBe('R$ 13.057,05');
    expect(rows.get('marketValue')?.after).toBe('R$ 13.057,05');
    expect(rows.get('unrealized')?.before).toBe('—');
    expect(rows.get('unrealized')?.after).toBe('R$ 4.972,68');
    expect(rows.get('costConfidence')?.before).toBe('Incompleta');
    expect(rows.get('costConfidence')?.after).toBe('Conhecida');
    expect(rows.get('portfolioCostConfidence')?.before).toBe('Parcial');
    expect(rows.get('portfolioCostConfidence')?.after).toContain('Parcial');
    expect(rows.get('portfolioCostConfidence')?.after).toContain('outros gaps');

    expect(vm.cost.declaredHistoricalCost).toBe('R$ 9.700,36');
    expect(vm.cost.transferredQuantity).toBe('1.200,54');
    expect(vm.cost.currentQuantity).toBe('1.000,54');
    expect(vm.cost.remainingCost).toBe('R$ 8.084,36');
    expect(vm.cost.averageCost).toBe('R$ 8,08');
    expect(vm.cost.consumedCost).toBe('R$ 1.616,00');
    expect(vm.cost.costAtTransfer).toBe('R$ 9.700,36');
    expect(vm.cost.differenceLabel).toContain('custo atual desconhecido');
    expect(vm.cost.quantityInvariantLabel).toContain('Quantidade preservada');
    expect(vm.cost.marketValueInvariantLabel).toContain('Valor de mercado preservado');

    expect(vm.realized.hasPriorSales).toBe(true);
    expect(vm.realized.rows[0]?.beforeStatus).toBe('Incompleto');
    expect(vm.realized.rows[0]?.beforeCost).toBe('—');
    expect(vm.realized.rows[0]?.afterStatus).toBe('Conhecido');
    expect(vm.realized.rows[0]?.afterCost).toBe('R$ 1.616,00');
    expect(vm.realized.rows[0]?.afterGain).toBe('R$ 1.604,00');
    expect(vm.realized.rows[0]?.afterPercent).toBe('99,26%');

    expect(vm.confidence.beforeTwr).toBe('Parcial');
    expect(vm.confidence.projectedTwr).toBe('Parcial');
    expect(vm.confidence.beforeCostAsset).toBe('Incompleta');
    expect(vm.confidence.projectedCostAsset).toBe('Conhecida');
    expect(vm.confidence.beforeCostPortfolio).toBe('Parcial');
    expect(vm.confidence.projectedCostPortfolio).toBe('Parcial');
    expect(vm.confidence.resolvedCount).toBe(1);
    expect(vm.confidence.remainingCount).toBe(5);
    expect(vm.confidence.presetRows).toHaveLength(6);
    expect(vm.confidence.presetRows.every((row) => row.projectedOverall === 'Parcial')).toBe(
      true,
    );
    expect(vm.confidence.gapStatusLabel).toBe('Evidência pendente');
    expect(vm.confidence.falseCompleteNote).toContain('permanece parcial');
    expect(vm.confidence.remainingGapLabels.length).toBeGreaterThan(0);
    expect(vm.confidence.remainingGapLabels.map((gap) => gap.label)).toContain(
      'Fluxos externos de caixa ausentes',
    );

    expect(vm.tax.badge).toBe('Impacto fiscal potencial — revisão necessária');
    expect(vm.tax.noReassessmentLabel).toContain('Nenhum imposto');
    expect(vm.warnings.map((warning) => warning.label)).toEqual(
      expect.arrayContaining([
        'Valores declarados pelo titular.',
        'Documento primário ainda não localizado.',
        'Nenhuma gravação será realizada.',
        'Outros gaps de confiança permanecem.',
      ]),
    );
    expect(vm.fingerprintShort).toHaveLength(12);
    expect(vm.persistenceAllowed).toBe(false);
  });

  it('never exposes raw enums or internal keys in the primary copy', () => {
    const vm = mapTransferCostPreview(costPreviewRawFixture())!;
    const copy = [
      vm.stateLabel,
      vm.ownerDeclarationLabel,
      vm.documentaryStatusLabel,
      vm.strengthLabel,
      vm.internalStatusLabel,
      vm.evidence.coverageLabel,
      ...vm.beforeAfterRows.map((row) => `${row.label} ${row.before} ${row.after}`),
      vm.cost.modelLabel,
      vm.cost.attributionLabel,
      vm.realized.warning,
      ...vm.realized.rows.map(
        (row) => `${row.beforeStatus} ${row.afterStatus}`,
      ),
      vm.confidence.beforeTwr,
      vm.confidence.projectedTwr,
      ...vm.confidence.remainingGapLabels.map((gap) => gap.label),
      vm.tax.badge,
      ...vm.warnings.map((warning) => warning.label),
    ].join(' ');
    expect(copy).not.toMatch(
      /OWNER_DECLARATION_ONLY|PRIMARY_DOCUMENT_ABSENT|EVIDENCE_PENDING|TRANSFER_IN_COST_INCOMPLETE|TAX_IMPACT\.|PREVIEW\.|READY|PARTIAL|INCOMPLETE/,
    );
  });

  it('handles an absent preview', () => {
    expect(mapTransferCostPreview(null)).toBeNull();
    expect(mapTransferCostPreview(undefined)).toBeNull();
  });
});
