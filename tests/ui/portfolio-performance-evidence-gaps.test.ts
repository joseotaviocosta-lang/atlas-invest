import { describe, it, expect } from 'vitest';
import {
  evidenceGapCategoryGroup,
  filterEvidenceGaps,
  groupEvidenceGaps,
  mapEvidenceGaps,
  sortEvidenceGaps,
} from '@atlas/ui';
import type { RawEvidenceGapsResponse } from '@atlas/ui';

/**
 * APP-23D-R3A — Historical Evidence Workbench view model.
 */

function fixture(): RawEvidenceGapsResponse {
  return {
    portfolioId: 'p1',
    summary: {
      open: 4,
      blocking: 1,
      warning: 3,
      info: 0,
      evidencePending: 2,
      affectedAssets: 2,
      affectedPeriods: 6,
    },
    gaps: [
      {
        id: 'evg_cash',
        traceIds: ['evg_cash'],
        scope: 'PORTFOLIO',
        code: 'MISSING_EXTERNAL_CASH_FLOWS',
        severity: 'WARNING',
        status: 'OPEN',
        titleKey: 'EVIDENCE_GAP.MISSING_EXTERNAL_CASH_FLOWS.TITLE',
        descriptionKey: 'EVIDENCE_GAP.MISSING_EXTERNAL_CASH_FLOWS.DESCRIPTION',
        recommendedActionKey: 'EVIDENCE_GAP.MISSING_EXTERNAL_CASH_FLOWS.ACTION',
        fromDate: '2019-11-28',
        toDate: null,
        ongoing: true,
        affectedAssetIds: [],
        affectedTickers: [],
        impactedMetrics: ['TWR', 'XIRR', 'SERIES'],
        affectedPresets: ['3M', 'INCEPTION'],
        evidencePresent: [{ type: 'TRANSACTION', labelKey: 'EVIDENCE.TRANSACTION' }],
        evidenceMissing: [
          { type: 'CASH_STATEMENT', labelKey: 'EVIDENCE.CASH_STATEMENT' },
          { type: 'BROKER_STATEMENT', labelKey: 'EVIDENCE.BROKER_STATEMENT' },
        ],
      },
      {
        id: 'evg_transfer',
        traceIds: ['evg_transfer', 'evg_opening'],
        scope: 'ASSET',
        code: 'TRANSFER_IN_COST_INCOMPLETE',
        severity: 'WARNING',
        status: 'EVIDENCE_PENDING',
        titleKey: 'EVIDENCE_GAP.TRANSFER_IN_COST_INCOMPLETE.TITLE',
        descriptionKey: 'EVIDENCE_GAP.TRANSFER_IN_COST_INCOMPLETE.DESCRIPTION',
        recommendedActionKey: 'EVIDENCE_GAP.TRANSFER_IN_COST_INCOMPLETE.ACTION',
        fromDate: '2025-12-31',
        toDate: '2025-12-31',
        ongoing: false,
        affectedAssetIds: ['a1'],
        affectedTickers: ['ITSA4'],
        impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION', 'COST'],
        affectedPresets: ['YTD', '1Y', 'INCEPTION'],
        evidencePresent: [{ type: 'TRANSFER_RECORD', labelKey: 'EVIDENCE.TRANSFER_RECORD' }],
        evidenceMissing: [
          { type: 'BROKER_STATEMENT', labelKey: 'EVIDENCE.BROKER_STATEMENT' },
          { type: 'TRADE_CONFIRMATION', labelKey: 'EVIDENCE.TRADE_CONFIRMATION' },
        ],
      },
      {
        id: 'evg_corporate',
        traceIds: ['evg_corporate'],
        scope: 'ASSET',
        code: 'CORPORATE_ACTION_GAP',
        severity: 'WARNING',
        status: 'EVIDENCE_PENDING',
        titleKey: 'EVIDENCE_GAP.CORPORATE_ACTION_GAP.TITLE',
        descriptionKey: 'EVIDENCE_GAP.CORPORATE_ACTION_GAP.DESCRIPTION',
        recommendedActionKey: 'EVIDENCE_GAP.CORPORATE_ACTION_GAP.ACTION',
        fromDate: '2020-10-29',
        toDate: '2022-09-02',
        ongoing: false,
        affectedAssetIds: ['a2'],
        affectedTickers: ['IRBR3'],
        impactedMetrics: ['TWR', 'SERIES', 'PRICE_CONTINUITY'],
        affectedPresets: ['1M', '1Y'],
        evidencePresent: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.MARKET_QUOTE' }],
        evidenceMissing: [
          { type: 'CORPORATE_ACTION_NOTICE', labelKey: 'EVIDENCE.CORPORATE_ACTION_NOTICE' },
        ],
      },
      {
        id: 'evg_coverage',
        traceIds: ['evg_coverage'],
        scope: 'PERIOD',
        code: 'PARTIAL_VALUATION_COVERAGE',
        severity: 'BLOCKING',
        status: 'OPEN',
        titleKey: 'EVIDENCE_GAP.PARTIAL_VALUATION_COVERAGE.TITLE',
        descriptionKey: 'EVIDENCE_GAP.PARTIAL_VALUATION_COVERAGE.DESCRIPTION',
        recommendedActionKey: 'EVIDENCE_GAP.PARTIAL_VALUATION_COVERAGE.ACTION',
        fromDate: '2026-10-25',
        toDate: '2026-11-25',
        ongoing: false,
        affectedAssetIds: [],
        affectedTickers: [],
        impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION'],
        affectedPresets: ['1M'],
        evidencePresent: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.MARKET_QUOTE' }],
        evidenceMissing: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.OFFICIAL_QUOTE_HISTORY' }],
      },
    ],
  };
}

