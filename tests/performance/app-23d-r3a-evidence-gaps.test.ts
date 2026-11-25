import { describe, it, expect } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import {
  derivePerformanceConfidence,
  PerformanceConfidenceInput,
  PerformanceGap,
} from '../../apps/api/src/application/performance/performance-confidence';
import {
  buildPerformanceEvidenceGaps,
  computePerformanceGapFingerprint,
  PerformancePresetGaps,
} from '../../apps/api/src/application/performance/performance-evidence-gap';
import { toPerformanceConfidenceReadModel } from '../../apps/api/src/application/performance/performance-confidence.read-model';
import { GetPerformanceEvidenceGapsUseCase } from '../../apps/api/src/application/performance/get-performance-evidence-gaps.use-case';

/**
 * APP-23D-R3A — Domestic Historical Evidence Workbench (pure derivation).
 */

function makeGap(
  overrides: Partial<PerformanceGap> & Pick<PerformanceGap, 'code'>,
): PerformanceGap {
  return {
    severity: 'WARNING',
    fromDate: '2026-01-01',
    toDate: '2026-12-31',
    evidenceFromDate: '2026-01-01',
    evidenceToDate: '2026-12-31',
    ongoing: false,
    affectedAssetIds: [],
    affectedTickers: [],
    impacts: ['TWR', 'SERIES'],
    ...overrides,
  };
}

function confidenceInput(
  overrides: Partial<PerformanceConfidenceInput> = {},
): PerformanceConfidenceInput {
  return {
    startDate: '2026-10-25',
    endDate: '2026-11-25',
    isInception: false,
    twrAvailable: true,
    externalFlowCount: 0,
    capitalMovementCount: 0,
    openingCapitalUnknown: false,
    transfers: [],
    openingPositions: [
      { assetId: 'known', ticker: 'KNOWN3', costBasisStatus: 'KNOWN', quoteStatus: 'EXACT' },
    ],
    coverage: {
      totalDates: 2,
      partialDates: [],
      unavailableDates: [],
      openingStatus: 'COMPLETE',
      endingStatus: 'COMPLETE',
    },
    anomalies: [],
    ...overrides,
  };
}

