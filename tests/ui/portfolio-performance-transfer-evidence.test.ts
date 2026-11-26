import { describe, it, expect } from 'vitest';
import { mapTransferEvidence, mapTransferEvidenceRecord } from '@atlas/ui';
import type { RawTransferEvidenceRecord } from '@atlas/ui';

function rawRecord(): RawTransferEvidenceRecord {
  return {
    gapId: 'evg_3e4ae2299545c8e8',
    traceIds: ['evg_3e4ae2299545c8e8', 'evg_opening'],
    transactionId: 'tx-itsa4',
    portfolioId: 'p1',
    accountId: 'acct-1',
    accountName: 'Custódia Principal',
    institutionId: 'inst-1',
    institutionName: 'B3 / Corretora Principal',
    institutionType: 'BROKER',
    asset: {
      id: 'a1',
      ticker: 'ITSA4',
      name: 'Itaúsa',
      type: 'STOCK',
      exchange: 'BVMF',
      currency: 'BRL',
    },
    type: 'TRANSFER_IN',
    tradeDate: '2025-12-31',
    settlementDate: null,
    currency: 'BRL',
    quantity: '1200.54',
    source: 'B3',
    provider: 'B3',
    externalId: null,
    notes: 'Importado de relatorio-consolidado-anual-2025.xlsx (linha 15)',
    createdAt: '2026-11-06T17:39:02.394Z',
    currentPosition: {
      accountQuantity: '1000.54',
      portfolioQuantity: '1000.54',
      totalCost: null,
      averageCost: null,
      costBasisStatus: 'INCOMPLETE',
    },
    quantityProvenance: {
      transferQuantity: '1200.54',
      totalAcquisitionQuantity: '1200.54',
      transferAcquisitionSharePercent: '100',
      fullyTransferOriginated: true,
    },
    appliedTransfer: {
      status: 'UNMATCHED_IN',
      carriedCost: null,
      costBasisStatus: 'INCOMPLETE',
    },
    evidence: {
      verifiedRecords: [
        {
          id: 'ev-1',
          evidenceType: 'BROKERAGE_NOTE',
          source: 'MANUAL_CONFIRMED',
          quantityCovered: '1200.54',
          unitCost: '8.08',
          totalCost: '9700.3632',
          currency: 'BRL',
          acquisitionDate: '2018-10-10',
          evidenceDate: null,
          status: 'VERIFIED',
          sourceReference: 'app xp',
          notes: null,
          version: 2,
          confirmedBy: 'owner',
          confirmedAt: '2026-11-18T13:40:31.972Z',
          supersedesId: 'ev-0',
        },
      ],
      historyRecords: [],
      coveredQuantity: '1200.54',
      coveragePercent: '100',
      totalHistoricalCost: '9700.3632',
      unitCosts: ['8.08'],
      acquisitionDates: ['2018-10-10'],
      strength: 'OWNER_DECLARATION_ONLY',
    },
    evidencePresent: [
      { type: 'TRANSFER_RECORD', labelKey: 'EVIDENCE.TRANSFER_RECORD', detail: '1200.54 cotas' },
      { type: 'COST_BASIS_EVIDENCE', labelKey: 'EVIDENCE.COST_BASIS_EVIDENCE', detail: '1 registro' },
    ],
    evidenceMissing: [
      {
        type: 'PRIMARY_BROKER_DOCUMENT',
        labelKey: 'EVIDENCE.PRIMARY_BROKER_DOCUMENT',
        detail: 'nota original',
      },
    ],
    checklist: [
      {
        key: 'originalQuantity',
        labelKey: 'TRANSFER_CHECKLIST.ORIGINAL_QUANTITY',
        status: 'PRESENT',
        detail: '1200.54',
      },
      {
        key: 'originalAcquisitionDate',
        labelKey: 'TRANSFER_CHECKLIST.ORIGINAL_ACQUISITION_DATE',
        status: 'PRESENT',
        detail: '2018-10-10',
      },
      {
        key: 'historicalCost',
        labelKey: 'TRANSFER_CHECKLIST.HISTORICAL_COST',
        status: 'PRESENT',
        detail: '9700.3632',
      },
      {
        key: 'priorBroker',
        labelKey: 'TRANSFER_CHECKLIST.PRIOR_BROKER',
        status: 'MISSING',
      },
      {
        key: 'supportingDocument',
        labelKey: 'TRANSFER_CHECKLIST.SUPPORTING_DOCUMENT',
        status: 'MISSING',
        detail: 'manual',
      },
    ],
    readiness: 'READY_FOR_HUMAN_CONFIRMATION',
    impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION', 'COST'],
    affectedPresets: ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'],
    taxImpactSummary: {
      status: 'POTENTIALLY_MATERIAL',
      detailKey: 'TAX_IMPACT.TRANSFER_COST_AFFECTS_FUTURE_CAPITAL_GAIN',
    },
    previewDesign: {
      contract: 'TRANSFER_IN_COST_PREVIEW_V1',
      writeReady: false,
      blockers: [
        'HUMAN_CONFIRMATION_REQUIRED',
        'PRIMARY_DOCUMENT_MISSING',
        'PRIOR_BROKER_UNKNOWN',
      ],
      noteKey: 'TRANSFER_PREVIEW.NO_WRITE_IN_DISCOVERY',
    },
  };
}