describe('APP-23D-R3A: evidence workbench view model', () => {
  it('maps gaps to Portuguese copy, labels and intervals', () => {
    const vm = mapEvidenceGaps(fixture())!;
    expect(vm.summary.open).toBe(4);
    expect(vm.summary.blocking).toBe(1);
    expect(vm.summary.affectedAssets).toBe(2);
    expect(vm.summary.affectedPeriods).toBe(6);

    const cash = vm.gaps.find((gap) => gap.code === 'MISSING_EXTERNAL_CASH_FLOWS')!;
    expect(cash.title).toBe('Histórico de aportes e retiradas externas ausente');
    expect(cash.statusLabel).toBe('Aberto');
    expect(cash.severityLabel).toBe('Atenção');
    expect(cash.scopeLabel).toBe('Carteira');
    expect(cash.intervalLabel).toBe('Desde 28/11/2019 · em andamento');
    expect(cash.impactedMetricLabels).toEqual(
      expect.arrayContaining(['TWR', 'XIRR', 'Série histórica']),
    );
    expect(cash.affectedPresetLabels).toEqual(
      expect.arrayContaining(['3 meses', 'Início']),
    );
    expect(cash.evidencePresent[0]!.label).toBe('Transações do livro-razão');
    expect(cash.evidenceMissing.map((item) => item.label)).toEqual(
      expect.arrayContaining(['Extrato bancário / transferências', 'Nota/posição da corretora']),
    );

    const transfer = vm.gaps.find((gap) => gap.code === 'TRANSFER_IN_COST_INCOMPLETE')!;
    expect(transfer.title).toBe('Transferência de entrada sem custo histórico suficiente');
    expect(transfer.statusLabel).toBe('Evidência pendente');
    expect(transfer.intervalLabel).toBe('Em 31/12/2025');
    expect(transfer.affectedTickers).toEqual(['ITSA4']);
    expect(transfer.traceIds).toEqual(['evg_transfer', 'evg_opening']);

    const corporate = vm.gaps.find((gap) => gap.code === 'CORPORATE_ACTION_GAP')!;
    expect(corporate.title).toBe('Possível evento societário não documentado');
    expect(corporate.description).not.toMatch(/split|ratio|25:1|10:1/i);

    const coverage = vm.gaps.find((gap) => gap.code === 'PARTIAL_VALUATION_COVERAGE')!;
    expect(coverage.severityLabel).toBe('Bloqueante');
    expect(coverage.intervalLabel).toBe('De 25/10/2026 a 25/11/2026');
  });

  it('sorts by severity first', () => {
    const vm = mapEvidenceGaps(fixture())!;
    expect(vm.gaps[0]!.code).toBe('PARTIAL_VALUATION_COVERAGE');
    const sorted = sortEvidenceGaps(vm.gaps);
    expect(sorted.map((gap) => gap.severityRank)).toEqual([3, 2, 2, 2]);
  });

  it('filters by cash, transfer, corporate and quotes', () => {
    const vm = mapEvidenceGaps(fixture())!;
    expect(filterEvidenceGaps(vm.gaps, 'ALL')).toHaveLength(4);
    expect(filterEvidenceGaps(vm.gaps, 'CASH').map((gap) => gap.code)).toEqual([
      'MISSING_EXTERNAL_CASH_FLOWS',
    ]);
    expect(filterEvidenceGaps(vm.gaps, 'TRANSFER').map((gap) => gap.code)).toEqual([
      'TRANSFER_IN_COST_INCOMPLETE',
    ]);
    expect(filterEvidenceGaps(vm.gaps, 'CORPORATE').map((gap) => gap.code)).toEqual([
      'CORPORATE_ACTION_GAP',
    ]);
    expect(filterEvidenceGaps(vm.gaps, 'QUOTES').map((gap) => gap.code)).toEqual([
      'PARTIAL_VALUATION_COVERAGE',
    ]);
    expect(evidenceGapCategoryGroup('UNKNOWN_OPENING_CAPITAL')).toBe('CASH');
    expect(evidenceGapCategoryGroup('MISSING_QUOTE_HISTORY')).toBe('QUOTES');
  });

  it('groups by category, asset and severity', () => {
    const vm = mapEvidenceGaps(fixture())!;
    const byCategory = groupEvidenceGaps(vm.gaps, 'CATEGORY');
    expect(byCategory.map((group) => group.label)).toEqual(
      expect.arrayContaining([
        'Aportes/Caixa',
        'Transferências',
        'Eventos societários',
        'Cotações',
      ]),
    );
    const byAsset = groupEvidenceGaps(vm.gaps, 'ASSET');
    expect(byAsset.map((group) => group.label)).toEqual(
      expect.arrayContaining(['Carteira', 'ITSA4', 'IRBR3']),
    );
    const bySeverity = groupEvidenceGaps(vm.gaps, 'SEVERITY');
    expect(bySeverity.map((group) => group.label)).toEqual(
      expect.arrayContaining(['Bloqueante', 'Atenção']),
    );
  });

  it('never exposes raw enums or internal keys as primary copy', () => {
    const vm = mapEvidenceGaps(fixture())!;
    for (const gap of vm.gaps) {
      const copy = [
        gap.title,
        gap.description,
        gap.recommendedAction,
        gap.statusLabel,
        gap.severityLabel,
        gap.scopeLabel,
        ...gap.impactedMetricLabels,
        ...gap.affectedPresetLabels,
        ...gap.evidencePresent.map((item) => item.label),
        ...gap.evidenceMissing.map((item) => item.label),
      ].join(' ');
      expect(copy).not.toMatch(
        /MISSING_EXTERNAL_CASH_FLOWS|TRANSFER_IN_COST_INCOMPLETE|CORPORATE_ACTION_GAP|PARTIAL_VALUATION_COVERAGE|EVIDENCE_PENDING|EVIDENCE\./,
      );
    }
    expect(mapEvidenceGaps(null)).toBeNull();
  });

  it('marks owner-declared cost as applied without resolving the documentary gap', () => {
    const raw = fixture();
    const transferGap = raw.gaps.find(
      (gap) => gap.code === 'TRANSFER_IN_COST_INCOMPLETE',
    )!;
    transferGap.reconstruction = {
      eventId: 'tcr_abc',
      appliedCost: '9700.3632',
      acquisitionDate: '2018-10-10',
      evidenceStrength: 'OWNER_DECLARATION_ONLY',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
      recordedAt: '2026-11-25T23:00:00.000Z',
    };
    const vm = mapEvidenceGaps(raw)!;
    const gap = vm.gaps.find((candidate) => candidate.id === transferGap.id)!;
    expect(gap.status).toBe('EVIDENCE_PENDING');
    expect(gap.ownerDeclarationApplied).toBe(true);
    expect(gap.ownerDeclarationLabel).toBe('Custo aplicado por declaração do titular');
    expect(gap.documentaryPendingLabel).toBe('Documento primário pendente');
    expect(gap.title).toBe('Custo histórico aplicado por declaração do titular');
    expect(gap.description).toContain('documento primário continua ausente');
    expect(gap.recommendedAction).toContain('documento primário');
    expect(gap.reconstructionEventId).toBe('tcr_abc');
  });
});
