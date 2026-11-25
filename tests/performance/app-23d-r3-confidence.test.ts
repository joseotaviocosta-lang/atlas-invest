import { describe, it, expect } from 'vitest';
import {
  derivePerformanceConfidence,
  PerformanceConfidenceInput,
} from '../../apps/api/src/application/performance/performance-confidence';
import { deriveXirrConfidence } from '../../apps/api/src/application/performance/performance-confidence.read-model';

/**
 * APP-23D-R3 — Domestic Performance Confidence Model.
 *
 * Pure, deterministic derivation tests. No DB, no network, no financial writes.
 */

function baseInput(overrides: Partial<PerformanceConfidenceInput> = {}): PerformanceConfidenceInput {
  return {
    startDate: '2026-06-01',
    endDate: '2026-08-31',
    isInception: false,
    twrAvailable: true,
    externalFlowCount: 0,
    capitalMovementCount: 0,
    openingCapitalUnknown: false,
    transfers: [],
    openingPositions: [
      {
        assetId: 'asset-known',
        ticker: 'KNOWN3',
        costBasisStatus: 'KNOWN',
        quoteStatus: 'EXACT',
      },
    ],
    coverage: {
      totalDates: 3,
      partialDates: [],
      unavailableDates: [],
      openingStatus: 'COMPLETE',
      endingStatus: 'COMPLETE',
    },
    anomalies: [],
    ...overrides,
  };
}

function codes(input: PerformanceConfidenceInput): string[] {
  return derivePerformanceConfidence(input).gaps.map((gap) => gap.code);
}