describe('APP-23D-R3A: evidence workbench aggregation', () => {
  it('produces one portfolio-level cash-flow gap affecting the presets that materially cross it', () => {
    const cash = makeGap({
      code: 'MISSING_EXTERNAL_CASH_FLOWS',
      evidenceFromDate: '2019-11-28',
      evidenceToDate: null,
      ongoing: true,
      impacts: ['TWR', 'SERIES'],
    });
    const result = buildPerformanceEvidenceGaps([
      { preset: '1M', gaps: [] },
      { preset: '3M', gaps: [cash] },
      { preset: 'INCEPTION', gaps: [cash] },
    ]);

    const gap = result.gaps.find((item) => item.code === 'MISSING_EXTERNAL_CASH_FLOWS');
    expect(gap).toBeDefined();
    expect(gap!.scope).toBe('PORTFOLIO');
    expect(gap!.status).toBe('OPEN');
    expect(gap!.affectedPresets).toEqual(['3M', 'INCEPTION']);
    expect(gap!.fromDate).toBe('2019-11-28');
    expect(gap!.toDate).toBeNull();
    expect(gap!.ongoing).toBe(true);
    expect(gap!.impactedMetrics).toContain('TWR');
    expect(gap!.impactedMetrics).toContain('XIRR');
    expect(gap!.evidenceMissing.map((item) => item.type)).toEqual(
      expect.arrayContaining(['CASH_STATEMENT', 'BROKER_STATEMENT']),
    );
    expect(result.summary.open).toBe(1);
    expect(result.summary.affectedAssets).toBe(0);
    expect(result.summary.affectedPeriods).toBe(2);
  });

  it('groups transfer-in and incomplete-opening gaps into three per-asset evidence gaps', () => {
    const transfer = makeGap({
      code: 'TRANSFER_IN_COST_INCOMPLETE',
      affectedAssetIds: ['a1', 'a2', 'a3'],
      affectedTickers: ['ITSA4', 'JHSF3', 'SAPR4'],
      evidenceFromDate: '2025-12-31',
      evidenceToDate: '2025-12-31',
    });
    const opening = makeGap({
      code: 'INCOMPLETE_OPENING_POSITION_HISTORY',
      affectedAssetIds: ['a1', 'a2', 'a3'],
      affectedTickers: ['ITSA4', 'JHSF3', 'SAPR4'],
      evidenceFromDate: '2026-01-01',
      evidenceToDate: '2026-01-01',
      impacts: ['OPENING'],
    });
    const result = buildPerformanceEvidenceGaps([
      { preset: 'YTD', gaps: [opening] },
      { preset: '1Y', gaps: [transfer] },
    ]);

    const transfers = result.gaps.filter((gap) => gap.code === 'TRANSFER_IN_COST_INCOMPLETE');
    expect(transfers).toHaveLength(3);
    expect(new Set(transfers.flatMap((gap) => gap.affectedTickers))).toEqual(
      new Set(['ITSA4', 'JHSF3', 'SAPR4']),
    );
    for (const gap of transfers) {
      expect(gap.affectedTickers).toHaveLength(1);
      expect(gap.affectedPresets).toEqual(['YTD', '1Y']);
      expect(gap.status).toBe('EVIDENCE_PENDING');
      expect(gap.evidencePresent.map((item) => item.type)).toContain('TRANSFER_RECORD');
      expect(gap.evidenceMissing.map((item) => item.type)).toContain('BROKER_STATEMENT');
      expect(gap.impactedMetrics).toEqual(expect.arrayContaining(['COST', 'INITIAL_POSITION']));
      expect(gap.traceIds.length).toBeGreaterThan(0);
    }
  });

  it('represents corporate-action anomalies generically without inferring a split ratio', () => {
    const irbr = makeGap({
      code: 'CORPORATE_ACTION_GAP',
      affectedAssetIds: ['ir'],
      affectedTickers: ['IRBR3'],
      evidenceFromDate: '2020-10-29',
      evidenceToDate: '2022-09-02',
    });
    const snag = makeGap({
      code: 'CORPORATE_ACTION_GAP',
      affectedAssetIds: ['sn'],
      affectedTickers: ['SNAG11'],
      evidenceFromDate: '2022-09-14',
      evidenceToDate: '2023-01-13',
    });
    const result = buildPerformanceEvidenceGaps([{ preset: '1M', gaps: [irbr, snag] }]);

    const corporate = result.gaps.filter((gap) => gap.code === 'CORPORATE_ACTION_GAP');
    expect(corporate).toHaveLength(2);
    expect(new Set(corporate.flatMap((gap) => gap.affectedTickers))).toEqual(
      new Set(['IRBR3', 'SNAG11']),
    );
    for (const gap of corporate) {
      expect(gap.status).toBe('EVIDENCE_PENDING');
      expect(gap.evidenceMissing.map((item) => item.type)).toContain(
        'CORPORATE_ACTION_NOTICE',
      );
      expect(gap.impactedMetrics).toContain('PRICE_CONTINUITY');
    }
    expect(JSON.stringify(result.gaps)).not.toMatch(/split|25:1|10:1|ratio/i);
  });

  it('keeps quote gaps separate from corporate-action gaps', () => {
    const quote = makeGap({
      code: 'MISSING_QUOTE_HISTORY',
      affectedAssetIds: ['m'],
      affectedTickers: ['MALL11'],
      evidenceFromDate: '2026-01-01',
      evidenceToDate: '2026-01-01',
      impacts: ['OPENING', 'TWR', 'SERIES'],
    });
    const result = buildPerformanceEvidenceGaps([{ preset: '1M', gaps: [quote] }]);

    expect(result.gaps.some((gap) => gap.code === 'MISSING_QUOTE_HISTORY')).toBe(true);
    expect(result.gaps.some((gap) => gap.code === 'CORPORATE_ACTION_GAP')).toBe(false);
    expect(result.gaps[0]!.evidenceMissing.map((item) => item.type)).toContain('MARKET_QUOTE');
  });

  it('produces a deterministic fingerprint that is stable across refreshes and presets', () => {
    const fingerprint = computePerformanceGapFingerprint({
      code: 'CORPORATE_ACTION_GAP',
      scope: 'ASSET',
      affectedAssetIds: ['ir'],
      evidenceFromDate: '2020-10-29',
      evidenceToDate: '2022-09-02',
    });
    expect(
      computePerformanceGapFingerprint({
        code: 'CORPORATE_ACTION_GAP',
        scope: 'ASSET',
        affectedAssetIds: ['ir'],
        evidenceFromDate: '2020-10-29',
        evidenceToDate: '2022-09-02',
      }),
    ).toBe(fingerprint);
    // Asset identity ignores the selected period.
    expect(
      computePerformanceGapFingerprint({
        code: 'CORPORATE_ACTION_GAP',
        scope: 'ASSET',
        affectedAssetIds: ['ir'],
        evidenceFromDate: '2026-10-25',
        evidenceToDate: '2026-11-25',
      }),
    ).toBe(fingerprint);
    expect(
      computePerformanceGapFingerprint({
        code: 'CORPORATE_ACTION_GAP',
        scope: 'ASSET',
        affectedAssetIds: ['other'],
        evidenceFromDate: '2020-10-29',
        evidenceToDate: '2022-09-02',
      }),
    ).not.toBe(fingerprint);
    // Period-scoped gaps include their dates.
    expect(
      computePerformanceGapFingerprint({
        code: 'PARTIAL_VALUATION_COVERAGE',
        scope: 'PERIOD',
        affectedAssetIds: [],
        evidenceFromDate: '2026-01-01',
        evidenceToDate: '2026-03-31',
      }),
    ).not.toBe(
      computePerformanceGapFingerprint({
        code: 'PARTIAL_VALUATION_COVERAGE',
        scope: 'PERIOD',
        affectedAssetIds: [],
        evidenceFromDate: '2026-04-01',
        evidenceToDate: '2026-06-30',
      }),
    );

    const input: PerformancePresetGaps[] = [{ preset: '1M', gaps: [makeGap({ code: 'QUOTE_DISCONTINUITY', affectedAssetIds: ['x'], affectedTickers: ['X3'] })] }];
    const first = buildPerformanceEvidenceGaps(input);
    const second = buildPerformanceEvidenceGaps(input);
    expect(first.gaps.map((gap) => gap.id)).toEqual(second.gaps.map((gap) => gap.id));
  });

  it('keeps period-scoped coverage gaps distinct per preset', () => {
    const oneMonth = makeGap({
      code: 'PARTIAL_VALUATION_COVERAGE',
      fromDate: '2026-10-25',
      toDate: '2026-11-25',
      evidenceFromDate: '2026-10-25',
      evidenceToDate: '2026-11-25',
      impacts: ['TWR', 'SERIES', 'OPENING'],
    });
    const oneYear = makeGap({
      code: 'PARTIAL_VALUATION_COVERAGE',
      fromDate: '2025-11-25',
      toDate: '2026-11-25',
      evidenceFromDate: '2025-11-25',
      evidenceToDate: '2026-11-25',
      impacts: ['TWR', 'SERIES', 'OPENING'],
    });
    const result = buildPerformanceEvidenceGaps([
      { preset: '1M', gaps: [oneMonth] },
      { preset: '1Y', gaps: [oneYear] },
    ]);
    const coverage = result.gaps.filter((gap) => gap.code === 'PARTIAL_VALUATION_COVERAGE');
    expect(coverage).toHaveLength(2);
    expect(coverage.map((gap) => gap.affectedPresets)).toEqual(
      expect.arrayContaining([['1M'], ['1Y']]),
    );
    expect(coverage[0]!.id).not.toBe(coverage[1]!.id);
  });

  it('does not let an unrelated old anomaly contaminate a clean short period', () => {
    const confidence = derivePerformanceConfidence(
      confidenceInput({
        anomalies: [
          {
            assetId: 'old',
            ticker: 'OLD3',
            date: '2020-01-01',
            kind: 'CORPORATE_ACTION_GAP',
          },
        ],
      }),
    );
    const workbench = buildPerformanceEvidenceGaps([
      { preset: '1M', gaps: confidence.gaps },
    ]);
    expect(workbench.gaps.some((gap) => gap.code === 'CORPORATE_ACTION_GAP')).toBe(false);
    expect(workbench.gaps).toHaveLength(0);
  });

  it('traces every R3 TWR confidence gap to a workbench gap', () => {
    const confidence = derivePerformanceConfidence(
      confidenceInput({
        capitalMovementCount: 1,
        transfers: [
          { date: '2025-12-31', assetId: 'a1', ticker: 'ITSA4' },
          { date: '2025-12-31', assetId: 'a2', ticker: 'JHSF3' },
          { date: '2025-12-31', assetId: 'a3', ticker: 'SAPR4' },
        ],
        openingPositions: [
          { assetId: 'a1', ticker: 'ITSA4', costBasisStatus: 'INCOMPLETE', quoteStatus: 'EXACT' },
          { assetId: 'a2', ticker: 'JHSF3', costBasisStatus: 'INCOMPLETE', quoteStatus: 'EXACT' },
          { assetId: 'a3', ticker: 'SAPR4', costBasisStatus: 'INCOMPLETE', quoteStatus: 'EXACT' },
        ],
      }),
    );
    const readModel = toPerformanceConfidenceReadModel(confidence.twr);
    const workbench = buildPerformanceEvidenceGaps([
      { preset: 'YTD', gaps: confidence.gaps },
    ]);
    const workbenchTraceIds = new Set(
      workbench.gaps.flatMap((gap) => [gap.id, ...gap.traceIds]),
    );

    expect(readModel.gaps.length).toBeGreaterThan(0);
    for (const gap of readModel.gaps) {
      expect(gap.traceIds.length).toBeGreaterThan(0);
      for (const traceId of gap.traceIds) {
        expect(workbenchTraceIds.has(traceId)).toBe(true);
      }
    }
  });

  it('exposes the operational status model without prematurely resolving gaps', () => {
    const cash = makeGap({
      code: 'MISSING_EXTERNAL_CASH_FLOWS',
      evidenceFromDate: '2019-11-28',
      evidenceToDate: null,
      ongoing: true,
    });
    const transfer = makeGap({
      code: 'TRANSFER_IN_COST_INCOMPLETE',
      affectedAssetIds: ['a1'],
      affectedTickers: ['ITSA4'],
      evidenceFromDate: '2025-12-31',
      evidenceToDate: '2025-12-31',
    });
    const result = buildPerformanceEvidenceGaps([
      { preset: '1Y', gaps: [cash, transfer] },
    ]);

    const cashGap = result.gaps.find((gap) => gap.code === 'MISSING_EXTERNAL_CASH_FLOWS')!;
    const transferGap = result.gaps.find(
      (gap) => gap.code === 'TRANSFER_IN_COST_INCOMPLETE',
    )!;
    expect(cashGap.status).toBe('OPEN');
    expect(transferGap.status).toBe('EVIDENCE_PENDING');
    expect(result.gaps.some((gap) => gap.status === 'RESOLVED')).toBe(false);
    expect(result.gaps.some((gap) => gap.status === 'EVIDENCE_AVAILABLE')).toBe(false);
  });

  it('keeps summary KPIs consistent with the returned gap list', () => {
    const result = buildPerformanceEvidenceGaps([
      {
        preset: '1M',
        gaps: [
          makeGap({
            code: 'CORPORATE_ACTION_GAP',
            severity: 'WARNING',
            affectedAssetIds: ['a'],
            affectedTickers: ['A3'],
          }),
          makeGap({
            code: 'PARTIAL_VALUATION_COVERAGE',
            severity: 'BLOCKING',
            fromDate: '2026-10-25',
            toDate: '2026-11-25',
            evidenceFromDate: '2026-10-25',
            evidenceToDate: '2026-11-25',
            impacts: ['TWR', 'SERIES', 'OPENING'],
          }),
        ],
      },
    ]);

    expect(result.summary.open).toBe(result.gaps.length);
    expect(result.summary.blocking).toBe(1);
    expect(result.summary.warning).toBe(1);
    expect(result.summary.affectedAssets).toBe(1);
    expect(result.summary.affectedPeriods).toBe(1);
  });
});

describe('APP-23D-R3A: evidence-gaps use-case authorization', () => {
  it('returns 404 semantics for an inaccessible portfolio (anti-enumeration)', async () => {
    const useCase = new GetPerformanceEvidenceGapsUseCase(
      {
        findById: async () => null,
      } as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
    );

    await expect(
      useCase.execute({ portfolioId: 'p', userId: 'u' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 404 semantics when the portfolio belongs to another user', async () => {
    const useCase = new GetPerformanceEvidenceGapsUseCase(
      {
        findById: async () => ({ id: 'p', userId: 'owner' }),
      } as never,
      undefined as never,
      undefined as never,
      undefined as never,
      undefined as never,
    );

    await expect(
      useCase.execute({ portfolioId: 'p', userId: 'other' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
