import { PerformanceConfidence, PerformanceGap } from './performance-confidence';
import {
  PerformanceConfidenceReadModel,
  PerformanceGapReadModel,
  PerformanceXirrConfidenceReadModel,
} from './read-models';

function toGapReadModel(gap: PerformanceGap): PerformanceGapReadModel {
  return {
    code: gap.code,
    severity: gap.severity,
    fromDate: gap.fromDate,
    toDate: gap.toDate,
    ongoing: gap.ongoing,
    affectedAssetIds: [...gap.affectedAssetIds],
    affectedTickers: [...gap.affectedTickers],
    impacts: [...gap.impacts],
    ...(gap.detail ? { detail: gap.detail } : {}),
  };
}

export function toPerformanceConfidenceReadModel(
  confidence: PerformanceConfidence,
): PerformanceConfidenceReadModel {
  return {
    status: confidence.status,
    gaps: confidence.gaps.map(toGapReadModel),
  };
}

export function buildUnavailableConfidence(
  startDate: string,
  endDate: string,
  impacts: Array<'TWR' | 'SERIES' | 'OPENING'>,
  code: PerformanceGapReadModel['code'] = 'PARTIAL_VALUATION_COVERAGE',
): PerformanceConfidenceReadModel {
  return {
    status: 'UNAVAILABLE',
    gaps: [
      {
        code,
        severity: 'BLOCKING',
        fromDate: startDate,
        toDate: endDate,
        ongoing: false,
        affectedAssetIds: [],
        affectedTickers: [],
        impacts: [...impacts],
        detail: 'Insufficient evidence to compute a trustworthy confidence state.',
      },
    ],
  };
}

export function deriveXirrConfidence(input: {
  xirrValue: string | null;
  xirrUnavailableReason: string | null;
}): PerformanceXirrConfidenceReadModel {
  if (input.xirrValue) {
    return { status: 'COMPLETE', reason: null };
  }
  return {
    status: 'UNAVAILABLE',
    reason:
      input.xirrUnavailableReason === 'MISSING_EXTERNAL_FLOWS'
        ? 'MISSING_EXTERNAL_CASH_FLOWS'
        : 'INSUFFICIENT_DATA',
  };
}