describe('APP-23D-R3: performance confidence derivation', () => {
  it('marks a clean, gap-free short period as COMPLETE', () => {
    const result = derivePerformanceConfidence(baseInput());

    expect(result.twr.status).toBe('COMPLETE');
    expect(result.series.status).toBe('COMPLETE');
    expect(result.opening.status).toBe('COMPLETE');
    expect(result.gaps).toHaveLength(0);
  });

  it('marks a transfer-in inside the period as PARTIAL for TWR and SERIES', () => {
    const result = derivePerformanceConfidence(
      baseInput({
        capitalMovementCount: 1,
        transfers: [{ date: '2026-07-15', assetId: 'asset-transfer', ticker: 'TRF3' }],
      }),
    );

    expect(result.twr.status).toBe('PARTIAL');
    expect(result.series.status).toBe('PARTIAL');
    expect(codes(baseInput({
      capitalMovementCount: 1,
      transfers: [{ date: '2026-07-15', assetId: 'asset-transfer', ticker: 'TRF3' }],
    }))).toEqual(
      expect.arrayContaining(['TRANSFER_IN_COST_INCOMPLETE', 'MISSING_EXTERNAL_CASH_FLOWS']),
    );
    expect(result.twr.gaps.some((gap) => gap.code === 'TRANSFER_IN_COST_INCOMPLETE')).toBe(true);
  });

  it('propagates a pre-period transfer only to OPENING, not to TWR (cost-only)', () => {
    const result = derivePerformanceConfidence(
      baseInput({
        openingPositions: [
          {
            assetId: 'asset-transfer',
            ticker: 'TRF3',
            costBasisStatus: 'INCOMPLETE',
            quoteStatus: 'EXACT',
          },
        ],
        transfers: [{ date: '2025-12-31', assetId: 'asset-transfer', ticker: 'TRF3' }],
      }),
    );

    expect(result.twr.status).toBe('COMPLETE');
    expect(result.series.status).toBe('COMPLETE');
    expect(result.opening.status).toBe('PARTIAL');
    expect(result.opening.gaps.map((gap) => gap.code)).toContain(
      'INCOMPLETE_OPENING_POSITION_HISTORY',
    );
  });

  it('does not let an unrelated old anomaly pollute a clean period', () => {
    const result = derivePerformanceConfidence(
      baseInput({
        anomalies: [
          {
            assetId: 'asset-old',
            ticker: 'OLD3',
            date: '2020-10-31',
            kind: 'CORPORATE_ACTION_GAP',
          },
        ],
      }),
    );

    expect(result.twr.status).toBe('COMPLETE');
    expect(result.series.status).toBe('COMPLETE');
    expect(result.opening.status).toBe('COMPLETE');
    expect(codes(baseInput({
      anomalies: [
        {
          assetId: 'asset-old',
          ticker: 'OLD3',
          date: '2020-10-31',
          kind: 'CORPORATE_ACTION_GAP',
        },
      ],
    }))).not.toContain('CORPORATE_ACTION_GAP');
  });

  it('downgrades TWR/SERIES for a corporate-action gap inside the period', () => {
    const input = baseInput({
      anomalies: [
        {
          assetId: 'asset-known',
          ticker: 'KNOWN3',
          date: '2026-07-10',
          kind: 'CORPORATE_ACTION_GAP',
          detail: 'ratio 25',
        },
      ],
    });
    const result = derivePerformanceConfidence(input);

    expect(result.twr.status).toBe('PARTIAL');
    expect(result.series.status).toBe('PARTIAL');
    expect(result.twr.gaps.map((gap) => gap.code)).toContain('CORPORATE_ACTION_GAP');
  });

  it('downgrades only SERIES when an intermediate display date is partial', () => {
    const result = derivePerformanceConfidence(
      baseInput({
        coverage: {
          totalDates: 3,
          partialDates: ['2026-07-31'],
          unavailableDates: [],
          openingStatus: 'COMPLETE',
          endingStatus: 'COMPLETE',
        },
      }),
    );

    expect(result.twr.status).toBe('COMPLETE');
    expect(result.series.status).toBe('PARTIAL');
    expect(result.series.gaps.map((gap) => gap.code)).toContain('PARTIAL_VALUATION_COVERAGE');
  });

  it('marks an inception-style period PARTIAL with all relevant evidence gaps', () => {
    const input = baseInput({
      startDate: '2019-11-28',
      endDate: '2026-11-24',
      isInception: true,
      capitalMovementCount: 134,
      openingCapitalUnknown: true,
      transfers: [{ date: '2025-12-31', assetId: 'asset-transfer', ticker: 'TRF3' }],
      coverage: {
        totalDates: 86,
        partialDates: ['2020-01-31', '2020-02-29'],
        unavailableDates: [],
        openingStatus: 'COMPLETE',
        endingStatus: 'COMPLETE',
      },
      anomalies: [
        {
          assetId: 'asset-later',
          ticker: 'LATE3',
          date: '2020-10-31',
          kind: 'CORPORATE_ACTION_GAP',
        },
      ],
    });
    const result = derivePerformanceConfidence(input);

    expect(result.twr.status).toBe('PARTIAL');
    expect(result.series.status).toBe('PARTIAL');
    // The opening market value is complete; only the economic capital base is unknown.
    expect(result.opening.status).toBe('COMPLETE');
    expect(result.twr.gaps.map((gap) => gap.code)).toEqual(
      expect.arrayContaining([
        'MISSING_EXTERNAL_CASH_FLOWS',
        'UNKNOWN_OPENING_CAPITAL',
        'TRANSFER_IN_COST_INCOMPLETE',
        'CORPORATE_ACTION_GAP',
      ]),
    );
  });

  it('marks TWR UNAVAILABLE when no TWR value could be computed', () => {
    const input = baseInput({
      twrAvailable: false,
      coverage: {
        totalDates: 2,
        partialDates: [],
        unavailableDates: ['2026-06-01'],
        openingStatus: 'UNAVAILABLE',
        endingStatus: 'COMPLETE',
      },
    });
    const result = derivePerformanceConfidence(input);

    expect(result.twr.status).toBe('UNAVAILABLE');
    expect(result.twr.gaps.some((gap) => gap.severity === 'BLOCKING')).toBe(true);
  });

  it('downgrades TWR/OPENING when the opening position has no quote', () => {
    const result = derivePerformanceConfidence(
      baseInput({
        openingPositions: [
          {
            assetId: 'asset-unpriced',
            ticker: 'NOPR3',
            costBasisStatus: 'KNOWN',
            quoteStatus: 'UNAVAILABLE',
          },
        ],
        coverage: {
          totalDates: 2,
          partialDates: [],
          unavailableDates: [],
          openingStatus: 'PARTIAL',
          endingStatus: 'COMPLETE',
        },
      }),
    );

    expect(result.twr.status).toBe('PARTIAL');
    expect(result.opening.status).toBe('PARTIAL');
    expect(result.twr.gaps.map((gap) => gap.code)).toEqual(
      expect.arrayContaining(['MISSING_QUOTE_HISTORY', 'PARTIAL_VALUATION_COVERAGE']),
    );
  });

  it('does not invent a cash-flow gap when there are no capital movements and the opening is known', () => {
    const result = derivePerformanceConfidence(baseInput({ externalFlowCount: 0 }));
    expect(result.twr.status).toBe('COMPLETE');
    expect(result.gaps.map((gap) => gap.code)).not.toContain('MISSING_EXTERNAL_CASH_FLOWS');
  });

  it('downgrades TWR for an in-period anomaly even when the asset is not in the opening state', () => {
    const result = derivePerformanceConfidence(
      baseInput({
        anomalies: [
          {
            assetId: 'asset-not-held',
            ticker: 'NEW3',
            date: '2026-07-10',
            kind: 'CORPORATE_ACTION_GAP',
          },
        ],
      }),
    );
    expect(result.twr.status).toBe('PARTIAL');
    expect(result.twr.gaps.map((gap) => gap.code)).toContain('CORPORATE_ACTION_GAP');
  });

  it('merges duplicate anomalies for the same asset into one gap', () => {
    const input = baseInput({
      anomalies: [
        {
          assetId: 'asset-known',
          ticker: 'KNOWN3',
          date: '2026-07-10',
          kind: 'CORPORATE_ACTION_GAP',
        },
        {
          assetId: 'asset-known',
          ticker: 'KNOWN3',
          date: '2026-07-11',
          kind: 'CORPORATE_ACTION_GAP',
        },
      ],
    });
    const result = derivePerformanceConfidence(input);
    const anomalies = result.gaps.filter((gap) => gap.code === 'CORPORATE_ACTION_GAP');
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]!.fromDate).toBe('2026-07-10');
    expect(anomalies[0]!.toDate).toBe('2026-07-11');
  });

  it('keeps XIRR confidence UNAVAILABLE with the canonical external-flow reason', () => {
    expect(
      deriveXirrConfidence({
        xirrValue: null,
        xirrUnavailableReason: 'MISSING_EXTERNAL_FLOWS',
      }),
    ).toEqual({ status: 'UNAVAILABLE', reason: 'MISSING_EXTERNAL_CASH_FLOWS' });

    expect(
      deriveXirrConfidence({
        xirrValue: '12.5',
        xirrUnavailableReason: null,
      }),
    ).toEqual({ status: 'COMPLETE', reason: null });
  });
});
