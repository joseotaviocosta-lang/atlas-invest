import {
  PerformanceConfidence,
  PerformanceGap,
  PerformanceGapCategory,
} from './performance-confidence';
import {
  PerformanceConfidenceReadModel,
  PerformanceGapReadModel,
  PerformanceXirrConfidenceReadModel,
} from './read-models';
import {
  computePerformanceGapFingerprint,
  derivePerformanceGapScope,
} from './performance-evidence-gap';

function toGapReadModel(gap: PerformanceGap): PerformanceGapReadModel {
  const scope = derivePerformanceGapScope(gap);
  const id = computePerformanceGapFingerprint({
    code: gap.code,
    scope,
    affectedAssetIds: gap.affectedAssetIds,
    evidenceFromDate: gap.evidenceFromDate,
    evidenceToDate: gap.evidenceToDate,
  });
  const traceIds =
    scope === 'ASSET' && gap.affectedAssetIds.length > 1
      ? gap.affectedAssetIds.map((assetId) =>
          computePerformanceGapFingerprint({
            code: gap.code,
            scope,
            affectedAssetIds: [assetId],
            evidenceFromDate: gap.evidenceFromDate,
            evidenceToDate: gap.evidenceToDate,
          }),
        )
      : [id];
  return {
    id,
    scope,
    traceIds,
    code: gap.code,
    severity: gap.severity,
    fromDate: gap.fromDate,
    toDate: gap.toDate,
    evidenceFromDate: gap.evidenceFromDate,
    evidenceToDate: gap.evidenceToDate,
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
  code: PerformanceGapCategory = 'PARTIAL_VALUATION_COVERAGE',
): PerformanceConfidenceReadModel {
  const scope = 'PERIOD' as const;
  const id = computePerformanceGapFingerprint({
    code,
    scope,
    affectedAssetIds: [],
    evidenceFromDate: startDate,
    evidenceToDate: endDate,
  });
  return {
    status: 'UNAVAILABLE',
    gaps: [
      {
        id,
        scope,
        traceIds: [id],
        code,
        severity: 'BLOCKING',
        fromDate: startDate,
        toDate: endDate,
        evidenceFromDate: startDate,
        evidenceToDate: endDate,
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