describe('APP-23D-R3B: transfer evidence view model', () => {
  it('maps the owner transfer evidence into Portuguese display fields', () => {
    const vm = mapTransferEvidenceRecord(rawRecord());
    expect(vm.ticker).toBe('ITSA4');
    expect(vm.readinessLabel).toBe('Requer confirmação humana');
    expect(vm.readinessVariant).toBe('warning');
    expect(vm.strengthLabel).toBe('Declaração do titular');
    expect(vm.strengthVariant).toBe('warning');
    expect(vm.quantityFormatted).toBe('1.200,54');
    expect(vm.tradeDateDisplay).toBe('31/12/2025');
    expect(vm.currentPosition.costBasisStatusLabel).toBe('Custo incompleto');
    expect(vm.currentPosition.totalCostFormatted).toBe('—');
    expect(vm.currentPosition.averageCostFormatted).toBe('—');
    expect(vm.appliedTransferStatusLabel).toBe('Entrada não pareada');
    expect(vm.evidence.coveragePercentFormatted).toBe('100,00%');
    expect(vm.evidence.totalHistoricalCostFormatted).toBe('R$ 9.700,36');
    expect(vm.evidence.unitCostsFormatted).toEqual(['R$ 8,08']);
    expect(vm.evidence.acquisitionDatesDisplay).toEqual(['10/10/2018']);
    expect(vm.evidence.verifiedCount).toBe(1);
  });

  it('maps checklist, evidence and impact labels without raw enums', () => {
    const vm = mapTransferEvidenceRecord(rawRecord());
    expect(vm.checklist.find((item) => item.key === 'originalQuantity')?.statusLabel).toBe(
      'Comprovado',
    );
    expect(vm.checklist.find((item) => item.key === 'historicalCost')?.statusLabel).toBe(
      'Comprovado',
    );
    expect(vm.checklist.find((item) => item.key === 'priorBroker')?.statusLabel).toBe(
      'Faltando',
    );
    expect(vm.checklist.find((item) => item.key === 'priorBroker')?.label).toBe(
      'Corretora anterior',
    );
    expect(vm.evidencePresent[0]?.label).toBe('Registro de transferência de custódia');
    expect(vm.evidencePresent[1]?.label).toBe('Evidência de custo registrada');
    expect(vm.evidenceMissing[0]?.label).toBe(
      'Nota de corretagem / confirmação de negociação',
    );
    expect(vm.impactedMetricLabels).toEqual([
      'TWR',
      'Série histórica',
      'Posição inicial',
      'Custo',
    ]);
    expect(vm.affectedPresetLabels).toContain('Início');
    expect(vm.taxImpactLabel).toContain('Pode afetar ganho de capital');
    expect(vm.previewBlockers).toEqual(
      expect.arrayContaining([
        'Confirmação humana explícita é obrigatória antes de qualquer gravação.',
        'Documento primário ainda não localizado.',
        'Corretora anterior não comprovada.',
      ]),
    );
    expect(vm.prefersNoWrite).toBe(true);

    const copy = [
      vm.readinessLabel,
      vm.strengthLabel,
      ...vm.checklist.map((item) => item.label),
      ...vm.checklist.map((item) => item.statusLabel),
      ...vm.evidencePresent.map((item) => item.label),
      ...vm.evidenceMissing.map((item) => item.label),
      vm.taxImpactLabel,
      ...vm.previewBlockers,
    ].join(' ');
    expect(copy).not.toMatch(
      /READY_FOR_HUMAN_CONFIRMATION|OWNER_DECLARATION_ONLY|TRANSFER_IN_COST_INCOMPLETE|HUMAN_CONFIRMATION_REQUIRED|EVIDENCE\./,
    );
  });

  it('maps the list response and handles absence', () => {
    const vm = mapTransferEvidence({
      portfolioId: 'p1',
      summary: {
        total: 1,
        readyForPreview: 0,
        readyForHumanConfirmation: 1,
        partialEvidence: 0,
        notReady: 0,
        primaryDocumentMissing: 1,
      },
      records: [rawRecord()],
    });
    expect(vm?.summary.total).toBe(1);
    expect(vm?.records).toHaveLength(1);
    expect(mapTransferEvidence(null)).toBeNull();
    expect(mapTransferEvidence(undefined)).toBeNull();
  });

  it('maps an applied owner declaration while keeping the documentary gap', () => {
    const raw = rawRecord();
    raw.reconstruction = {
      eventId: 'tcr_abc',
      appliedCost: '9700.3632',
      appliedUnitCost: '8.08',
      acquisitionDate: '2018-10-10',
      evidenceStrength: 'OWNER_DECLARATION_ONLY',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
      recordedAt: '2026-11-25T23:00:00.000Z',
    };
    const vm = mapTransferEvidenceRecord(raw)!;
    expect(vm.reconstruction?.appliedLabel).toBe(
      'Custo aplicado por declaração do titular',
    );
    expect(vm.reconstruction?.documentaryPendingLabel).toBe('Documento primário pendente');
    expect(vm.reconstruction?.appliedCostFormatted).toBe('R$ 9.700,36');
    expect(vm.reconstruction?.acquisitionDateDisplay).toBe('10/10/2018');
    expect(vm.reconstruction?.policyVersion).toBe('OWNER_DECLARATION_COST_POLICY_V1');
    expect(vm.evidence.strengthLabel).toBe('Declaração do titular');
  });
});
