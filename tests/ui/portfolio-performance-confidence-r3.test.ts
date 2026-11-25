import { describe, it, expect } from 'vitest';
import {
  describePerformanceGap,
  getPerformanceConfidenceBadgeVariant,
  getPerformanceConfidenceLabel,
  mapPerformanceConfidence,
} from '@atlas/ui';

/**
 * APP-23D-R3 — confidence view-model presentation contract.
 */
describe('APP-23D-R3: performance confidence view model', () => {
  it('maps PARTIAL gaps to human-readable descriptions, period labels and assets', () => {
    const vm = mapPerformanceConfidence({
      status: 'PARTIAL',
      gaps: [
        {
          code: 'MISSING_EXTERNAL_CASH_FLOWS',
          severity: 'WARNING',
          fromDate: '2019-11-28',
          toDate: null,
          ongoing: true,
          affectedAssetIds: [],
          affectedTickers: [],
          impacts: ['TWR'],
        },
        {
          code: 'TRANSFER_IN_COST_INCOMPLETE',
          severity: 'WARNING',
          fromDate: '2025-12-31',
          toDate: '2025-12-31',
          ongoing: false,
          affectedAssetIds: ['a'],
          affectedTickers: ['ITSA4'],
          impacts: ['TWR'],
        },
      ],
    });

    expect(vm).not.toBeNull();
    expect(vm!.statusLabel).toBe('Parcial');
    expect(vm!.badgeVariant).toBe('warning');
    expect(vm!.hasGaps).toBe(true);
    expect(vm!.gaps[0]!.description).toBe(
      'O histórico de aportes e retiradas externas não está registrado.',
    );
    expect(vm!.gaps[0]!.periodLabel).toBe('Em andamento');
    expect(vm!.gaps[1]!.description).toBe(
      'Há transferências de entrada com custo histórico incompleto.',
    );
    expect(vm!.gaps[1]!.periodLabel).toBe('Em 31/12/2025');
    expect(vm!.gaps[1]!.affectedTickers).toEqual(['ITSA4']);
    expect(vm!.primaryReason).toBe('Aportes e retiradas externas não registrados');
  });

  it('maps COMPLETE/UNAVAILABLE labels and badge variants', () => {
    expect(getPerformanceConfidenceLabel('COMPLETE')).toBe('Confiável');
    expect(getPerformanceConfidenceLabel('PARTIAL')).toBe('Parcial');
    expect(getPerformanceConfidenceLabel('UNAVAILABLE')).toBe('Indisponível');
    expect(getPerformanceConfidenceBadgeVariant('COMPLETE')).toBe('positive');
    expect(getPerformanceConfidenceBadgeVariant('PARTIAL')).toBe('warning');
    expect(getPerformanceConfidenceBadgeVariant('UNAVAILABLE')).toBe('neutral');
  });

  it('never exposes raw internal codes as primary copy', () => {
    const codes = [
      'MISSING_EXTERNAL_CASH_FLOWS',
      'INCOMPLETE_OPENING_POSITION_HISTORY',
      'TRANSFER_IN_COST_INCOMPLETE',
      'CORPORATE_ACTION_GAP',
      'QUOTE_DISCONTINUITY',
      'PARTIAL_VALUATION_COVERAGE',
      'MISSING_QUOTE_HISTORY',
      'UNKNOWN_OPENING_CAPITAL',
      'OTHER',
      'SOMETHING_UNKNOWN',
    ];
    for (const code of codes) {
      const copy = describePerformanceGap(code);
      expect(copy).toBeTruthy();
      expect(copy).not.toContain(code);
    }
  });

  it('maps a closed date range to a readable period label', () => {
    const vm = mapPerformanceConfidence({
      status: 'PARTIAL',
      gaps: [
        {
          code: 'PARTIAL_VALUATION_COVERAGE',
          severity: 'WARNING',
          fromDate: '2026-01-31',
          toDate: '2026-03-31',
          ongoing: false,
          affectedAssetIds: [],
          affectedTickers: [],
          impacts: ['SERIES'],
        },
      ],
    });
    expect(vm!.gaps[0]!.periodLabel).toBe('De 31/01/2026 a 31/03/2026');
  });

  it('returns null for an absent confidence object', () => {
    expect(mapPerformanceConfidence(null)).toBeNull();
    expect(mapPerformanceConfidence(undefined)).toBeNull();
  });
});
